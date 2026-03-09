import React from 'react';

export function Header() {
  return (
    <header className="h-12 backdrop-blur-2xl bg-white/90 border-b border-[#4b5563]/20 px-4 flex items-center justify-center shadow-lg shadow-gray-200/20">
      <h1 className="text-lg text-[#374151] font-medium">
        RAG 本地知识库问答引擎
      </h1>
    </header>
  );
}