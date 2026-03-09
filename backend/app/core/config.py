import os
from dotenv import load_dotenv
from langchain_community.chat_models.tongyi import ChatTongyi
from langchain_community.embeddings import DashScopeEmbeddings
from langchain_openai import ChatOpenAI

load_dotenv(override=True)

# 路径配置
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
UPLOAD_DIR = os.path.join(BASE_DIR, "data", "uploads")
VECTOR_STORE_DIR = os.path.join(BASE_DIR, "data", "vector_stores")

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(VECTOR_STORE_DIR, exist_ok=True)

# 支持的模型配置
LLM_MODELS = {
    "qwen": {
        "provider": "tongyi",
        "models": {
            "qwen-turbo": "通义千问-Turbo",
            "qwen-plus": "通义千问-Plus",
            "qwen-max": "通义千问-Max",
            "qwen-max-latest": "通义千问-Max最新版"
        }
    },
    "deepseek": {
        "provider": "deepseek",
        "models": {
            "deepseek-chat": "DeepSeek-Chat",
            "deepseek-coder": "DeepSeek-Coder"
        }
    }
}

EMBEDDING_MODELS = {
    "dashscope": {
        "name": "DashScope Embedding",
        "models": {
            "text-embedding-v2": "DashScope v2",
            "text-embedding-v3": "DashScope v3"
        }
    }
}

# 默认模型配置
DEFAULT_LLM_PROVIDER = "qwen"
DEFAULT_LLM_MODEL = "qwen-plus"
DEFAULT_EMBEDDING_MODEL = "text-embedding-v2"

def get_llm(llm_provider: str = None, model_name: str = None):
    """
    动态获取LLM模型

    Args:
        llm_provider: 模型提供商 (qwen, deepseek)
        model_name: 具体模型名称
    """
    provider = llm_provider or DEFAULT_LLM_PROVIDER
    model = model_name or DEFAULT_LLM_MODEL

    if provider == "qwen":
        return ChatTongyi(
            model=model,
            temperature=0.1,
            api_key=os.getenv("DASHSCOPE_API_KEY")
        )
    elif provider == "deepseek":
        return ChatOpenAI(
            model=model,
            temperature=0.1,
            api_key=os.getenv("DEEPSEEK_API_KEY"),
            base_url=os.getenv("DEEPSEEK_BASE_URL")
        )
    else:
        raise ValueError(f"不支持的LLM提供商: {provider}")

def get_embeddings(embedding_model: str = None):
    """
    动态获取Embedding模型

    Args:
        embedding_model: 具体模型名称
    """
    model = embedding_model or DEFAULT_EMBEDDING_MODEL

    return DashScopeEmbeddings(
        model=model,
        dashscope_api_key=os.getenv("DASHSCOPE_API_KEY")
    )