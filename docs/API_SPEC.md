# API 接口与事件协议文档

## 1. 基础信息
- 服务地址：`http://localhost:3000`
- 数据格式：JSON
- 字符编码：UTF-8

---

## 2. RESTful HTTP 接口清单

### 2.1 健康检查
```http
GET /health
```
**响应示例：**
```json
{
  "status": "ok",
  "message": "Live Auction System is running"
}
```

---

### 2.2 商品管理
#### 获取商品列表
```http
GET /api/products
```
**响应示例：**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "稀世珠宝",
      "description": "价值连城的稀有珠宝",
      "status": "PUBLISHED"
    }
  ]
}
```

#### 创建商品
```http
POST /api/products
Content-Type: application/json

{
  "name": "限量版手表",
  "description": "全球限量10只",
  "status": "PUBLISHED"
}
```
**响应示例：**
```json
{
  "success": true,
  "data": { "id": 2, "name": "限量版手表" }
}
```

---

### 2.3 竞拍活动管理
#### 获取竞拍活动列表
```http
GET /api/auctions
```
**响应示例：**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "productId": 1,
      "startPrice": 0,
      "minIncrement": 1,
      "maxPrice": 100,
      "duration": 300,
      "status": "PENDING",
      "currentPrice": 0,
      "totalBids": 0
    }
  ]
}
```

#### 获取竞拍全局大盘数据
```http
GET /api/auctions/:id/dashboard
```
**响应示例：**
```json
{
  "success": true,
  "data": {
    "onlineCount": 128,
    "totalBids": 256,
    "currentPrice": 128,
    "remainTime": 120000
  }
}
```

#### 获取最近10秒出价热力图数据
```http
GET /api/auctions/:id/heatmap
```
**响应示例：**
```json
{
  "success": true,
  "data": [0, 1, 3, 7, 5, 2, 0, 0, 1, 4]
}
```

#### 获取技术可视化指标
```http
GET /api/auctions/:id/tech-metrics
```
**响应示例：**
```json
{
  "success": true,
  "data": {
    "latency": 23,
    "lockStatus": 0,
    "qps": 12
  }
}
```

#### 创建竞拍活动
```http
POST /api/auctions
Content-Type: application/json

{
  "productId": 1,
  "startPrice": 0,
  "minIncrement": 1,
  "maxPrice": 100,
  "duration": 300
}
```
**响应示例：**
```json
{
  "success": true,
  "data": { "id": 1 }
}
```

#### 启动竞拍
```http
POST /api/auctions/:id/start
```
**响应示例：**
```json
{ "success": true }
```

#### 取消竞拍
```http
POST /api/auctions/:id/cancel
```
**响应示例：**
```json
{ "success": true }
```

---

## 3. WebSocket 事件协议（Socket.io）

### 3.1 客户端发送事件
| 事件名 | 参数 | 说明 |
|--------|------|------|
| `join_auction` | `{ auctionId: string, userId: string }` | 用户加入指定竞拍房间 |
| `place_bid` | `{ auctionId: string, userId: string }` | 用户发起出价 |

---

### 3.2 服务端推送事件
| 事件名 | 数据结构 | 说明 |
|--------|----------|------|
| `countdown_tick` | `{ remainTime: number }` | 100ms精度倒计时推送 |
| `new_bid` | `{ userId: string, newPrice: number, totalBids: number }` | 新出价事件 |
| `bid_barrage` | `{ userId: string, price: number }` | 出价弹幕滚动事件 |
| `ranking_update` | `Array<{ userId: string, price: number }>` | 实时排行榜更新 |
| `state_snapshot` | `{ currentPrice: number, remainTime: number, totalBids: number, onlineCount: number, isAuctionRunning: boolean }` | 全量状态快照事件 |
| `bid_result` | `{ success: boolean, message?: string, newPrice?: number }` | 出价结果返回 |
| `auction_extended` | `{ extendSeconds: number, newRemainTime: number }` | 竞拍自动延时事件 |
| `auction_ended` | `{ auctionId: string, winnerUserId?: string, finalPrice: number }` | 竞拍结束事件 |
| `auction_cancelled` | `{ auctionId: string }` | 竞拍被取消事件 |
| `system_operation_log` | `{ time: number, operator: string, action: string }` | 系统操作日志全局推送事件 |
