# 本地运行与展示指南（自测版）

本文档用于你在**本机**完成「直播竞拍全栈系统」的启动与演示。提供两种模式：
- **标准模式（推荐/真实链路）**：MySQL + Redis + Prisma 迁移，覆盖完整工程链路
- **演示模式（免依赖）**：无需 MySQL/Redis，也能完成“后台启动竞拍 → 用户端实时出价/排行榜/倒计时/延时”演示

---

## 0. 前置要求

- Node.js ≥ 20（推荐 20/22）
- npm ≥ 9

### 标准模式额外要求
- MySQL ≥ 8.0
- Redis ≥ 7.0

---

## 1. 获取代码并进入项目根目录

> 如果你已经有本地代码，直接进入项目根目录即可。

```bash
cd live-auction-system
```

项目目录结构（关键）：
```text
live-auction-system/
  backend/         # 后端（REST + WebSocket）
  frontend-user/   # 用户端H5
  frontend-admin/  # 商家管理后台
  docs/            # 文档
  scripts/         # 脚本
```

---

## 2. 启动方式 A：标准模式（真实链路，推荐用于评审）

### 2.1 启动 MySQL 与 Redis

用你电脑的方式启动即可（Docker / Homebrew / systemd 均可）。

#### Docker 示例
```bash
docker run -d --name auction-mysql -p 3306:3306 \
  -e MYSQL_ROOT_PASSWORD=password \
  -e MYSQL_DATABASE=auction_db \
  mysql:8

docker run -d --name auction-redis -p 6379:6379 redis:7
```

### 2.2 配置后端环境变量

```bash
cd backend
cp .env.example .env
```

编辑 `backend/.env`（示例）：
```ini
PORT=3000
DATABASE_URL="mysql://root:password@localhost:3306/auction_db"
REDIS_URL="redis://localhost:6379"
JWT_SECRET="dev_secret"
```

### 2.3 安装后端依赖 + 初始化数据库

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name init
```

### 2.4 启动后端（3000）

```bash
npm run dev
```

看到类似日志即可：
```text
Server is running on port 3000
WebSocket server initialized
```

### 2.5 初始化演示数据（必须）

标准模式下，需要先创建一条商品与竞拍活动，才能用后台/用户端联动演示。

#### 方式1：直接执行SQL（推荐最快）
```sql
INSERT INTO products (name, description, status) VALUES ('稀世珠宝', '价值连城的稀有珠宝', 'PUBLISHED');
INSERT INTO auctions (product_id, start_price, min_increment, max_price, duration, extend_duration, status)
VALUES (1, 0.00, 1.00, 100.00, 300, 10, 'PENDING');
```

#### 方式2：使用管理后台创建（如果你已实现并联调完成）
打开管理后台后，在「商品管理」「竞拍活动管理」中创建。

### 2.6 启动用户端与管理后台

**用户端H5（5173）**：
```bash
cd frontend-user
npm install
npm run dev
```

**商家管理后台（5174）**：
```bash
cd frontend-admin
npm install
npm run dev
```

---

## 3. 启动方式 B：演示模式（免 MySQL/Redis，一键演示）

适用于你临时没有装数据库/缓存，只想快速演示“实时竞拍体验”。

### 3.1 启动演示后端（3000）

```bash
cd backend
npm install
npx ts-node-dev --transpile-only src/demo-server.ts
```

> 演示后端会在内存中维护：当前价格、倒计时、排行榜；并支持：
> - `POST /api/auctions/1/start` 启动竞拍
> - `POST /api/auctions/1/cancel` 取消竞拍
> - WebSocket 实时推送：倒计时、出价、排行榜、自动延时、结束/取消事件

### 3.2 启动两个前端

用户端（5173）：
```bash
cd frontend-user
npm install
npm run dev
```

管理后台（5174）：
```bash
cd frontend-admin
npm install
npm run dev
```

---

## 4. 展示流程（评审演示脚本）

### 4.1 打开页面

- 管理后台：`http://localhost:5174`
- 用户端H5：`http://localhost:5173`

### 4.2 演示步骤（推荐按这个顺序讲）

1. **在管理后台**进入「竞拍活动管理」找到竞拍 ID=1  
2. 点击「启动竞拍」  
3. **打开用户端H5**  
4. 连续点击「立即出价 +¥1」  
5. 同时开多个浏览器窗口（或无痕窗口）模拟多人出价，观察：
   - 当前价格实时跳动
   - 排行榜实时刷新
   - 倒计时最后30秒紧张提示
   - 结束前出价触发自动延时
   - 领先/被超越的情绪弹窗反馈

---

## 5. 常见问题排查

### 5.1 端口被占用
修改端口或关闭占用进程：
- 后端：`backend/.env` 的 `PORT`
- 前端：`frontend-user/vite.config.ts`、`frontend-admin/vite.config.ts`

### 5.2 用户端连不上后端
确认后端是否在 3000 运行；用户端默认连接：
```ts
const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000';
```
如需改动，给用户端新增 `.env`：
```bash
cd frontend-user
echo "VITE_SERVER_URL=http://localhost:3000" > .env
```

### 5.3 标准模式 Prisma 迁移失败
通常是 `DATABASE_URL` 不对或 MySQL 没启动。先确认：
```bash
mysql -h 127.0.0.1 -P 3306 -u root -p
```

