# 🛍️ 抖音电商AI全栈 - 直播竞拍全栈系统

**实时竞拍大师** —— 抖音电商直播竞拍全栈系统设计与实现

## 项目简介

本项目是一套完整的直播竞拍全栈系统，实现了「商品上架 → 规则配置 → 实时出价 → 动态排名 → 竞拍成交」的完整闭环，支持高并发场景下的毫秒级实时同步。

## 技术栈

### 后端
- Node.js + TypeScript
- Express / NestJS
- MySQL + Prisma ORM
- Redis (缓存、分布式锁、实时数据存储)
- Socket.io (WebSocket 实时通信)

### 前端
- React 18 + TypeScript
- Vite
- Zustand (状态管理)
- Ant Design / Tailwind CSS

## 项目结构

```
live-auction-system/
├── backend/          # 后端服务
├── frontend-user/    # 用户端 H5 应用
├── frontend-admin/   # 商家管理后台
├── docs/             # 项目文档
├── scripts/          # 工具脚本
└── deploy/           # 部署配置
```

## 核心特性

- ✅ 0元起拍、固定加价幅度、封顶价自动成交
- ✅ 结束前出价自动延时机制
- ✅ 主播可随时取消异常竞拍
- ✅ WebSocket 毫秒级实时同步
- ✅ 分布式锁保证出价幂等性
- ✅ 房间级隔离，支持1000+用户同时在线
- ✅ 断连自动重连，异常兜底机制

## 快速开始

详见 [部署文档](./docs/deployment.md)
