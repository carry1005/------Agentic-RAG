import React, { useState, useEffect } from 'react';
import { Settings } from 'lucide-react';

interface LLMModel {
  provider: string;
  models: {
    [key: string]: string;
  };
}

interface EmbeddingModel {
  name: string;
  models: {
    [key: string]: string;
  };
}

interface ModelsResponse {
  llm_models: {
    [key: string]: LLMModel;
  };
  embedding_models: {
    [key: string]: EmbeddingModel;
  };
}

interface ModelSelectorProps {
  onModelChange: (provider: string, model: string) => void;
  onEmbeddingChange?: (embedding: string) => void;
  currentProvider?: string;
  currentModel?: string;
  currentEmbedding?: string;
}

export function ModelSelector({
  onModelChange,
  onEmbeddingChange,
  currentProvider = 'qwen',
  currentModel = 'qwen-plus',
  currentEmbedding = 'text-embedding-v2'
}: ModelSelectorProps) {
  const [models, setModels] = useState<ModelsResponse | null>(null);
  const [selectedProvider, setSelectedProvider] = useState(currentProvider);
  const [selectedModel, setSelectedModel] = useState(currentModel);
  const [selectedEmbedding, setSelectedEmbedding] = useState(currentEmbedding);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchModels();
  }, []);

  const fetchModels = async () => {
    try {
      const response = await fetch('http://localhost:8002/api/models');
      const data = await response.json();
      setModels(data);
    } catch (error) {
      console.error('Failed to fetch models:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleProviderChange = (provider: string) => {
    setSelectedProvider(provider);
    // 获取该提供商的第一个模型作为默认值
    if (models) {
      const firstModel = Object.keys(models.llm_models[provider].models)[0];
      setSelectedModel(firstModel);
      onModelChange(provider, firstModel);
    }
  };

  const handleModelChange = (model: string) => {
    setSelectedModel(model);
    onModelChange(selectedProvider, model);
  };

  const handleEmbeddingChange = (embedding: string) => {
    setSelectedEmbedding(embedding);
    if (onEmbeddingChange) {
      onEmbeddingChange(embedding);
    }
  };

  if (isLoading) {
    return (
      <div className="p-3 border-b border-[#4b5563]/30 transition-colors duration-300">
        <div className="flex items-center space-x-1">
          <Settings className="w-3 h-3 text-[#6b7280] transition-colors duration-300" />
          <h4 className="text-sm text-[#374151] font-medium transition-colors duration-300">模型设置</h4>
        </div>
        <p className="text-xs text-gray-500 mt-1 transition-colors duration-300">加载中...</p>
      </div>
    );
  }

  if (!models) {
    return (
      <div className="p-3 border-b border-[#4b5563]/30 transition-colors duration-300">
        <div className="flex items-center space-x-1">
          <Settings className="w-3 h-3 text-[#6b7280] transition-colors duration-300" />
          <h4 className="text-sm text-[#374151] font-medium transition-colors duration-300">模型设置</h4>
        </div>
        <p className="text-xs text-gray-500 mt-1 transition-colors duration-300">加载失败</p>
      </div>
    );
  }

  const providerOptions = Object.entries(models.llm_models).map(([key, value]) => ({
    value: key,
    label: value.provider.charAt(0).toUpperCase() + value.provider.slice(1)
  }));

  const modelOptions = models.llm_models[selectedProvider]?.models || {};
  const modelSelectOptions = Object.entries(modelOptions).map(([key, value]) => ({
    value: key,
    label: value
  }));

  // Embedding模型选项
  const embeddingModels = models.embedding_models.dashscope?.models || {};
  const embeddingOptions = Object.entries(embeddingModels).map(([key, value]) => ({
    value: key,
    label: value
  }));

  return (
    <div className="h-full flex flex-col">
      {/* 模型选择区域 - 固定在顶部 */}
      <div className="p-4 border-b border-[#4b5563]/30 bg-gradient-to-br from-white/90 to-[#f3f4f6]/30 transition-colors duration-300">
        <div className="flex items-center space-x-2 mb-4">
          <Settings className="w-5 h-5 text-[#6b7280] transition-colors duration-300" />
          <h3 className="text-lg text-[#374151] font-bold transition-colors duration-300">模型配置</h3>
        </div>

        <div className="space-y-4">
          {/* LLM 提供商选择 */}
          <div>
            <label className="text-sm text-gray-700 font-semibold mb-2 block transition-colors duration-300">🤖 LLM 提供商</label>
            <select
              value={selectedProvider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border-2 border-[#6b7280]/40 bg-gradient-to-r from-[#e5e7eb]/80 to-[#f3f4f6]/80 text-gray-800 font-medium cursor-pointer hover:border-[#4b5563]/60 hover:from-[#e5e7eb] hover:to-[#f3f4f6] transition-all duration-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#6b7280]/50 focus:border-[#374151]"
            >
              {providerOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* 具体模型选择 */}
          <div>
            <label className="text-sm text-gray-700 font-semibold mb-2 block">📦 LLM 模型</label>
            <select
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border-2 border-[#6b7280]/40 bg-gradient-to-r from-[#e5e7eb]/80 to-[#f3f4f6]/80 text-gray-800 font-medium cursor-pointer hover:border-[#4b5563]/60 hover:from-[#e5e7eb] hover:to-[#f3f4f6] transition-all duration-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#6b7280]/50 focus:border-[#374151]"
            >
              {modelSelectOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {/* Embedding 模型选择 */}
          <div>
            <label className="text-sm text-gray-700 font-semibold mb-2 block">🔗 Embedding 模型</label>
            <select
              value={selectedEmbedding}
              onChange={(e) => handleEmbeddingChange(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border-2 border-[#6b7280]/40 bg-gradient-to-r from-[#e5e7eb]/80 to-[#f3f4f6]/80 text-gray-800 font-medium cursor-pointer hover:border-[#4b5563]/60 hover:from-[#e5e7eb] hover:to-[#f3f4f6] transition-all duration-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#6b7280]/50 focus:border-[#374151]"
            >
              {embeddingOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
