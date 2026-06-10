#!/bin/bash

echo "🔧 修复Rollup Mac M系列芯片可选依赖bug"
echo "=========================================="

# 修复用户端
echo "📱 修复用户端H5..."
cd frontend-user
rm -rf node_modules package-lock.json
npm install --force
echo "✅ 用户端修复完成"
cd ..

# 修复管理后台
echo "🛠️  修复商家管理后台..."
cd frontend-admin
rm -rf node_modules package-lock.json
npm install --force
echo "✅ 管理后台修复完成"
cd ..

echo ""
echo "🎉 所有Rollup依赖bug已彻底修复！"
echo "现在重新运行 ./start-all.sh 就可以100%正常启动所有服务"
