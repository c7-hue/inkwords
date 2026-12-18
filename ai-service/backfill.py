"""一次性脚本:把数据库里所有「过审公开」的文章回填到向量索引.

口径与 main.py /index/article 一致:state=1 且 classify=0 且 visibility=1 且 audit_status=1,
待审/驳回/私密笔记不进索引.

用法:
    python backfill.py
"""

import db
import rag


def fetch_indexable_articles():
    with db.get_conn() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                "select id, title, introduce, content from article"
                " where state=1 and classify=0 and visibility=1 and audit_status=1 order by id"
            )
            return cursor.fetchall()


def main():
    if not rag.is_embedding_configured():
        print("缺少 embedding key,请先在 ai-service/.env 里配置(见 config.py 的 EMBEDDING_PRESETS)")
        return

    articles = fetch_indexable_articles()
    print(f"共 {len(articles)} 篇过审公开文章待索引")
    for index, article in enumerate(articles, start=1):
        chunks = rag.chunk_text(rag.build_article_text(article))
        if not chunks:
            print(f"[{index}/{len(articles)}] #{article['id']} 《{article['title']}》 内容过短,跳过")
            continue
        vectors = rag.embed_texts(chunks)
        count = db.replace_article_embeddings(article["id"], chunks, vectors, rag.now_string())
        print(f"[{index}/{len(articles)}] #{article['id']} 《{article['title']}》 索引 {count} 块")
    print("回填完成")


if __name__ == "__main__":
    main()
