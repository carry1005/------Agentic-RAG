# Agentic RAG 项目完整解读文档

## 目录

1. [项目概述](#1-项目概述)
2. [技术架构](#2-技术架构)
3. [目录结构](#3-目录结构)
4. [核心代码解读](#4-核心代码解读)
5. [完整运行流程示例](#5-完整运行流程示例)
6. [API 接口文档](#6-api-接口文档)

---

## 1. 项目概述

### 1.1 项目简介

这是一个基于 **LangChain 1.1 + FastAPI + React** 构建的 Agentic RAG（检索增强生成）系统，支持：

- 📄 上传 Markdown 文档创建知识库
- 🔍 向量检索相关文档片段
- 🤖 AI Agent 自动决策是否调用检索工具
- 💬 智能问答，支持显示参考来源

### 1.2 核心特性

| 特性 | 说明 |
|-----|------|
| **Agentic RAG** | LLM 自动决定是否检索，而非强制检索 |
| **动态 Prompt** | 根据知识库元数据生成个性化 System Prompt |
| **双层切分** | Markdown 标题切分 + 递归字符切分 |
| **阿里云 Embedding** | 使用 DashScope API 进行文本向量化 |
| **DeepSeek LLM** | 使用 DeepSeek-Chat 进行对话生成 |

---

## 2. 技术架构

### 2.1 整体架构图

```
┌─────────────────────────────────────────────────────┐
│                    前端 (React + TypeScript)         │
│  ┌──────────────────┐      ┌──────────────────────┐ │
│  │  ChatInterface   │      │ KnowledgeBaseManager  │ │
│  │   对话界面        │      │   知识库管理         │ │
│  └──────────────────┘      └──────────────────────┘ │
└─────────────────────────────────────────────────────┘
                         │ HTTP
                         ↓
┌─────────────────────────────────────────────────────┐
│              后端 (FastAPI + Python)                │
│  ┌─────────────────────────────────────────────────┐│
│  │              endpoints.py (API 路由)             ││
│  │  POST /upload    - 上传文件                      ││
│  │  POST /kb/create  - 创建知识库                   ││
│  │  POST /kb/recall  - 召回测试                     ││
│  │  POST /chat       - Agent 对话                   ││
│  └─────────────────────────────────────────────────┘│
│                          │                            │
│  ┌───────────────────────┐  ┌─────────────────────┐ │
│  │   file_service.py     │  │  agent_service.py    │ │
│  │  - 文件处理            │  │  - Agent 逻辑         │ │
│  │  - 向量库 CRUD         │  │  - 检索工具定义      │ │
│  └───────────────────────┘  └─────────────────────┘ │
└─────────────────────────────────────────────────────┘
                          │
         ┌────────────────┼────────────────┐
         ↓                ↓                ↓
    ┌─────────┐    ┌──────────┐    ┌──────────┐
    │ 上传文件 │    │ FAISS    │    │DeepSeek  │
    │ 数据库   │    │ 向量库   │    │   LLM    │
    └─────────┘    └──────────┘    └──────────┘
```

### 2.2 数据流图

```
用户上传文档 → 保存到 data/uploads/
              ↓
         读取文本内容
              ↓
    Markdown 标题切分 (语义块)
              ↓
    递归字符切分 (固定长度)
              ↓
    阿里云 Embedding 向量化
              ↓
      存储到 FAISS 向量库
              ↓
    保存元数据 (metadata.json)
```

---

## 3. 目录结构

```
实战项目二：Agentic RAG/
├── backend/                    # 后端服务
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py             # FastAPI 应用入口
│   │   ├── api/
│   │   │   └── endpoints.py    # API 路由定义
│   │   ├── core/
│   │   │   └── config.py       # 配置 (LLM/Embedding/路径)
│   │   ├── schemas/
│   │   │   └── api_schemas.py  # Pydantic 数据模型
│   │   └── services/
│   │       ├── file_service.py     # 文件 & 向量库操作
│   │       └── agent_service.py    # Agent 对话逻辑
│   ├── data/                    # 数据目录
│   │   ├── uploads/             # 上传的文件
│   │   └── vector_stores/       # FAISS 向量库
│   ├── .env                     # 环境变量
│   └── requirements.txt         # Python 依赖
│
└── frontend/                   # 前端应用
    ├── src/
    │   ├── components/          # React 组件
    │   │   ├── ui/             # shadcn/ui 组件
    │   │   ├── ChatInterface.tsx      # 对话界面
    │   │   ├── KnowledgeBaseManager.tsx  # 知识库管理
    │   │   ├── FileUploadModal.tsx      # 上传弹窗
    │   │   ├── Header.tsx               # 顶部导航
    │   │   └── ...
    │   ├── services/
    │   │   └── api.ts          # API 调用封装
    │   ├── config/
    │   │   └── api.config.ts   # API 配置
    │   ├── App.tsx             # 主应用
    │   └── main.tsx            # 入口
    └── package.json
```

---

## 4. 核心代码解读

### 4.1 后端核心代码

#### 4.1.1 config.py - 配置管理

**文件位置：** `backend/app/core/config.py`

```python
import os
from dotenv import load_dotenv
from langchain_deepseek import ChatDeepSeek
from langchain_community.embeddings import DashScopeEmbeddings

load_dotenv(override=True)

# 路径配置
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
UPLOAD_DIR = os.path.join(BASE_DIR, "data", "uploads")
VECTOR_STORE_DIR = os.path.join(BASE_DIR, "data", "vector_stores")

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(VECTOR_STORE_DIR, exist_ok=True)

# 模型初始化
def get_llm():
    return ChatDeepSeek(
        model="deepseek-chat",
        temperature=0.1,  # RAG 场景温度低一点更准确
        api_key=os.getenv("DEEPSEEK_API_KEY"),
        base_url=os.getenv("DEEPSEEK_BASE_URL")
    )

def get_embeddings():
    return DashScopeEmbeddings(
        model="text-embedding-v2",
        dashscope_api_key=os.getenv("DASHSCOPE_API_KEY")
    )
```

**功能说明：**
- 管理所有路径配置（上传目录、向量库目录）
- 初始化 LLM（DeepSeek-Chat）
- 初始化 Embedding 模型（阿里云 DashScope）

---

#### 4.1.2 file_service.py - 文件和向量库服务

**文件位置：** `backend/app/services/file_service.py`

**核心方法：**

##### (1) save_upload_files - 保存上传文件

```python
@staticmethod
def save_upload_files(files, filenames: List[str]):
    """保存上传的文件到临时目录"""
    saved_paths = []
    for file, filename in zip(files, filenames):
        file_path = os.path.join(UPLOAD_DIR, filename)
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        saved_paths.append(file_path)
    return saved_paths
```

##### (2) build_vector_store - 创建向量库

```python
@staticmethod
def build_vector_store(kb_name: str, file_names: List[str], chunk_size: int, chunk_overlap: int):
    """核心逻辑：读取 -> 提取主题 -> 切分 -> 向量化 -> 保存"""

    # 1. 读取并拼接内容
    full_text = ""
    for fname in file_names:
        path = os.path.join(UPLOAD_DIR, fname)
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                full_text += f.read() + "\n\n"

    # 2. 切分策略 & 主题提取
    # 第一层：按 Markdown Header 切分 (语义块)
    headers_to_split_on = [("#", "Header 1"), ("##", "Header 2"), ("###", "Header 3")]
    md_splitter = MarkdownHeaderTextSplitter(headers_to_split_on=headers_to_split_on)
    header_splits = md_splitter.split_text(full_text)

    # 提取文档主题 (用于动态 System Prompt)
    topics = set()
    for doc in header_splits:
        if "Header 1" in doc.metadata:
            topics.add(doc.metadata["Header 1"])
        if "Header 2" in doc.metadata:
            topics.add(doc.metadata["Header 2"])
    topic_list = list(topics)[:30]  # 取前 30 个

    # 第二层：按字符长度递归切分
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap
    )
    final_splits = text_splitter.split_documents(header_splits)

    # 3. 向量化存储
    embeddings = get_embeddings()
    vector_store = FAISS.from_documents(final_splits, embedding=embeddings)

    # 4. 保存到磁盘
    save_path = os.path.join(VECTOR_STORE_DIR, kb_name)
    os.makedirs(save_path, exist_ok=True)

    # Windows 路径修复 & Metadata 保存
    original_cwd = os.getcwd()
    try:
        os.chdir(save_path)  # 切换工作目录解决 FAISS 中文路径 bug
        vector_store.save_local(".")

        # 保存元数据
        metadata = {
            "kb_name": kb_name,
            "files": file_names,
            "topics": topic_list,
            "doc_count": len(final_splits)
        }
        with open("metadata.json", "w", encoding="utf-8") as f:
            json.dump(metadata, f, ensure_ascii=False, indent=2)
    finally:
        os.chdir(original_cwd)

    return len(final_splits)
```

**关键点：**
- **双层切分**：先按 Markdown 标题切分（保持语义完整性），再按字符长度切分
- **主题提取**：从标题中提取主题，用于生成个性化 System Prompt
- **Windows 路径修复**：通过 `os.chdir()` 解决 FAISS 在中文路径下的兼容性问题

##### (3) load_vector_store - 加载向量库

```python
@staticmethod
def load_vector_store(kb_name: str):
    """加载指定的向量库"""
    path = os.path.join(VECTOR_STORE_DIR, kb_name)
    if not os.path.exists(path):
        return None

    embeddings = get_embeddings()
    try:
        return FAISS.load_local(
            folder_path=path,
            embeddings=embeddings,
            allow_dangerous_deserialization=True
        )
    except Exception:
        # 备用加载方案：切换目录加载
        original_cwd = os.getcwd()
        try:
            os.chdir(path)
            return FAISS.load_local(
                folder_path=".",
                embeddings=embeddings,
                allow_dangerous_deserialization=True
            )
        finally:
            os.chdir(original_cwd)
```

##### (4) load_kb_metadata - 读取知识库元数据

```python
@staticmethod
def load_kb_metadata(kb_name: str) -> Dict[str, Any]:
    """读取知识库的元数据(Topics等)"""
    path = os.path.join(VECTOR_STORE_DIR, kb_name, "metadata.json")
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}
    return {}
```

---

#### 4.1.3 agent_service.py - Agent 对话服务

**文件位置：** `backend/app/services/agent_service.py`

**核心方法：** chat_with_agent

```python
@staticmethod
def chat_with_agent(query: str, kb_name: Optional[str], top_k: int) -> Tuple[str, List[DocSource]]:
    """
    Agentic RAG 主流程：
    1. 动态加载 Metadata
    2. 动态生成 System Prompt
    3. 动态绑定 VectorStore Tool
    """
    llm = get_llm()
    tools = []

    # 默认 System Prompt
    system_context = "你是一名乐于助人的AI助手，请直接回答用户的问题。用户可以上传文档，你会基于用户上传的文档知识进行回答。"

    # === 中间件逻辑：如果有知识库，则注入上下文 ===
    if kb_name:
        vector_store = FileService.load_vector_store(kb_name)
        if vector_store:
            # 1. 读取元数据，构建动态 Prompt
            metadata = FileService.load_kb_metadata(kb_name)
            topics = metadata.get("topics", [])
            topics_str = "、".join(topics) if topics else "通用文档"

            system_context = (
                f"你是一名基于知识库【{kb_name}】的智能助手。\n"
                f"该知识库主要包含以下主题内容：**{topics_str}**。\n"
                "当用户的问题涉及到上述内容或细节时，请务必调用 retrieve_context 工具检索信息来回答。\n"
                "如果问题与知识库无关（例如闲聊），请用你的通用知识回答，并简要告知用户该问题超出了当前知识库范围。"
            )

            # 2. 定义绑定了当前 vector_store 的工具
            @tool(response_format="content_and_artifact")
            def retrieve_context(search_query: str):
                """Retrieve information to help answer a query."""
                # 使用 with_score 是为了给前端提供置信度
                docs_and_scores = vector_store.similarity_search_with_score(search_query, k=top_k)

                # 序列化给 LLM 看 (仅文本)
                serialized = "\n\n".join(
                    (f"Source: {doc.metadata}\nContent: {doc.page_content}")
                    for doc, score in docs_and_scores
                )

                # 构造 Artifact (包含分数，给前端用)
                artifacts = []
                for doc, score in docs_and_scores:
                    doc.metadata["score"] = float(score)  # 将分数注入 metadata
                    artifacts.append(doc)

                return serialized, artifacts

            tools = [retrieve_context]

    # === 创建 Agent ===
    agent = create_agent(llm, tools, system_prompt=system_context)

    # === 执行 Agent ===
    messages = [{"role": "user", "content": query}]
    response = agent.invoke({"messages": messages})

    # === 解析结果 ===
    final_answer = ""
    sources = []

    if "messages" in response:
        msg_list = response["messages"]

        # 1. 获取最后一条 AI 回复
        last_msg = msg_list[-1]
        if isinstance(last_msg, AIMessage):
            final_answer = last_msg.content

        # 2. 遍历获取 ToolMessage 中的 Artifact
        for msg in msg_list:
            if isinstance(msg, ToolMessage) and msg.artifact:
                for doc in msg.artifact:
                    if isinstance(doc, Document):
                        score = doc.metadata.get("score", 0.0)
                        sources.append(DocSource(
                            content=doc.page_content,
                            metadata=doc.metadata,
                            score=score
                        ))

    return final_answer, sources
```

**关键点：**
- **Agentic**：LLM 自己决定是否调用 `retrieve_context` 工具
- **动态 Prompt**：根据知识库元数据生成个性化 System Prompt
- **Content + Artifact**：返回文本给 LLM，返回 Document 对象给前端（带分数）

---

#### 4.1.4 endpoints.py - API 路由

**文件位置：** `backend/app/api/endpoints.py`

| 接口 | 方法 | 功能 |
|-----|------|------|
| `/upload` | POST | 上传文件 |
| `/kb/create` | POST | 创建知识库 |
| `/kb/recall` | POST | 召回测试 |
| `/chat` | POST | Agent 对话 |

---

### 4.2 前端核心代码

#### 4.2.1 App.tsx - 主应用

**文件位置：** `frontend/src/App.tsx`

```typescript
export default function App() {
  const [vectorDatabase, setVectorDatabase] = useState<VectorDatabase | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);

  // 发送消息
  const handleSendMessage = async (content: string) => {
    const userMessage: Message = {
      id: Date.now().toString(),
      content,
      isUser: true
    };

    setMessages(prev => [...prev, userMessage]);
    setIsChatLoading(true);

    try {
      const response = await chat({
        query: content,
        kb_name: vectorDatabase?.name || null,
        top_k: vectorDatabase?.topK || 3,
      });

      // 将后端返回的 sources 转换为 DocumentFragment
      const fragments: DocumentFragment[] = response.sources.map((source, index) => {
        const relevance = 1 / (1 + source.score);  // L2距离转相关性分数
        return {
          id: `${Date.now()}-${index}`,
          content: source.content,
          relevance: relevance,
          index: index + 1,
        };
      });

      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: response.answer,
        isUser: false,
        documentFragments: fragments.length > 0 ? fragments : undefined,
      };

      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      toast.error('对话失败，请重试');
    } finally {
      setIsChatLoading(false);
    }
  };
  // ...
}
```

---

#### 4.2.2 api.ts - API 调用封装

**文件位置：** `frontend/src/services/api.ts`

```typescript
// AI 对话
export async function chat(request: ChatRequest): Promise<ChatResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  }, 60000);

  if (!response.ok) {
    throw new Error(`对话失败: ${response.statusText}`);
  }

  return response.json();
}
```

---

## 5. 完整运行流程示例

### 场景：用户上传《员工手册.md》并询问"年假有多少天？"

### 5.1 步骤 1：用户上传文档

**前端操作：**
1. 点击"开始上传文档"按钮
2. 选择 `模拟公司员工手册.md`
3. 配置参数：
   - 知识库名称：`模拟公司员工手册_知识库`
   - 分段长度：`2048`
   - 重叠长度：`100`
4. 点击"保存"

**前端发送：**
```typescript
// 1. 上传文件
await uploadFiles([file]);

// 2. 创建知识库
await createKnowledgeBase({
  kb_name: "模拟公司员工手册_知识库",
  chunk_size: 2048,
  chunk_overlap: 100,
  file_filenames: ["模拟公司员工手册.md"]
});
```

**后端处理：**
```
endpoints.py (/upload)
    ↓
file_service.save_upload_files()
    → 保存到 data/uploads/模拟公司员工手册.md

endpoints.py (/kb/create)
    ↓
file_service.build_vector_store()
    ↓
1. 读取文件内容
2. Markdown 标题切分 → 得到 12 个一级标题块
3. 递归字符切分 → 得到 45 个文档片段
4. 阿里云 Embedding 向量化
5. 保存到 FAISS (data/vector_stores/模拟公司员工手册_知识库/)
6. 保存元数据 (metadata.json)
```

### 5.2 步骤 2：用户提问

**前端操作：**
1. 在输入框输入："员工年假有多少天？"
2. 点击发送按钮

**前端发送：**
```typescript
await chat({
  query: "员工年假有多少天？",
  kb_name: "模拟公司员工手册_知识库",
  top_k: 3
});
```

### 5.3 步骤 3：后端 Agent 处理

```
endpoints.py (/chat)
    ↓
agent_service.chat_with_agent()
    ↓
1. 加载向量库 FAISS
2. 读取元数据 metadata.json
3. 生成动态 System Prompt:
   "你是一名基于知识库【模拟公司员工手册_知识库】的智能助手。
    该知识库主要包含以下主题内容：**公司概况、入职指南、考勤与假期...**
    当用户的问题涉及到上述内容或细节时，请务必调用 retrieve_context 工具检索信息来回答。"
4. 创建 Agent，绑定 retrieve_context 工具
5. Agent.invoke() → LLM 决策
```

### 5.4 步骤 4：LLM 决策调用工具

**LLM 内部思考：**
```
用户问题："员工年假有多少天？"
知识库主题：包含"考勤与假期"
→ 需要调用 retrieve_context 工具
```

**工具调用：**
```python
retrieve_context("员工年假有多少天？")
    ↓
vector_store.similarity_search_with_score("员工年假有多少天？", k=3)
    ↓
返回 Top 3 相关文档片段（带分数）
```

### 5.5 步骤 5：LLM 生成回答

**LLM 收到：**
```
检索到的文档片段：
1. "年假 入职满一年享受5天年假，每增加一年增加1天，上限15天" (score: 0.23)
2. "假期类型 包括年假、病假、事假、婚假..." (score: 0.45)
3. "考勤与假期 每月允许3次15分钟内的弹性迟到" (score: 0.67)
```

**LLM 生成回答：**
```
根据知识库，员工年假规定如下：
- 入职满一年享受5天年假
- 每增加一年增加1天
- 上限15天
```

### 5.6 步骤 6：前端展示

**前端显示：**
```
用户: 员工年假有多少天？

AI: 根据知识库，员工年假规定如下：
    - 入职满一年享受5天年假
    - 每增加一年增加1天
    - 上限15天

    参考文档片段：
    [文档片段1] 相关性: 0.81
    年假 入职满一年享受5天年假，每增加一年增加1天，上限15天
```

---

## 6. API 接口文档

### 6.1 上传文件

**接口：** `POST /api/upload`

**请求：**
```typescript
const formData = new FormData();
formData.append('files', file);
```

**响应：**
```json
{
  "filenames": ["模拟公司员工手册.md"],
  "message": "Successfully uploaded 1 files."
}
```

### 6.2 创建知识库

**接口：** `POST /api/kb/create`

**请求：**
```json
{
  "kb_name": "员工手册_知识库",
  "chunk_size": 2048,
  "chunk_overlap": 100,
  "file_filenames": ["模拟公司员工手册.md"]
}
```

**响应：**
```json
{
  "kb_name": "员工手册_知识库",
  "total_chunks": 45,
  "message": "Knowledge base created successfully."
}
```

### 6.3 召回测试

**接口：** `POST /api/kb/recall`

**请求：**
```json
{
  "kb_name": "员工手册_知识库",
  "query": "年假有多少天？",
  "top_k": 3
}
```

**响应：**
```json
{
  "results": [
    {
      "content": "年假 入职满一年享受5天年假...",
      "metadata": {"Header 2": "3.3 假期类型"},
      "score": 0.23
    }
  ]
}
```

### 6.4 Agent 对话

**接口：** `POST /api/chat`

**请求：**
```json
{
  "query": "年假有多少天？",
  "kb_name": "员工手册_知识库",
  "top_k": 3
}
```

**响应：**
```json
{
  "answer": "根据知识库，员工年假规定如下：...",
  "sources": [
    {
      "content": "年假 入职满一年享受5天年假...",
      "metadata": {"score": 0.23},
      "score": 0.23
    }
  ]
}
```

---

## 7. 关键技术点总结

### 7.1 Agentic RAG vs 普通 RAG

| 特性 | 普通 RAG | Agentic RAG |
|-----|---------|-------------|
| 检索时机 | 强制每次都检索 | LLM 自主决定是否检索 |
| 适用场景 | 所有问题都基于文档 | 文档相关问题 + 闲聊 |
| 系统提示 | 固定不变 | 动态生成（根据知识库主题） |

### 7.2 双层文档切分

```
原始 Markdown
    ↓ Markdown 标题切分
┌────────────────┐  ┌────────────────┐  ┌────────────────┐
│ 第一章 公司概况  │  │ 第二章 入职指南  │  │ 第三章 考勤假期 │
└────────────────┘  └────────────────┘  └────────────────┘
    ↓ 递归字符切分
┌──┬──┬──┬──┐  ┌──┬──┬──┬──┐  ┌──┬──┬──┬──┐
│  │  │  │  │  │  │  │  │  │  │  │  │  │
45 个文档片段，每个 2048 字符，重叠 100 字符
```

### 7.3 分数转换

**后端返回：** L2 距离（越小越相似）
```python
score = 0.23  # L2 距离
```

**前端转换：** 相关性（越大越相似）
```typescript
const relevance = 1 / (1 + score);  // 0.81
```

---

## 8. 故障排查

### 8.1 常见问题

**问题 1：向量库创建失败**
- 检查阿里云 API Key 是否有效
- 检查文档编码是否为 UTF-8
- 查看 data/uploads/ 目录是否有文件

**问题 2：检索结果不相关**
- 增加 top_k 值
- 调整 chunk_size（可以尝试 1024 或 4096）
- 检查切分后的文档内容是否完整

**问题 3：Agent 不调用检索工具**
- 检查 System Prompt 是否正确生成
- 确认知识库主题是否与用户问题相关
- 查看 LLM 返回的 Tool Message

---

## 9. 总结

这个项目是一个完整的 Agentic RAG 实现，核心特点：

1. ✅ **Agent 自主决策** - LLM 决定是否检索
2. ✅ **动态 Prompt** - 根据知识库主题生成个性化提示
3. ✅ **双层切分** - 保持语义完整性
4. ✅ **前后端分离** - FastAPI + React
5. ✅ **阿里云 Embedding** - 稳定的中文向量服务
6. ✅ **DeepSeek LLM** - 高性价比的对话模型

**适用场景：**
- 企业知识库问答
- 产品文档助手
- 技术支持机器人
- 学习资料检索

---

*文档生成时间：2025年*
*项目路径：`实战项目二：Agentic RAG/`*
