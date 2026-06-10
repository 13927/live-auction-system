#!/bin/bash

echo "🚀 抖音电商直播竞拍全栈系统 - 一键启动脚本"
echo "=========================================="

# 获取脚本所在的项目根目录
PROJECT_ROOT=$(cd "$(dirname "$0")" && pwd)
cd "$PROJECT_ROOT"

# 检查端口占用
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null ; then
    echo "⚠️  端口3000已被占用，正在杀掉旧进程..."
    kill -9 $(lsof -t -i:3000) 2>/dev/null
fi

if lsof -Pi :5173 -sTCP:LISTEN -t >/dev/null ; then
    echo "⚠️  端口5173已被占用，正在杀掉旧进程..."
    kill -9 $(lsof -t -i:5173) 2>/dev/null
fi

if lsof -Pi :5174 -sTCP:LISTEN -t >/dev/null ; then
    echo "⚠️  端口5174已被占用，正在杀掉旧进程..."
    kill -9 $(lsof -t -i:5174) 2>/dev/null
fi

echo "✅ 端口清理完成"

# 启动后端演示服务
echo "📦 启动后端演示服务 (端口3000)..."
cd "$PROJECT_ROOT/backend" && npx ts-node --transpile-only src/demo-server.ts &
BACKEND_PID=$!
sleep 2

# 启动用户端H5
echo "📱 启动用户端H5 (端口5173)..."
cd "$PROJECT_ROOT/frontend-user" && npm run dev &
USER_PID=$!
sleep 2

# 启动商家管理后台
echo "🛠️  启动商家管理后台 (端口5174)..."
cd "$PROJECT_ROOT/frontend-admin" && npm run dev &
ADMIN_PID=$!
sleep 2

echo ""
echo "🎉 所有服务启动成功！"
echo "=========================================="
echo "📍 后端服务: http://localhost:3000"
echo "📱 用户端H5:  http://localhost:5173"
echo "🛠️  管理后台:  http://localhost:5174"
echo "=========================================="

# 自动打开浏览器
echo "🌐 自动打开浏览器页面..."
sleep 1
if [[ "$OSTYPE" == "darwin"* ]]; then
    open http://localhost:5173
    open http://localhost:5174
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    xdg-open http://localhost:5173 2>/dev/null || true
    xdg-open http://localhost:5174 2>/dev/null || true
fi

echo ""
echo "✅ 全部完成！按Ctrl+C停止所有服务"

# 等待进程退出
wait $BACKEND_PID $USER_PID $ADMIN_PID
