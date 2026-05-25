# 部署文档

## 环境要求

- Node.js >= 20.x
- MySQL >= 8.0
- Redis >= 7.0
- npm / yarn / pnpm

## 快速启动步骤

### 1. 启动依赖服务

```bash
# 启动 MySQL
sudo systemctl start mysql

# 启动 Redis
redis-server
```

### 2. 后端服务部署

```bash
cd backend

# 安装依赖
npm install

# 复制环境变量配置
cp .env.example .env
# 编辑 .env 文件，填入正确的数据库和Redis连接信息

# 初始化数据库
npx prisma generate
npx prisma migrate dev --name init

# 启动开发服务
npm run dev

# 生产环境构建
npm run build
npm start
```

后端服务默认运行在 http://localhost:3000

### 3. 用户端H5部署

```bash
cd frontend-user

# 安装依赖
npm install

# 启动开发服务
npm run dev

# 生产环境构建
npm run build
```

用户端默认运行在 http://localhost:5173

### 4. 商家管理端部署

```bash
cd frontend-admin

# 安装依赖
npm install

# 启动开发服务
npm run dev
```

## 验证部署

访问健康检查接口：
```bash
curl http://localhost:3000/health
```

预期返回：
```json
{"status":"ok","message":"Live Auction System is running"}
```

## 初始化测试数据

执行以下SQL初始化一条测试竞拍活动：

```sql
INSERT INTO products (name, description, status) VALUES ('稀世珠宝', '价值连城的稀有珠宝', 'PUBLISHED');

INSERT INTO auctions (product_id, start_price, min_increment, max_price, duration, extend_duration, status) 
VALUES (1, 0.00, 1.00, 100.00, 300, 10, 'PENDING');
```

然后调用接口启动竞拍：
```bash
curl -X POST http://localhost:3000/api/auctions/1/start
```
