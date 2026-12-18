"""LangChain 版 RAG 引擎:与 rag.py(手写版)并行的第二实现.

同一条业务链路、同一套对外接口形状,两套底层:
  手写版  rag.py            滑窗分块 + requests 直调 + 纯 Python 余弦 + MySQL 存向量
  本文件  langchain_rag.py  RecursiveCharacterTextSplitter + OpenAIEmbeddings
                            + InMemoryVectorStore + ChatPromptTemplate/LCEL + ChatOpenAI 流式

向量索引不复用 article_embedding 表,而是从「过审公开」文章重新分块、向量化,
缓存在进程内存;收到 /index 回调或超过 TTL 自动重建.
"""
import threading
import time

from langchain_core.documents import Document
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

import db
import rag  # 复用手写版的 HTML 清洗与「标题拼正文」逻辑
from config import (
    CHUNK_OVERLAP,
    CHUNK_SIZE,
    EMBEDDING_API_KEY,
    EMBEDDING_BASE_URL,
    EMBEDDING_MODEL,
    LC_STORE_TTL,
    LLM_API_KEY,
    LLM_BASE_URL,
    LLM_MODEL,
    MIN_SCORE,
    TOP_K,
)


def is_embedding_configured():
    return bool(EMBEDDING_API_KEY)


# 中文友好分隔符:段落 > 换行 > 句读 > 空格 > 兜底硬切
_splitter = RecursiveCharacterTextSplitter(
    chunk_size=CHUNK_SIZE,
    chunk_overlap=CHUNK_OVERLAP,
    separators=["\n\n", "\n", "。", "！", "？", "；", "，", " ", ""],
)

_embeddings = None


def get_embeddings():
    global _embeddings
    if _embeddings is None:
        _embeddings = OpenAIEmbeddings(
            model=EMBEDDING_MODEL,
            api_key=EMBEDDING_API_KEY,
            base_url=EMBEDDING_BASE_URL,
            # 智谱等厂商的模型名 tiktoken 不认识,关掉上下文长度预检
            check_embedding_ctx_length=False,
            # 与手写版 EMBED_BATCH_SIZE 对齐,防止一次请求条数超厂商上限
            chunk_size=16,
        )
    return _embeddings


_store_lock = threading.Lock()
_store = None
_store_built_at = 0.0


def _fetch_indexable_articles():
    """与 main.py /index/article 的过滤口径一致:已发布+公开+过审的普通笔记."""
    with db.get_conn() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "select id, title, introduce, content from article"
                " where state=1 and classify=0 and visibility=1 and audit_status=1 order by id"
            )
            return cursor.fetchall()


def _build_store():
    articles = _fetch_indexable_articles()
    documents = []
    for article in articles:
        text = rag.build_article_text(article)
        for index, chunk in enumerate(_splitter.split_text(text)):
            if len(chunk) > 20:
                documents.append(
                    Document(
                        page_content=chunk,
                        metadata={"article_id": article["id"], "chunk_index": index},
                    )
                )
    store = InMemoryVectorStore(embedding=get_embeddings())
    if documents:
        store.add_documents(documents)
    return store


def get_store(force=False):
    global _store, _store_built_at
    with _store_lock:
        expired = time.time() - _store_built_at > LC_STORE_TTL
        if _store is None or force or expired:
            _store = _build_store()
            _store_built_at = time.time()
        return _store


def invalidate_store():
    """/index/article、/index/delete 回调时调用:下次查询前重建."""
    global _store_built_at
    _store_built_at = 0.0


def search_relevant_chunks(question, top_k=TOP_K, min_score=MIN_SCORE):
    """返回与手写版同形的 dict 列表;score 即余弦相似度(越高越相似)."""
    store = get_store()
    results = store.similarity_search_with_score(question, k=top_k)
    return [
        {
            "article_id": doc.metadata["article_id"],
            "content": doc.page_content,
            "score": float(score),
        }
        for doc, score in results
        if score >= min_score
    ]


# ===== 问答链(LCEL):Prompt -> ChatOpenAI -> 文本解析 =====
_SYSTEM_WITH_SOURCES = (
    "你是本平台的AI助手。请优先依据下面的笔记资料回答用户问题,"
    "引用了哪条资料就在句末标注 [资料n];"
    "资料没有覆盖的问题,先说明\"笔记资料中没有相关内容\",再用你自己的知识简要补充。\n\n{context}"
)
_SYSTEM_NO_SOURCE = (
    "你是本平台的AI助手。检索后没有找到与问题相关的笔记资料,"
    "回答时请先说明\"笔记中没有找到相关内容\",再用你自己的知识回答。"
)

_prompt = ChatPromptTemplate.from_messages(
    [
        ("system", "{system}"),
        MessagesPlaceholder("history"),
        ("human", "{question}"),
    ]
)

_llm = None


def get_llm():
    global _llm
    if _llm is None:
        _llm = ChatOpenAI(
            model=LLM_MODEL,
            api_key=LLM_API_KEY,
            base_url=LLM_BASE_URL,
            temperature=0.7,
            streaming=True,
        )
    return _llm


_chain = None


def get_chain():
    global _chain
    if _chain is None:
        _chain = _prompt | get_llm() | StrOutputParser()
    return _chain


def _history_messages(history):
    """与手写版同口径:只带最近 8 条,单条截断 2000 字."""
    messages = []
    for item in (history or [])[-8:]:
        if not isinstance(item, dict) or not isinstance(item.get("content"), str):
            continue
        content = item["content"][:2000]
        if item.get("role") == "assistant":
            messages.append(AIMessage(content=content))
        else:
            messages.append(HumanMessage(content=content))
    return messages


def chat_stream(question, history, sources):
    """逐段 yield 增量文本,对外语义与手写版 chat_llm_stream 一致."""
    if not LLM_API_KEY:
        raise RuntimeError("缺少 LLM_API_KEY")
    if sources:
        context = "\n\n".join(
            f"[资料{i + 1}](《{item.get('title', '平台笔记')}》相关片段){item['content']}"
            for i, item in enumerate(sources)
        )
        system = _SYSTEM_WITH_SOURCES.format(context=context)
    else:
        system = _SYSTEM_NO_SOURCE
    for delta in get_chain().stream(
        {"system": system, "history": _history_messages(history), "question": question}
    ):
        if delta:
            yield delta
