"""
Agentic RAG 后端服务启动脚本
使用方式: python start.py
"""
import subprocess
import sys
import os

def main():
    # 切换到脚本所在目录
    os.chdir(os.path.dirname(os.path.abspath(__file__)))

    print("=" * 50)
    print("🚀 正在启动 Agentic RAG 后端服务")
    print("=" * 50)
    print("📍 服务地址: http://localhost:8002")
    print("📖 API 文档: http://localhost:8002/docs")
    print("🔍 健康检查: http://localhost:8002/health")
    print("=" * 50)
    print("💡 提示: 按 Ctrl+C 停止服务\n")

    try:
        # 启动 uvicorn 服务器
        subprocess.run([
            sys.executable, "-m", "uvicorn",
            "app.main:app",
            "--host", "0.0.0.0",
            "--port", "8002",
            "--reload"
        ])
    except KeyboardInterrupt:
        print("\n\n👋 服务已停止")

if __name__ == "__main__":
    main()
