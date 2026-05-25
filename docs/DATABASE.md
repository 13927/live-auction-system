# 数据库设计文档

## 1. 数据库概览

本系统使用 MySQL 8.0 作为持久化存储，Redis 7+ 作为高性能缓存和实时数据存储。所有核心业务数据最终持久化到 MySQL，高频读写场景全部在 Redis 中完成。

## 2. MySQL 核心表结构

### 2.1 用户表 (users)
存储系统用户信息，区分普通用户和商家管理员。

| 字段名 | 类型 | 说明 | 约束 |
|--------|------|------|------|
| id | BIGINT | 用户ID | 主键，自增 |
| username | VARCHAR(64) | 用户名 | 唯一，非空 |
| password_hash | VARCHAR(256) | 密码哈希 | 非空 |
| nickname | VARCHAR(64) | 昵称 | |
| avatar | VARCHAR(256) | 头像URL | |
| role | ENUM('USER','ADMIN') | 用户角色 | 默认 'USER' |
| created_at | DATETIME | 创建时间 | 默认 CURRENT_TIMESTAMP |
| updated_at | DATETIME | 更新时间 | 自动更新 |

**索引**：`idx_username` (username)

---

### 2.2 商品表 (products)
存储竞拍商品基础信息。

| 字段名 | 类型 | 说明 | 约束 |
|--------|------|------|------|
| id | BIGINT | 商品ID | 主键，自增 |
| name | VARCHAR(256) | 商品名称 | 非空 |
| description | TEXT | 商品描述 | |
| image_url | VARCHAR(512) | 商品主图 | |
| cover_url | VARCHAR(512) | 直播封面图 | |
| status | ENUM('DRAFT','PUBLISHED','OFFLINE') | 商品状态 | 默认 'DRAFT' |
| created_at | DATETIME | 创建时间 | 默认 CURRENT_TIMESTAMP |
| updated_at | DATETIME | 更新时间 | 自动更新 |

**索引**：`idx_status` (status)

---

### 2.3 竞拍活动表 (auctions)
核心表，存储每个竞拍活动的规则和状态。

| 字段名 | 类型 | 说明 | 约束 |
|--------|------|------|------|
| id | BIGINT | 竞拍活动ID | 主键，自增 |
| product_id | BIGINT | 关联商品ID | 外键关联 products.id |
| start_price | DECIMAL(12,2) | 起拍价 | 默认 0.00 |
| min_increment | DECIMAL(12,2) | 最低加价幅度 | 默认 1.00 |
| max_price | DECIMAL(12,2) | 封顶价 | 可为空表示无上限 |
| duration | INT | 基础竞拍时长(秒) | 默认 300 |
| extend_duration | INT | 自动延时时长(秒) | 默认 10 |
| status | ENUM('PENDING','ONGOING','PAUSED','ENDED','CANCELLED') | 竞拍状态 | 默认 'PENDING' |
| start_time | DATETIME | 计划开始时间 | |
| actual_start_time | DATETIME | 实际开始时间 | |
| end_time | DATETIME | 计划结束时间 | |
| actual_end_time | DATETIME | 实际结束时间 | |
| current_price | DECIMAL(12,2) | 当前价格 | 默认 0.00 |
| winner_user_id | BIGINT | 成交用户ID | 外键关联 users.id |
| final_price | DECIMAL(12,2) | 最终成交价格 | |
| total_bids | INT | 总出价次数 | 默认 0 |
| remark | VARCHAR(512) | 备注信息 | |
| created_at | DATETIME | 创建时间 | 默认 CURRENT_TIMESTAMP |
| updated_at | DATETIME | 更新时间 | 自动更新 |

**索引**：
- `idx_status` (status)
- `idx_product_id` (product_id)
- `idx_start_time` (start_time)

---

### 2.4 出价记录表 (bids)
存储所有用户的出价流水，不可修改。

| 字段名 | 类型 | 说明 | 约束 |
|--------|------|------|------|
| id | BIGINT | 出价记录ID | 主键，自增 |
| auction_id | BIGINT | 竞拍活动ID | 外键关联 auctions.id |
| user_id | BIGINT | 出价用户ID | 外键关联 users.id |
| price | DECIMAL(12,2) | 出价金额 | 非空 |
| bid_time | DATETIME | 出价时间 | 默认 CURRENT_TIMESTAMP |
| is_valid | BOOLEAN | 是否有效 | 默认 TRUE |
| client_req_id | VARCHAR(128) | 客户端请求ID | 用于幂等校验 |

**索引**：
- `idx_auction_time` (auction_id, bid_time DESC)
- `idx_user_auction` (user_id, auction_id)
- `idx_client_req_id` (client_req_id) 唯一索引

---

### 2.5 订单表 (orders)
竞拍成交后自动生成订单。

| 字段名 | 类型 | 说明 | 约束 |
|--------|------|------|------|
| id | BIGINT | 订单ID | 主键，自增 |
| auction_id | BIGINT | 关联竞拍ID | 外键关联 auctions.id |
| user_id | BIGINT | 买家用户ID | 外键关联 users.id |
| product_id | BIGINT | 关联商品ID | 外键关联 products.id |
| total_amount | DECIMAL(12,2) | 订单金额 | 非空 |
| status | ENUM('PENDING_PAYMENT','PAID','SHIPPED','COMPLETED','CANCELLED') | 订单状态 | 默认 'PENDING_PAYMENT' |
| pay_time | DATETIME | 支付时间 | |
| created_at | DATETIME | 创建时间 | 默认 CURRENT_TIMESTAMP |
| updated_at | DATETIME | 更新时间 | 自动更新 |

**索引**：
- `idx_user_id` (user_id)
- `idx_auction_id` (auction_id)
- `idx_status` (status)

## 3. Redis 数据结构设计

### 3.1 竞拍实时状态
```
Key: auction:live:{auction_id}
Type: Hash
Fields:
  - current_price: 当前价格
  - remain_time: 剩余毫秒数
  - total_bids: 总出价次数
  - status: 当前状态
  - last_bid_time: 最后出价时间戳
```

### 3.2 实时排行榜
```
Key: auction:ranking:{auction_id}
Type: Sorted Set
Score: 出价金额
Member: user_id
```

### 3.3 分布式锁
```
Key: auction:lock:{auction_id}
Type: String
Value: 随机锁标识
TTL: 3秒
```

### 3.4 用户竞拍连接状态
```
Key: auction:user:conn:{user_id}:{auction_id}
Type: String
TTL: 300秒
```

## 4. 数据一致性策略

1. **Redis 作为实时数据主存**：所有出价操作先在 Redis 中完成校验和更新
2. **异步持久化**：定时任务批量将 Redis 中的出价流水同步写入 MySQL
3. **最终一致性保障**：定时校验 MySQL 和 Redis 中的竞拍状态，发现不一致自动修复
4. **兜底机制**：服务重启时从 MySQL 恢复竞拍状态到 Redis，保证数据不丢失
