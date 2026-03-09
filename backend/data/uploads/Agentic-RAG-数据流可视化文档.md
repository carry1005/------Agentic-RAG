# Agentic RAG 系统：文件上传与查询流程可视化

---

## 目录

1. [系统架构总览](#1-系统架构总览)
2. [场景一：文件上传流程](#2-场景一文件上传流程)
3. [场景二：用户查询流程](#3-场景二用户查询流程)
4. [代码调用关系图](#4-代码调用关系图)
5. [数据结构说明](#5-数据结构说明)

---

## 1. 系统架构总览

### 1.1 系统组成图

```mermaid
graph TB
    subgraph 前端层
        A[用户浏览器]
        B[ChatInterface.tsx<br/>对话界面]
        C[KnowledgeBaseManager.tsx<br/>知识库管理]
        D[FileUploadModal.tsx<br/>上传弹窗]
        A --> B
        A --> C
        C --> D
    end

    subgraph API层
        E[endpoints.py<br/>API路由]
        F[POST /upload<br/>上传文件]
        G[POST /kb/create<br/>创建知识库]
        H[POST /chat<br/>Agent对话]
    end

    subgraph 服务层
        I[file_service.py<br/>文件/向量库服务]
        J[agent_service.py<br/>Agent对话服务]
    end

    subgraph 数据层
        K[data/uploads/<br/>上传文件]
        L[data/vector_stores/<br/>FAISS向量库]
        M[metadata.json<br/>元数据]
        N[阿里云Embedding<br/>DashScope API]
        O[DeepSeek LLM<br/>对话生成]
    end

    D --> F
    F --> E
    E --> I
    I --> K

    D --> G
    G --> E
    E --> I
    I --> N
    I --> L
    I --> M

    B --> H
    H --> E
    E --> J
    J --> L
    J --> O
```

### 1.2 核心文件职责

| 文件 | 类型 | 职责 |
|-----|------|------|
| `ChatInterface.tsx` | 前端 | 用户对话界面，显示消息和文档片段 |
| `KnowledgeBaseManager.tsx` | 前端 | 知识库管理，上传、召回测试 |
| `FileUploadModal.tsx` | 前端 | 文件上传弹窗，配置参数 |
| `api.ts` | 前端 | API 调用封装 |
| `endpoints.py` | 后端 | API 路由定义 |
| `file_service.py` | 后端 | 文件处理、向量库 CRUD |
| `agent_service.py` | 后端 | Agent 对话逻辑、工具定义 |

---

## 2. 场景一：文件上传流程

### 2.1 完整流程图

```mermaid
sequenceDiagram
    participant U as 用户
    participant F as 前端(FileUploadModal)
    participant API as 后端API(endpoints)
    participant FS as 文件服务(file_service)
    participant Embed as 阿里云Embedding
    participant FAISS as 向量库(FAISS)

    U->>F: 1. 点击"选择文件"
    F->>F: 2. 选择 .md 文件
    U->>F: 3. 配置参数(名称/切分长度等)
    U->>F: 4. 点击"下一步"

    Note over F: 文件上传阶段
    F->>API: POST /upload<br/>FormData{files}
    API->>FS: save_upload_files()
    FS->>FS: 写入 data/uploads/

    API-->>F: 返回文件名列表
    F->>F: 显示"下一步"按钮

    U->>F: 5. 点击"保存"(开始创建知识库)

    Note over F: 知识库创建阶段
    F->>API: POST /kb/create<br/>{kb_name, chunk_size,...}
    API->>FS: build_vector_store()

    FS->>FS: 6. 读取文件内容<br/>Read text from data/uploads/

    FS->>FS: 7. Markdown标题切分<br/>MarkdownHeaderTextSplitter
    Note over FS: 按一级/二级/三级标题<br/>切分出语义块

    FS->>FS: 8. 提取主题(Topics)<br/>从标题中提取

    FS->>FS: 9. 递归字符切分<br/>RecursiveCharacterTextSplitter
    Note over FS: 按chunk_size切分<br/>重叠chunk_overlap

    FS->>Embed: 10. 调用Embedding API<br/>向量化所有文档片段

    Embed-->>FS: 返回向量数组

    FS->>FAISS: 11. 创建FAISS索引<br/>FAISS.from_documents()

    FS->>FS: 12. 保存向量库<br/>save to data/vector_stores/

    FS->>FS: 13. 保存元数据<br/>save metadata.json

    API-->>F: 返回{total_chunks: 45}
    F->>U: 显示"创建成功"
```

### 2.2 详细代码调用链

#### 步骤 1：前端触发上传

**前端文件：** `FileUploadModal.tsx` (第 39-66 行)

```typescript
handleCreateKnowledgeBase = async () => {
  // 调用 createKnowledgeBase API
  const result = await createKnowledgeBase({
    kb_name: dbName,           // "模拟公司员工手册_知识库"
    chunk_size: maxChunkSize,   // 2048
    chunk_overlap: maxOverlap, // 100
    file_filenames: uploadedFilenames  // ["模拟公司员工手册.md"]
  });
}
```

#### 步骤 2：API 封装层

**前端文件：** `api.ts` (第 108-123 行)

```typescript
export async function createKnowledgeBase(request: CreateKBRequest) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/kb/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  return response.json();
}
```

**发送的 HTTP 请求：**
```http
POST http://localhost:8002/api/kb/create
Content-Type: application/json

{
  "kb_name": "模拟公司员工手册_知识库",
  "chunk_size": 2048,
  "chunk_overlap": 100,
  "file_filenames": ["模拟公司员工手册.md"]
}
```

#### 步骤 3：后端 API 路由

**后端文件：** `endpoints.py` (第 23-39 行)

```python
@router.post("/kb/create", response_model=KBResponse)
async def create_kb(request: CreateKBRequest):
    """根据上传的文件名列表创建向量库"""
    try:
        # 🔍 调用 file_service.build_vector_store()
        count = FileService.build_vector_store(
            kb_name=request.kb_name,
            file_names=request.file_filenames,
            chunk_size=request.chunk_size,
            chunk_overlap=request.chunk_overlap
        )
        return KBResponse(
            kb_name=request.kb_name,
            total_chunks=count,
            message="Knowledge base created successfully."
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

#### 步骤 4：构建向量库

**后端文件：** `file_service.py` (第 24-93 行)

```python
@staticmethod
def build_vector_store(kb_name: str, file_names: List[str],
                         chunk_size: int, chunk_overlap: int):
    # ===== 第一阶段：读取文件 =====
    full_text = ""
    for fname in file_names:
        path = os.path.join(UPLOAD_DIR, fname)  # 🔍 读取 data/uploads/
        with open(path, "r", encoding="utf-8") as f:
            full_text += f.read() + "\n\n"

    # ===== 第二阶段：文档切分 =====
    # 2.1 按 Markdown 标题切分
    md_splitter = MarkdownHeaderTextSplitter(
        headers_to_split_on=[
            ("#", "Header 1"),
            ("##", "Header 2"),
            ("###", "Header 3")
        ]
    )
    header_splits = md_splitter.split_text(full_text)
    # 结果：[Document1, Document2, ...] 每个 Document 是一个语义块

    # 2.2 提取主题（用于后续生成动态 Prompt）
    topics = set()
    for doc in header_splits:
        if "Header 1" in doc.metadata:
            topics.add(doc.metadata["Header 1"])
        if "Header 2" in doc.metadata:
            topics.add(doc.metadata["Header 2"])
    topic_list = list(topics)[:30]  # 最多取30个主题

    # 2.3 递归字符切分
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,        # 2048
        chunk_overlap=chunk_overlap  # 100
    )
    final_splits = text_splitter.split_documents(header_splits)
    # 结果：45个文档片段，每个约2048字符

    # ===== 第三阶段：向量化 =====
    # 🔍 调用 get_embeddings()
    embeddings = get_embeddings()  # DashScopeEmbeddings
    # 🔍 调用 FAISS.from_documents()
    vector_store = FAISS.from_documents(final_splits, embedding=embeddings)
    # 内部会调用阿里云 API 将文本转为向量

    # ===== 第四阶段：保存到磁盘 =====
    save_path = os.path.join(VECTOR_STORE_DIR, kb_name)
    os.makedirs(save_path, exist_ok=True)

    # 4.1 保存 FAISS 索引
    original_cwd = os.getcwd()
    try:
        os.chdir(save_path)  # 切换目录（解决中文路径问题）
        vector_store.save_local(".")  # 保存到 data/vector_stores/知识库名/

        # 4.2 保存元数据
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

    return len(final_splits)  # 返回 45
```

### 2.3 数据结构变化图

```
原始文件
├── 模拟公司员工手册.md (380 行)
         ↓
Markdown 标题切分
├── 文档块 1: 第一章 公司概况 (Header 1)
├── 文档块 2: 第二章 入职指南 (Header 1)
├── 文档块 3: 第三章 考勤与假期 (Header 1)
├── 文档块 4: 3.1 考勤制度 (Header 2)
├── ... 共 12 个语义块
         ↓
递归字符切分
├── 片段 1: "科技创新有限公司成立于..." (2048 字符)
├── 片段 2: "...是一家专注于人工智能..." (2048 字符，重叠 100)
├── ... 共 45 个片段
         ↓
阿里云 Embedding
├── 向量 1: [0.23, -0.45, 0.67, ...] (1536 维)
├── 向量 2: [0.12, -0.34, 0.89, ...] (1536 维)
├── ... 共 45 个向量
         ↓
FAISS 索引 + 保存
├── data/vector_stores/模拟公司员工手册_知识库/
│   ├── index.faiss
│   └── metadata.json
```

---

## 3. 场景二：用户查询流程

### 3.1 完整流程图

```mermaid
sequenceDiagram
    participant U as 用户
    participant CI as ChatInterface
    participant API as 后端API
    participant AG as Agent服务
    participant FS as 文件服务
    participant LLM as DeepSeek LLM
    participant FAISS as 向量库

    U->>CI: 1. 输入问题<br/>"年假有多少天？"
    CI->>CI: 2. 添加到消息列表

    CI->>API: 3. POST /chat<br/>{query, kb_name, top_k}
    API->>AG: 4. chat_with_agent()

    Note over AG: 准备阶段
    AG->>FS: 5. load_vector_store(知识库名)
    FS->>FAISS: 6. 加载 FAISS 索引<br/>from data/vector_stores/

    AG->>FS: 7. load_kb_metadata()
    FS-->>AG: 8. 返回元数据{topics, files,...}

    AG->>AG: 9. 生成动态 System Prompt<br/>基于知识库主题

    AG->>AG: 10. 定义 retrieve_context 工具<br/>绑定当前 vector_store

    AG->>AG: 11. 创建 Agent<br/>create_agent(llm, tools, prompt)

    Note over AG: Agent 执行阶段
    AG->>LLM: 12. invoke(user_message)

    Note over LLM: LLM 思考与决策
    LLM->>LLM: 13. 分析问题与知识库主题<br/>判断: 需要检索

    LLM->>AG: 14. 调用 retrieve_context 工具

    AG->>FAISS: 15. similarity_search_with_score("年假", k=3)
    FAISS-->>AG: 16. 返回 Top 3 文档片段<br/>带 L2 距离分数

    AG->>AG: 17. 序列化为文本<br/>供 LLM 使用

    AG->>LLM: 18. 返回工具结果

    Note over LLM: 生成回答
    LLM->>LLM: 19. 基于检索结果生成回答

    LLM-->>AG: 20. 返回最终回答

    AG-->>API: 21. 返回{answer, sources}

    API-->>CI: 22. 返回 JSON

    CI->>CI: 23. 转换分数 (L2距离 → 相关性)
    CI->>CI: 24. 显示 AI 回答 + 参考文档片段
```

### 3.2 详细代码调用链

#### 步骤 1：前端用户输入

**前端文件：** `ChatInterface.tsx` (第 32-36 行)

```typescript
const handleSend = () => {
  if (inputValue.trim()) {
    onSendMessage(inputValue);  // "年假有多少天？"
    setInputValue('');
  }
};
```

#### 步骤 2：App 发送请求

**前端文件：** `App.tsx` (第 76-91 行)

```typescript
const handleSendMessage = async (content: string) => {
  const userMessage: Message = {
    id: Date.now().toString(),
    content,  // "年假有多少天？"
    isUser: true
  };

  setMessages(prev => [...prev, userMessage]);
  setIsChatLoading(true);

  try {
    // 🔍 调用 chat API
    const response = await chat({
      query: content,
      kb_name: vectorDatabase?.name || null,  // "模拟公司员工手册_知识库"
      top_k: vectorDatabase?.topK || 3,
    });

    // 处理返回的 sources
    const fragments: DocumentFragment[] = response.sources.map((source, index) => {
      const relevance = 1 / (1 + source.score);  // 分数转换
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
```

#### 步骤 3：前端 API 调用

**前端文件：** `api.ts` (第 148-163 行)

```typescript
export async function chat(request: ChatRequest): Promise<ChatResponse> {
  const response = await fetchWithTimeout(`${API_BASE_URL}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  }, 60000);  // 60 秒超时
  return response.json();
}
```

**HTTP 请求：**
```http
POST http://localhost:8002/api/chat
Content-Type: application/json

{
  "query": "年假有多少天？",
  "kb_name": "模拟公司员工手册_知识库",
  "top_k": 3
}
```

#### 步骤 4：后端 API 路由

**后端文件：** `endpoints.py` (第 63-79 行)

```python
@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Agentic RAG 对话接口"""
    try:
        # 🔍 调用 Agent 服务
        answer, sources = AgentService.chat_with_agent(
            query=request.query,           # "年假有多少天？"
            kb_name=request.kb_name,       # "模拟公司员工手册_知识库"
            top_k=request.top_k             # 3
        )
        return ChatResponse(answer=answer, sources=sources)
    except Exception as e:
        print(f"Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
```

#### 步骤 5：Agent 对话服务（核心）

**后端文件：** `agent_service.py` (第 14-105 行)

```python
@staticmethod
def chat_with_agent(query: str, kb_name: Optional[str], top_k: int):
    """Agentic RAG 主流程"""
    llm = get_llm()  # DeepSeek-Chat
    tools = []

    # ===== 生成动态 System Prompt =====
    system_context = "你是一名乐于助人的AI助手..."

    if kb_name:
        # 5.1 加载向量库
        vector_store = FileService.load_vector_store(kb_name)

        # 5.2 读取元数据
        metadata = FileService.load_kb_metadata(kb_name)
        topics = metadata.get("topics", [])
        topics_str = "、".join(topics)

        # 5.3 生成个性化 System Prompt
        system_context = (
            f"你是一名基于知识库【{kb_name}】的智能助手。\n"
            f"该知识库主要包含以下主题内容：**{topics_str}**。\n"
            "当用户的问题涉及到上述内容或细节时，请务必调用 retrieve_context 工具检索信息来回答。\n"
            "如果问题与知识库无关（例如闲聊），请用你的通用知识回答。"
        )

        # 5.4 定义检索工具
        @tool(response_format="content_and_artifact")
        def retrieve_context(search_query: str):
            """Retrieve information to help answer a query."""
            # 向量检索
            docs_and_scores = vector_store.similarity_search_with_score(
                search_query, k=top_k
            )

            # 序列化为文本（给 LLM）
            serialized = "\n\n".join(
                f"Source: {doc.metadata}\nContent: {doc.page_content}"
                for doc, score in docs_and_scores
            )

            # 保存 Artifact（给前端，带分数）
            artifacts = []
            for doc, score in docs_and_scores:
                doc.metadata["score"] = float(score)
                artifacts.append(doc)

            return serialized, artifacts

        tools = [retrieve_context]

    # ===== 创建 Agent =====
    agent = create_agent(llm, tools, system_prompt=system_context)

    # ===== 执行 Agent =====
    messages = [{"role": "user", "content": query}]
    response = agent.invoke({"messages": messages})

    # ===== 解析结果 =====
    final_answer = ""
    sources = []

    msg_list = response["messages"]

    # 获取 AI 回答
    last_msg = msg_list[-1]
    if isinstance(last_msg, AIMessage):
        final_answer = last_msg.content

    # 获取检索到的文档片段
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

#### 步骤 6：向量检索

**后端文件：** `file_service.py` (第 96-120 行)

```python
@staticmethod
def load_vector_store(kb_name: str):
    """加载指定的向量库"""
    path = os.path.join(VECTOR_STORE_DIR, kb_name)
    embeddings = get_embeddings()

    # 从 data/vector_stores/知识库名/ 加载 FAISS 索引
    return FAISS.load_local(
        folder_path=path,
        embeddings=embeddings,
        allow_dangerous_deserialization=True
    )
```

**向量检索调用：**
```python
# 在 agent_service.py 中
docs_and_scores = vector_store.similarity_search_with_score(
    "年假有多少天？",
    k=3
)

# 返回示例：
# [
#   (Document(content="年假 入职满一年享受5天年假...", score=0.23),
#   (Document(content="假期类型 包括年假、病假...", score=0.45),
#   (Document(content="3.3 假期类型 ...", score=0.67)
# ]
```

---

## 4. 代码调用关系图

### 4.1 文件上传调用关系

```mermaid
graph LR
    A[FileUploadModal.tsx] -->|createKnowledgeBase| B[api.ts]
    B -->|fetch POST /kb/create| C[endpoints.py]
    C -->|build_vector_store| D[file_service.py]
    D -->|read| E[data/uploads/]
    D -->|MarkdownHeaderTextSplitter| F[langchain_text_splitters]
    D -->|RecursiveCharacterTextSplitter| F
    D -->|DashScopeEmbeddings| G[阿里云 API]
    D -->|FAISS.from_documents| H[data/vector_stores/]
```

### 4.2 用户查询调用关系

```mermaid
graph TB
    A[ChatInterface.tsx] -->|handleSendMessage| B[App.tsx]
    B -->|chat| C[api.ts]
    C -->|fetch POST /chat| D[endpoints.py]
    D -->|chat_with_agent| E[agent_service.py]

    E -->|load_vector_store| F[file_service.py]
    F -->|FAISS.load_local| G[data/vector_stores/]

    E -->|load_kb_metadata| F
    F -->|读取| H[metadata.json]

    E -->|create_agent| I[langchain.agents]
    I -->|similarity_search_with_score| G

    E -->|invoke| J[DeepSeek LLM]
    J -->|tool call| K[retrieve_context]
    K -->|similarity_search_with_score| G
```

---

## 5. 数据结构说明

### 5.1 请求/响应数据结构

#### 文件上传请求

```json
{
  "kb_name": "模拟公司员工手册_知识库",
  "chunk_size": 2048,
  "chunk_overlap": 100,
  "file_filenames": ["模拟公司员工手册.md"]
}
```

#### 文件上传响应

```json
{
  "kb_name": "模拟公司员工手册_知识库",
  "total_chunks": 45,
  "message": "Knowledge base created successfully."
}
```

#### 用户查询请求

```json
{
  "query": "年假有多少天？",
  "kb_name": "模拟公司员工手册_知识库",
  "top_k": 3
}
```

#### 用户查询响应

```json
{
  "answer": "根据知识库，员工年假规定如下：\n- 入职满一年享受5天年假\n- 每增加一年增加1天\n- 上限15天",
  "sources": [
    {
      "content": "年假 入职满一年享受5天年假，每增加一年增加1天，上限15天",
      "metadata": {
        "Header 2": "3.3 假期类型",
        "score": 0.23
      },
      "score": 0.23
    }
  ]
}
```

### 5.2 存储数据结构

#### metadata.json

```json
{
  "kb_name": "模拟公司员工手册_知识库",
  "files": ["模拟公司员工手册.md"],
  "topics": [
    "公司概况",
    "入职指南",
    "考勤与假期",
    "薪酬福利",
    "行为规范",
    "培训与发展",
    "绩效考核",
    "离职管理",
    "差旅与费用管理",
    "IT与办公设备管理",
    "会议与沟通规范"
  ],
  "doc_count": 45
}
```

---

## 6. 时间线总结

### 文件上传时间线

| 时间 | 操作 | 文件位置 |
|-----|------|---------|
| 0ms | 用户选择文件 | 浏览器 |
| 100ms | 发送 POST /upload | 前端 |
| 200ms | 保存到 data/uploads/ | 后端 |
| 300ms | 读取文件内容 | file_service.py |
| 400ms | Markdown 标题切分 | MarkdownHeaderTextSplitter |
| 500ms | 提取主题 topics | file_service.py |
| 600ms | 递归字符切分 | RecursiveCharacterTextSplitter |
| 800ms | 调用阿里云 Embedding API | DashScope |
| 3000ms | 创建 FAISS 索引 | FAISS |
| 3100ms | 保存向量库 | data/vector_stores/ |
| 3150ms | 保存元数据 | metadata.json |
| 3200ms | 返回成功 | 前端显示完成 |

### 用户查询时间线

| 时间 | 操作 | 调用方 |
|-----|------|--------|
| 0ms | 用户输入问题 | 浏览器 |
| 50ms | 发送 POST /chat | api.ts |
| 100ms | 路由到 Agent 服务 | endpoints.py |
| 150ms | 加载 FAISS 向量库 | file_service.py |
| 200ms | 读取元数据 | file_service.py |
| 250ms | 生成动态 Prompt | agent_service.py |
| 300ms | 创建 Agent | langchain.agents |
| 350ms | LLM 开始思考 | DeepSeek API |
| 400ms | LLM 决策调用工具 | Agent |
| 450ms | 向量检索 | FAISS |
| 500ms | 返回检索结果 | agent_service.py |
| 2000ms | LLM 生成回答 | DeepSeek API |
| 2100ms | 返回最终结果 | api.ts |
| 2200ms | 显示回答 | ChatInterface.tsx |

---

## 7. 关键路径图解

### 7.1 核心数据流

```
┌─────────────────────────────────────────────────────┐
│                   用户请求入口                         │
└─────────────────────────────────────────────────────┘
                         ↓
        ┌───────────────────────────────────┐
        │   api.ts (前端 API 封装)          │
        │   - chat()                        │
        │   - createKnowledgeBase()         │
        └───────────────────────────────────┘
                         ↓
        ┌───────────────────────────────────┐
        │   endpoints.py (后端路由)         │
        │   - POST /chat                    │
        │   - POST /kb/create               │
        └───────────────────────────────────┘
                         ↓
    ┌────────────────┬────────────────────────┐
    │                │                        │
┌───▼────┐    ┌─────▼──────┐    ┌───────────▼─────────┐
│ file_  │    │  agent_    │    │  config.py         │
│ service│    │  service   │    │  - get_llm()       │
└────────┘    └──────┬─────┘    │  - get_embeddings()│
                    │           └─────────────────────┘
        ┌───────────┴──────────┐
        │      FAISS 向量库      │
        │  (相似度检索)          │
        └──────────────────────┘
```

---

## 8. 导出 PDF 说明

### 8.1 推荐工具

| 工具 | 下载地址 | 特点 |
|-----|---------|------|
| **Typora** | https://typora.io/ | 所见即所得，完美支持 Mermaid |
| **VS Code** + 插件 | code.visualstudio.com | 安装 Markdown PDF 插件 |
| **Obsidian** | https://obsidian.md/ | 支持 Mermaid，可导出 PDF |

### 8.2 导出步骤（Typora）

1. 下载并安装 Typora
2. 用 Typora 打开此文档
3. 菜单 → 文件 → 导出 → PDF
4. 选择保存路径和文件名

---

*文档生成时间：2025-03*
*适用于：Agentic RAG 项目完整流程解析*
