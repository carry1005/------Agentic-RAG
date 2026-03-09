import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Progress } from './ui/progress';
import { Upload, FileText, Plus, Minus, CheckCircle, XCircle } from 'lucide-react';
import type { VectorDatabase } from '../App';
import { uploadFiles, createKnowledgeBase } from '../services/api';
import { toast } from 'sonner';

interface FileUploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploadComplete: (dbConfig: VectorDatabase) => void;
}

export function FileUploadModal({ open, onOpenChange, onUploadComplete }: FileUploadModalProps) {
  const [step, setStep] = useState<'upload' | 'config' | 'processing' | 'result'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedFilenames, setUploadedFilenames] = useState<string[]>([]);
  const [dbName, setDbName] = useState('');
  const [maxChunkSize, setMaxChunkSize] = useState(2048);
  const [maxOverlap, setMaxOverlap] = useState(100);
  const [topK, setTopK] = useState(3);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [isSuccess, setIsSuccess] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [totalChunks, setTotalChunks] = useState(0);
  const [startTime, setStartTime] = useState<number>(0);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [estimatedTime, setEstimatedTime] = useState<number>(0);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setDbName(file.name.split('.')[0] + '_知识库');
    }
  };

  const handleNextStep = async () => {
    if (step === 'upload' && selectedFile) {
      // 第一步：上传文件到服务器
      try {
        setStep('processing');
        setProcessingProgress(0);
        
        const uploadResult = await uploadFiles([selectedFile]);
        setUploadedFilenames(uploadResult.filenames);
        setProcessingProgress(50);
        
        toast.success(uploadResult.message);
        setTimeout(() => {
          setStep('config');
          setProcessingProgress(0);
        }, 500);
      } catch (error) {
        console.error('Upload failed:', error);
        setIsSuccess(false);
        setErrorMessage(error instanceof Error ? error.message : '文件上传失败');
        setStep('result');
        toast.error('文件上传失败');
      }
    } else if (step === 'config') {
      // 第二步：创建知识库
      await handleCreateKnowledgeBase();
    }
  };

  const handleCreateKnowledgeBase = async () => {
    try {
      setStep('processing');
      setProcessingProgress(0);
      setStartTime(Date.now());
      setElapsedTime(0);

      // 计算预估时间
      if (selectedFile) {
        const estimatedSeconds = calculateEstimatedTime(selectedFile.size / 1024, maxChunkSize);
        setEstimatedTime(estimatedSeconds);
      }

      // 模拟进度条动画
      const progressInterval = setInterval(() => {
        setProcessingProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 10;
        });
      }, 200);

      const result = await createKnowledgeBase({
        kb_name: dbName,
        chunk_size: maxChunkSize,
        chunk_overlap: maxOverlap,
        top_k: topK,
        file_filenames: uploadedFilenames,
      });

      clearInterval(progressInterval);
      setProcessingProgress(100);
      setIsSuccess(true);
      setTotalChunks(result.total_chunks);

      toast.success(result.message);

      setTimeout(() => {
        setStep('result');
      }, 500);
    } catch (error) {
      console.error('Create KB failed:', error);
      setIsSuccess(false);
      setErrorMessage(error instanceof Error ? error.message : '知识库创建失败');
      setStep('result');
      toast.error('知识库创建失败');
    }
  };

  const handleSave = () => {
    if (isSuccess) {
      const dbConfig: VectorDatabase = {
        name: dbName,
        maxChunkSize,
        maxOverlap,
        topK,
        isCreated: true,
        totalChunks: totalChunks
      };
      onUploadComplete(dbConfig);
    }
    handleClose();
  };

  const handleClose = () => {
    setStep('upload');
    setSelectedFile(null);
    setUploadedFilenames([]);
    setDbName('');
    setMaxChunkSize(2048);
    setMaxOverlap(100);
    setTopK(3);
    setProcessingProgress(0);
    setIsSuccess(true);
    setErrorMessage('');
    setTotalChunks(0);
    setStartTime(0);
    setElapsedTime(0);
    setEstimatedTime(0);
    onOpenChange(false);
  };

  const adjustValue = (value: number, delta: number, min: number, max?: number) => {
    const newValue = value + delta;
    if (newValue < min) return min;
    if (max && newValue > max) return max;
    return newValue;
  };

  // 计算预估处理时间（秒）
  const calculateEstimatedTime = (fileSizeKB: number, chunkSize: number): number => {
    // 简化估算公式：直接基于文件大小和实际观察
    // 小文档处理通常很快，主要时间在网络请求

    // 1. 估算 chunk 数量（简化计算）
    const estimatedChars = fileSizeKB * 600;
    const estimatedChunks = Math.max(1, Math.ceil(estimatedChars / chunkSize));

    // 2. 根据文档大小分段计算
    let totalTime: number;
    if (fileSizeKB < 20) {
      // 极小文档：< 20KB，约 2-4 秒
      totalTime = 3;
    } else if (fileSizeKB < 50) {
      // 小文档：20-50KB，约 5-8 秒
      totalTime = 6;
    } else if (fileSizeKB < 100) {
      // 中小文档：50-100KB，约 8-15 秒
      totalTime = 10 + Math.floor((fileSizeKB - 50) / 10);
    } else if (fileSizeKB < 300) {
      // 中文档：100-300KB，约 15-40 秒
      totalTime = 15 + Math.floor((fileSizeKB - 100) / 8);
    } else if (fileSizeKB < 800) {
      // 大文档：300-800KB，约 40-90 秒
      totalTime = 40 + Math.floor((fileSizeKB - 300) / 10);
    } else {
      // 超大文档：> 800KB，按线性增长
      totalTime = 90 + Math.floor((fileSizeKB - 800) / 5);
    }

    // 最小 3 秒，最大不超过 10 分钟
    totalTime = Math.max(3, Math.min(totalTime, 600));

    console.log(`📊 时间估算: 文件 ${fileSizeKB.toFixed(0)}KB, 预估 ${estimatedChunks} chunks, 约 ${totalTime}秒`);

    return totalTime;
  };

  // 格式化时间显示
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    if (mins > 0) {
      return `${mins}分${secs}秒`;
    }
    return `${secs}秒`;
  };

  // 更新已运行时间
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (step === 'processing' && startTime > 0) {
      interval = setInterval(() => {
        setElapsedTime(Math.floor((Date.now() - startTime) / 1000));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [step, startTime]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg backdrop-blur-2xl bg-white border border-[#6b7280]/40 shadow-2xl transition-colors duration-300">
        <DialogHeader>
          <DialogTitle className="text-gray-900 font-semibold transition-colors duration-300">
            {step === 'upload' && '上传文档'}
            {step === 'config' && '配置向量数据库'}
            {step === 'processing' && '创建向量数据库'}
            {step === 'result' && (isSuccess ? '创建成功' : '创建失败')}
          </DialogTitle>
          <DialogDescription className="text-gray-700 transition-colors duration-300">
            {step === 'upload' && '选择要上传的 Markdown 文档文件'}
            {step === 'config' && '设置数据库参数以优化文档检索效果'}
            {step === 'processing' && '正在处理文档并创建向量数据库...'}
            {step === 'result' && (isSuccess
              ? '向量数据库已成功创建，现在可以开始问答了'
              : '数据库创建失败，请检查文件并重试')}
          </DialogDescription>
        </DialogHeader>

        <div className="p-6 space-y-6">
          {step === 'upload' && (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-[#6b7280]/50 rounded-xl p-8 text-center backdrop-blur-sm bg-gradient-to-br from-[#e5e7eb]/40 to-[#f3f4f6]/40 transition-colors duration-300">
                <Upload className="w-12 h-12 mx-auto mb-4 text-[#6b7280] transition-colors duration-300" />
                <p className="text-black font-medium mb-2 transition-colors duration-300">选择文档文件</p>
                <p className="text-gray-900 text-sm mb-4 transition-colors duration-300">仅支持 .md 格式</p>
                <input
                  type="file"
                  accept=".md"
                  onChange={handleFileSelect}
                  className="hidden"
                  id="file-upload"
                />
                <label
                  htmlFor="file-upload"
                  className="inline-flex items-center px-4 py-2 bg-gradient-to-r from-[#4b5563] via-[#6b7280] to-[#9ca3af] hover:from-[#4b5563]/90 hover:via-[#6b7280]/90 hover:to-[#9ca3af]/90 text-black rounded-lg cursor-pointer shadow-lg backdrop-blur-sm transition-colors duration-300"
                >
                  <FileText className="w-4 h-4 mr-2" />
                  选择文件
                </label>
              </div>

              {selectedFile && (
                <div className="p-4 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 rounded-xl backdrop-blur-sm border border-[#6b7280]/40 transition-colors duration-300">
                  <p className="text-black font-medium transition-colors duration-300">已选择文件:</p>
                  <p className="text-black font-semibold transition-colors duration-300">{selectedFile.name}</p>
                  <p className="text-gray-900 text-sm transition-colors duration-300">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              )}
              
              <div className="flex justify-end space-x-3">
                <Button onClick={handleClose} variant="outline" className="border-[#6b7280]/40 text-gray-900 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 backdrop-blur-sm transition-colors duration-300 cursor-pointer">
                  取消
                </Button>
                <Button
                  onClick={handleNextStep}
                  disabled={!selectedFile}
                  className="bg-gradient-to-r from-[#4b5563] via-[#6b7280] to-[#9ca3af] hover:from-[#4b5563]/90 hover:via-[#6b7280]/90 hover:to-[#9ca3af]/90 text-black border-0 shadow-lg transition-colors duration-300 disabled:opacity-50 cursor-pointer"
                >
                  下一步
                </Button>
              </div>
            </div>
          )}

          {step === 'config' && (
            <div className="space-y-6">
              <div>
                <Label className="text-black font-medium mb-2 block transition-colors duration-300">向量数据库名称</Label>
                <Input
                  value={dbName}
                  onChange={(e) => setDbName(e.target.value)}
                  className="bg-white border-[#6b7280]/40 text-black font-medium backdrop-blur-sm focus:ring-2 focus:ring-[#6b7280]/50 focus:border-[#374151] transition-all duration-300"
                  placeholder="输入数据库名称"
                />
              </div>

              <div>
                <Label className="text-black font-medium mb-2 block transition-colors duration-300">分段最大长度 (tokens)</Label>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setMaxChunkSize(adjustValue(maxChunkSize, -256, 256))}
                    className="border-[#6b7280]/40 text-gray-900 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 backdrop-blur-sm transition-colors duration-300 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </Button>
                  <Input
                    type="number"
                    value={maxChunkSize}
                    onChange={(e) => setMaxChunkSize(Math.max(256, parseInt(e.target.value) || 2048))}
                    className="flex-1 bg-white border-[#6b7280]/40 text-black font-medium text-center backdrop-blur-sm focus:ring-2 focus:ring-[#6b7280]/50 focus:border-[#374151] transition-all duration-300"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setMaxChunkSize(adjustValue(maxChunkSize, 256, 256))}
                    className="border-[#6b7280]/40 text-gray-900 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 backdrop-blur-sm transition-colors duration-300 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              <div>
                <Label className="text-black font-medium mb-2 block transition-colors duration-300">重叠最大长度 (tokens)</Label>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setMaxOverlap(adjustValue(maxOverlap, -50, 0))}
                    className="border-[#6b7280]/40 text-gray-900 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 backdrop-blur-sm transition-colors duration-300 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </Button>
                  <Input
                    type="number"
                    value={maxOverlap}
                    onChange={(e) => setMaxOverlap(Math.max(0, parseInt(e.target.value) || 100))}
                    className="flex-1 bg-white border-[#6b7280]/40 text-black font-medium text-center backdrop-blur-sm focus:ring-2 focus:ring-[#6b7280]/50 focus:border-[#374151] transition-all duration-300"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setMaxOverlap(adjustValue(maxOverlap, 50, 0))}
                    className="border-[#6b7280]/40 text-gray-900 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 backdrop-blur-sm transition-colors duration-300 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              <div>
                <Label className="text-black font-medium mb-2 block transition-colors duration-300">Top-K</Label>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTopK(adjustValue(topK, -1, 1))}
                    className="border-[#6b7280]/40 text-gray-900 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 backdrop-blur-sm transition-colors duration-300 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </Button>
                  <Input
                    type="number"
                    value={topK}
                    onChange={(e) => setTopK(Math.max(1, parseInt(e.target.value) || 3))}
                    className="flex-1 bg-white border-[#6b7280]/40 text-black font-medium text-center backdrop-blur-sm focus:ring-2 focus:ring-[#6b7280]/50 focus:border-[#374151] transition-all duration-300"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTopK(adjustValue(topK, 1, 1))}
                    className="border-[#6b7280]/40 text-gray-900 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 backdrop-blur-sm transition-colors duration-300 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              <div className="flex justify-end space-x-3">
                <Button onClick={handleClose} variant="outline" className="border-[#6b7280]/40 text-gray-900 bg-gradient-to-r from-[#e5e7eb]/60 to-[#f3f4f6]/60 hover:from-[#e5e7eb]/80 hover:to-[#f3f4f6]/80 backdrop-blur-sm transition-colors duration-300 cursor-pointer">
                  取消
                </Button>
                <Button
                  onClick={handleNextStep}
                  className="bg-gradient-to-r from-[#4b5563] via-[#6b7280] to-[#9ca3af] hover:from-[#4b5563]/90 hover:via-[#6b7280]/90 hover:to-[#9ca3af]/90 text-black border-0 shadow-lg transition-colors duration-300 cursor-pointer"
                >
                  保存
                </Button>
              </div>
            </div>
          )}

          {step === 'processing' && (
            <div className="text-center space-y-6">
              <div className="w-16 h-16 mx-auto bg-gradient-to-r from-[#4b5563] via-[#6b7280] to-[#9ca3af] rounded-full flex items-center justify-center animate-pulse shadow-lg">
                <Upload className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-lg text-gray-900 font-semibold mb-2 transition-colors duration-300">正在创建向量数据库</h3>
                <p className="text-gray-700 text-sm transition-colors duration-300">请稍候，系统正在处理您的文档...</p>
              </div>
              <div className="space-y-2">
                <Progress value={processingProgress} className="w-full" />
                <p className="text-gray-700 text-sm font-medium transition-colors duration-300">{Math.round(processingProgress)}%</p>
              </div>
              {/* 时间信息显示 */}
              <div className="bg-gradient-to-r from-[#e5e7eb]/40 to-[#f3f4f6]/40 rounded-lg p-4 border border-[#6b7280]/30 backdrop-blur-sm transition-colors duration-300">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-gray-700 mb-1 transition-colors duration-300">⏱️ 已运行时间</p>
                    <p className="text-gray-900 font-bold text-base transition-colors duration-300">{formatTime(elapsedTime)}</p>
                  </div>
                  <div>
                    <p className="text-gray-700 mb-1 transition-colors duration-300">⏳ 预估剩余时间</p>
                    <p className="text-gray-900 font-bold text-base transition-colors duration-300">
                      {elapsedTime >= estimatedTime
                        ? '即将完成...'
                        : formatTime(Math.max(0, estimatedTime - elapsedTime))
                      }
                    </p>
                  </div>
                </div>
                <div className="mt-2 pt-2 border-t border-[#6b7280]/20 transition-colors duration-300">
                  <p className="text-gray-700 text-xs transition-colors duration-300">
                    📊 预计总时长: <span className="font-semibold text-gray-900 transition-colors duration-300">{formatTime(estimatedTime)}</span>
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 'result' && (
            <div className="text-center space-y-6">
              {isSuccess ? (
                <>
                  <CheckCircle className="w-16 h-16 mx-auto text-green-500" />
                  <div>
                    <h3 className="text-lg text-gray-900 font-semibold mb-2 transition-colors duration-300">向量数据库已创建</h3>
                    <p className="text-gray-700 text-sm transition-colors duration-300">您现在可以开始使用知识库进行问答了</p>
                    {totalChunks > 0 && (
                      <p className="text-gray-900 font-medium text-sm mt-2 transition-colors duration-300">已成功创建 {totalChunks} 个文档片段</p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <XCircle className="w-16 h-16 mx-auto text-red-500" />
                  <div>
                    <h3 className="text-lg text-gray-900 font-semibold mb-2 transition-colors duration-300">操作失败</h3>
                    <p className="text-gray-700 text-sm transition-colors duration-300">{errorMessage || '请检查文档格式或重试'}</p>
                  </div>
                </>
              )}

              <Button
                onClick={handleSave}
                className="w-full bg-gradient-to-r from-[#4b5563] via-[#6b7280] to-[#9ca3af] hover:from-[#4b5563]/90 hover:via-[#6b7280]/90 hover:to-[#9ca3af]/90 text-black border-0 shadow-lg transition-colors duration-300 cursor-pointer"
              >
                确认
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}