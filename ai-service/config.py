import os

from dotenv import load_dotenv

# override=True:项目 .env 优先于系统环境变量,避免机器上遗留的旧 key 抢占
# (Docker 容器内没有 .env 文件,load_dotenv 是空操作,compose 注入的环境变量照常生效)
load_dotenv(override=True)

DB = {
    "host": os.getenv("DB_HOST", "localhost"),
    "user": os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", "123456"),
    "database": os.getenv("DB_NAME", "aicreator"),
}

# ===== 厂商预设（全部 OpenAI 兼容协议,换厂商 = 改 PROVIDER 一行）=====
# 对话模型
LLM_PRESETS = {
    "deepseek": {
        "base_url": "https://api.deepseek.com",
        "model": "deepseek-v4-pro",
        "key_env": "DEEPSEEK_API_KEY",
    },
    "zhipu": {
        "base_url": "https://open.bigmodel.cn/api/paas/v4",
        "model": "glm-4-flash",
        "key_env": "ZHIPU_API_KEY",
    },
    "qwen": {
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "model": "qwen-plus",
        "key_env": "DASHSCOPE_API_KEY",
    },
    "moonshot": {
        "base_url": "https://api.moonshot.cn/v1",
        "model": "moonshot-v1-8k",
        "key_env": "MOONSHOT_API_KEY",
    },
}

# 向量模型
EMBEDDING_PRESETS = {
    "siliconflow": {
        "url": "https://api.siliconflow.cn/v1/embeddings",
        "model": "BAAI/bge-m3",
        "key_env": "SILICONFLOW_API_KEY",
    },
    "zhipu": {
        "url": "https://open.bigmodel.cn/api/paas/v4/embeddings",
        "model": "embedding-3",
        "key_env": "ZHIPU_API_KEY",
    },
    "dashscope": {
        "url": "https://dashscope.aliyuncs.com/compatible-mode/v1/embeddings",
        "model": "text-embedding-v3",
        "key_env": "DASHSCOPE_API_KEY",
    },
}


def _resolve_llm():
    """设了 LLM_PROVIDER 就走预设;没设走旧字段(DEEPSEEK_*/LLM_*),兼容老 .env."""
    provider = os.getenv("LLM_PROVIDER", "").strip()
    if provider:
        preset = LLM_PRESETS[provider]
        key = os.getenv(preset["key_env"], "")
        base_url = os.getenv("LLM_BASE_URL", "").rstrip("/") or preset["base_url"]
        model = os.getenv("LLM_MODEL", "") or preset["model"]
        return key, base_url, model
    key = os.getenv("LLM_API_KEY", "") or os.getenv("DEEPSEEK_API_KEY", "")
    base_url = os.getenv("LLM_BASE_URL", "").rstrip("/") or "https://api.deepseek.com"
    model = os.getenv("LLM_MODEL", "") or os.getenv("DEEPSEEK_MODEL", "deepseek-v4-pro")
    return key, base_url, model


def _resolve_embedding():
    """设了 EMBEDDING_PROVIDER 就走预设;没设走旧字段(EMBEDDING_*),兼容老 .env."""
    provider = os.getenv("EMBEDDING_PROVIDER", "").strip()
    if provider:
        preset = EMBEDDING_PRESETS[provider]
        key = os.getenv(preset["key_env"], "")
        url = os.getenv("EMBEDDING_URL", "").rstrip("/") or preset["url"]
        model = os.getenv("EMBEDDING_MODEL", "") or preset["model"]
        return key, url, model
    key = os.getenv("EMBEDDING_API_KEY", "")
    url = os.getenv("EMBEDDING_URL", "https://api.siliconflow.cn/v1/embeddings").rstrip("/")
    model = os.getenv("EMBEDDING_MODEL", "BAAI/bge-m3")
    return key, url, model


LLM_API_KEY, LLM_BASE_URL, LLM_MODEL = _resolve_llm()
LLM_URL = LLM_BASE_URL + "/chat/completions"

EMBEDDING_API_KEY, EMBEDDING_URL, EMBEDDING_MODEL = _resolve_embedding()
# LangChain 的 OpenAIEmbeddings 要的是 base_url(不带 /embeddings 尾巴)
EMBEDDING_BASE_URL = EMBEDDING_URL.rsplit("/embeddings", 1)[0]

PORT = int(os.getenv("AI_SERVICE_PORT", "3002"))

CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "400"))
CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "50"))
TOP_K = int(os.getenv("TOP_K", "5"))
# 余弦相似度低于该值视为"笔记里没有相关内容",触发拒答
MIN_SCORE = float(os.getenv("MIN_SCORE", "0.35"))

# LangChain 引擎内存索引的 TTL(秒):超时或收到 /index 回调后重建
LC_STORE_TTL = int(os.getenv("LC_STORE_TTL", "300"))
