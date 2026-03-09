import React, { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { ScrollArea } from './ui/scroll-area';
import { Upload, Search, Database, FileText, Trash2, Settings, RefreshCw } from 'lucide-react';
import { listKnowledgeBases, deleteKnowledgeBase, rebuildKnowledgeBase, type KnowledgeBaseInfo } from '../services/api';
import type { VectorDatabase, DocumentFragment } from '../App';
import { toast } from 'sonner';

interface KnowledgeBaseManagerProps {
  vectorDatabase: VectorDatabase | null;
  retrievedFragments: DocumentFragment[];
  onStartUpload: () => void;
  onRetrievalTest: (query: string) => void;
  onDocumentFragmentClick: (fragment: DocumentFragment) => void;
  onDeleteDatabase: () => void;
  onKnowledgeBaseSelect?: (kbInfo: { name: string; totalChunks: number; chunk_size?: number; chunk_overlap?: number; top_k?: number }) => void;
  onVectorDatabaseUpdate?: (db: VectorDatabase) => void;
}

export function KnowledgeBaseManager({
  vectorDatabase,
  retrievedFragments,
  onStartUpload,
  onRetrievalTest,
  onDocumentFragmentClick,
  onDeleteDatabase,
  onKnowledgeBaseSelect,
  onVectorDatabaseUpdate
}: KnowledgeBaseManagerProps) {
  const [testQuery, setTestQuery] = useState('');
  const [kbList, setKbList] = useState<KnowledgeBaseInfo[]>([]);
  const [isLoadingKbList, setIsLoadingKbList] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [editParams, setEditParams] = useState({
    maxChunkSize: vectorDatabase?.maxChunkSize || 500,
    maxOverlap: vectorDatabase?.maxOverlap || 50,
    topK: vectorDatabase?.topK || 3
  });

  // 获取知识库列表
  const fetchKnowledgeBases = async () => {
    setIsLoadingKbList(true);
    try {
      const response = await listKnowledgeBases();
      setKbList(response.knowledge_bases);
    } catch (error) {
      console.error('Failed to fetch knowledge bases:', error);
    } finally {
      setIsLoadingKbList(false);
    }
  };

  // 初始加载和刷新知识库列表
  React.useEffect(() => {
    fetchKnowledgeBases();
  }, []);

  // 当vectorDatabase变化时更新编辑参数
  React.useEffect(() => {
    if (vectorDatabase) {
      setEditParams({
        maxChunkSize: vectorDatabase.maxChunkSize,
        maxOverlap: vectorDatabase.maxOverlap,
        topK: vectorDatabase.topK
      });
    }
  }, [vectorDatabase]);

  const handleTestSubmit = () => {
    if (testQuery.trim()) {
      onRetrievalTest(testQuery);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleTestSubmit();
    }
  };

  const truncateText = (text: string, maxLength: number) => {
    return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
  };

  const handleSelectKnowledgeBase = async (kbInfo: KnowledgeBaseInfo) => {
    if (onKnowledgeBaseSelect) {
      onKnowledgeBaseSelect({
        name: kbInfo.name,
        totalChunks: kbInfo.total_chunks,
        chunk_size: kbInfo.chunk_size,
        chunk_overlap: kbInfo.chunk_overlap,
        top_k: kbInfo.top_k
      });
    }
  };

  const handleUpdateParams = async () => {
    if (!vectorDatabase) return;

    setIsRebuilding(true);
    try {
      // 调用后端API重新构建知识库
      const response = await rebuildKnowledgeBase({
        kb_name: vectorDatabase.name,
        chunk_size: editParams.maxChunkSize,
        chunk_overlap: editParams.maxOverlap,
        top_k: editParams.topK
      });

      // 更新本地状态
      if (onVectorDatabaseUpdate) {
        onVectorDatabaseUpdate({
          ...vectorDatabase,
          maxChunkSize: editParams.maxChunkSize,
          maxOverlap: editParams.maxOverlap,
          topK: editParams.topK,
          totalChunks: response.total_chunks
        });
      }

      // 刷新知识库列表以获取最新的total_chunks
      await fetchKnowledgeBases();

      toast.success(`知识库重建成功！共生成 ${response.total_chunks} 个片段`);
      setShowSettings(false);
    } catch (error) {
      console.error('Failed to rebuild knowledge base:', error);
      const errorMessage = error instanceof Error ? error.message : '重建知识库失败，请重试';
      toast.error(errorMessage);
    } finally {
      setIsRebuilding(false);
    }
  };

  const handleDeleteKb = async (kbName: string) => {
    try {
      await deleteKnowledgeBase(kbName);
      await fetchKnowledgeBases();
      if (vectorDatabase?.name === kbName) {
        onDeleteDatabase();
      }
    } catch (error) {
      console.error('Failed to delete knowledge base:', error);
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* 知识库选择和标题 - 固定在顶部 */}
      <div className="p-3 border-b border-[#6b7280]/30 bg-gradient-to-br from-white/60 to-[#e5e7eb]/20 transition-colors duration-300">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-2">
            <Database className="w-4 h-4 text-[#6b7280] transition-colors duration-300" />
            <h3 className="text-sm text-[#374151] font-semibold transition-colors duration-300">知识库管理</h3>
          </div>
          <div className="flex items-center space-x-1">
            <Button
              onClick={onStartUpload}
              className="bg-gradient-to-r from-[#4b5563] via-[#6b7280] to-[#9ca3af] hover:from-[#4b5563]/90 hover:via-[#6b7280]/90 hover:to-[#9ca3af]/90 text-black border-0 shadow-md backdrop-blur-sm transition-colors duration-300 text-xs px-2 py-1"
              title="新增知识库"
            >
              <Upload className="w-3 h-3 mr-1" />
              新增
            </Button>
            {vectorDatabase && (
              <>
                <Button
                  onClick={() => setShowSettings(!showSettings)}
                  variant="outline"
                  size="sm"
                  className="bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 border-[#6b7280]/40 text-black hover:text-gray-800 backdrop-blur-sm shadow-sm transition-colors duration-300"
                  title="参数设置"
                >
                  <Settings className="w-3 h-3" />
                </Button>
                <Button
                  onClick={() => {
                    if (vectorDatabase) {
                      handleDeleteKb(vectorDatabase.name);
                    }
                  }}
                  variant="outline"
                  size="sm"
                  className="bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 border-[#6b7280]/40 text-black hover:text-gray-800 backdrop-blur-sm shadow-sm transition-colors duration-300"
                  title="删除知识库"
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </>
            )}
            <Button
              onClick={fetchKnowledgeBases}
              variant="outline"
              size="sm"
              disabled={isLoadingKbList}
              className="bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 border-[#6b7280]/40 text-black hover:text-gray-800 backdrop-blur-sm shadow-sm transition-colors duration-300"
              title="刷新列表"
            >
              <RefreshCw className={`w-3 h-3 ${isLoadingKbList ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {/* 知识库列表下拉框 - 始终显示 */}
        <div>
          <label className="text-xs text-gray-600 font-semibold mb-1.5 block transition-colors duration-300">📚 选择已有知识库</label>
          <select
            className="w-full px-2 py-2 text-xs rounded-lg border-2 border-[#6b7280]/40 bg-white/90 text-gray-800 font-medium cursor-pointer hover:bg-white hover:border-[#4b5563]/60 focus:outline-none focus:ring-2 focus:ring-[#6b7280]/50 focus:border-[#374151] transition-all duration-300 shadow-sm"
            onChange={(e) => {
              if (e.target.value) {
                const selected = kbList.find(kb => kb.name === e.target.value);
                if (selected) handleSelectKnowledgeBase(selected);
              }
            }}
            value={vectorDatabase?.name || ""}
          >
            <option value="" disabled>
              {vectorDatabase ? vectorDatabase.name : "选择一个知识库..."}
            </option>
            {kbList.map((kb) => (
              <option key={kb.name} value={kb.name}>
                {kb.name} ({kb.total_chunks} 个片段)
              </option>
            ))}
          </select>
        </div>

        {/* 参数设置面板 */}
        {showSettings && vectorDatabase && (
          <div className="mt-3 p-2 bg-white/50 rounded-lg border border-[#6b7280]/30 space-y-2 transition-colors duration-300">
            <div className="text-xs font-semibold text-black transition-colors duration-300">⚙️ 参数设置</div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs text-gray-700 block mb-1 transition-colors duration-300">分段长度</label>
                <Input
                  type="number"
                  value={editParams.maxChunkSize}
                  onChange={(e) => setEditParams({ ...editParams, maxChunkSize: parseInt(e.target.value) || 500 })}
                  className="h-7 text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-gray-700 block mb-1 transition-colors duration-300">重叠长度</label>
                <Input
                  type="number"
                  value={editParams.maxOverlap}
                  onChange={(e) => setEditParams({ ...editParams, maxOverlap: parseInt(e.target.value) || 50 })}
                  className="h-7 text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-gray-700 block mb-1 transition-colors duration-300">Top-K</label>
                <Input
                  type="number"
                  value={editParams.topK}
                  onChange={(e) => setEditParams({ ...editParams, topK: parseInt(e.target.value) || 3 })}
                  className="h-7 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-1">
              <Button
                onClick={() => setShowSettings(false)}
                variant="outline"
                size="sm"
                className="text-xs h-6"
                disabled={isRebuilding}
              >
                取消
              </Button>
              <Button
                onClick={handleUpdateParams}
                size="sm"
                className="text-xs h-6 bg-gradient-to-r from-[#4b5563] via-[#6b7280] to-[#9ca3af] text-black border-0"
                disabled={isRebuilding}
              >
                {isRebuilding ? '重建中...' : '保存并重建'}
              </Button>
            </div>
          </div>
        )}

        {/* 当前知识库信息 */}
        {vectorDatabase && !showSettings && (
          <div className="mt-2 text-xs text-gray-900 bg-gradient-to-r from-[#e5e7eb]/50 to-[#f3f4f6]/50 rounded-lg p-2 border border-[#6b7280]/30 transition-colors duration-300">
            <div className="font-semibold text-black mb-1 transition-colors duration-300">📖 当前知识库</div>
            <div className="space-y-0.5">
              <p>名称: {vectorDatabase.name}</p>
              <p>分段长度: {vectorDatabase.maxChunkSize} tokens</p>
              <p>重叠长度: {vectorDatabase.maxOverlap} tokens</p>
              <p>Top-K: {vectorDatabase.topK}</p>
              {vectorDatabase.totalChunks && (
                <p>总片段数: {vectorDatabase.totalChunks}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 召回测试区域 */}
      <div className="p-3 border-b border-[#6b7280]/30">
        <h4 className="text-sm mb-2 text-[#374151] font-medium">🔍 召回测试</h4>
        <div className="flex space-x-2">
          <Input
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="输入查询语句进行召回测试..."
            className="flex-1 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 border-[#6b7280]/40 text-gray-800 placeholder-gray-500 backdrop-blur-sm focus:from-[#e5e7eb]/80 focus:to-[#f3f4f6]/80 focus:border-[#4b5563]/50 transition-colors duration-300 shadow-sm"
          />
          <Button
            onClick={handleTestSubmit}
            disabled={!testQuery.trim()}
            className="bg-gradient-to-r from-[#4b5563] via-[#6b7280] to-[#9ca3af] hover:from-[#4b5563]/90 hover:via-[#6b7280]/90 hover:to-[#9ca3af]/90 text-white border-0 shadow-lg backdrop-blur-sm transition-colors duration-300 disabled:opacity-50 cursor-pointer"
            size="sm"
          >
            <Search className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {/* 本次召回文档片段 */}
      <div className="flex-1 p-3 flex flex-col overflow-hidden">
        <h5 className="mb-2 text-sm text-[#374151] font-medium">📄 本次召回文档片段</h5>
        <ScrollArea className="flex-1 overflow-y-auto">
          {retrievedFragments.length === 0 ? (
            <div className="text-center text-gray-500 mt-6">
              <FileText className="w-8 h-8 mx-auto mb-2 text-[#6b7280]" />
              <p className="text-sm text-gray-600">暂无召回结果</p>
              <p className="text-xs mt-1 text-gray-500">请输入查询语句进行测试</p>
            </div>
          ) : (
            <div className="space-y-2">
              {retrievedFragments.map((fragment) => (
                <button
                  key={fragment.id}
                  onClick={() => onDocumentFragmentClick(fragment)}
                  className="w-full text-left p-2 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 rounded-lg border border-[#6b7280]/30 transition-colors duration-300 backdrop-blur-sm shadow-sm cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-[#6b7280] text-sm font-medium">文档片段{fragment.index}</span>
                    <span className="text-green-600 text-xs font-medium">相关性 {fragment.relevance.toFixed(2)}</span>
                  </div>
                  <p className="text-gray-700 text-xs leading-relaxed">
                    {truncateText(fragment.content, 100)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  );
}