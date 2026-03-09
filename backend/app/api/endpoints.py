from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Body
from typing import List, Dict, Any
from app.schemas.api_schemas import (
    CreateKBRequest, KBResponse,
    ChatRequest, ChatResponse,
    RecallTestRequest, RecallTestResponse,
    RebuildKBRequest, RebuildKBResponse
)
from app.services.file_service import FileService
from app.services.agent_service import AgentService
from app.core.config import LLM_MODELS, EMBEDDING_MODELS

router = APIRouter()

@router.get("/models", summary="获取可用的模型列表")
async def get_models():
    """返回所有可用的LLM和Embedding模型配置"""
    return {
        "llm_models": LLM_MODELS,
        "embedding_models": EMBEDDING_MODELS
    }

@router.get("/kb/list", summary="获取所有知识库列表")
async def list_knowledge_bases():
    """返回所有已创建的知识库列表"""
    try:
        kb_list = FileService.list_knowledge_bases()
        return {"knowledge_bases": kb_list}
    except Exception as e:
        print(f"Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/kb/{kb_name}", summary="删除知识库")
async def delete_knowledge_base(kb_name: str):
    """删除指定的知识库"""
    try:
        success = FileService.delete_knowledge_base(kb_name)
        if success:
            return {"message": f"知识库 '{kb_name}' 已删除"}
        else:
            raise HTTPException(status_code=404, detail=f"知识库 '{kb_name}' 不存在")
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/kb/rebuild", response_model=RebuildKBResponse, summary="重建知识库")
async def rebuild_kb(request: RebuildKBRequest):
    """使用新的分块参数重新处理知识库

    该功能会使用新的参数对知识库的原始文件重新进行分块和向量化处理
    """
    try:
        count = FileService.rebuild_vector_store(
            kb_name=request.kb_name,
            chunk_size=request.chunk_size,
            chunk_overlap=request.chunk_overlap,
            top_k=request.top_k
        )
        return RebuildKBResponse(
            kb_name=request.kb_name,
            total_chunks=count,
            message=f"知识库 '{request.kb_name}' 已成功重新处理，共生成 {count} 个片段"
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        print(f"Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/upload", summary="上传文件")
async def upload_files(files: List[UploadFile] = File(...)):
    """支持多文件上传，返回文件名列表供后续建库使用"""
    filenames = [f.filename for f in files]
    try:
        saved_paths = FileService.save_upload_files(files, filenames)
        return {"filenames": filenames, "message": f"Successfully uploaded {len(files)} files."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/kb/create", response_model=KBResponse, summary="创建/重建知识库")
async def create_kb(request: CreateKBRequest):
    """根据上传的文件名列表创建向量库"""
    try:
        count = FileService.build_vector_store(
            kb_name=request.kb_name,
            file_names=request.file_filenames,
            chunk_size=request.chunk_size,
            chunk_overlap=request.chunk_overlap,
            top_k=request.top_k
        )
        return KBResponse(
            kb_name=request.kb_name,
            total_chunks=count,
            message="Knowledge base created successfully."
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/kb/recall", response_model=RecallTestResponse, summary="知识库召回测试")
async def recall_test(request: RecallTestRequest):
    """仅检索，不对话，返回带分数的片段"""
    try:
        results = AgentService.recall_test(
            kb_name=request.kb_name,
            query=request.query,
            top_k=request.top_k
        )
        return RecallTestResponse(results=results)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/chat", response_model=ChatResponse, summary="与Agent对话")
async def chat(request: ChatRequest):
    """
    Agentic RAG 对话接口
    如果提供了 kb_name，Agent 将尝试调用检索工具。
    返回结果包含 answer 和 sources (如果有检索)。
    """
    try:
        answer, sources = AgentService.chat_with_agent(
            query=request.query,
            kb_name=request.kb_name,
            top_k=request.top_k,
            llm_provider=request.llm_provider,
            llm_model=request.llm_model
        )
        return ChatResponse(
            answer=answer,
            sources=sources,
            llm_provider=request.llm_provider,
            llm_model=request.llm_model
        )
    except Exception as e:
        print(f"Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))