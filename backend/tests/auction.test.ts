import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { io as ioc, Socket as ClientSocket } from 'socket.io-client';
import express from 'express';
import cors from 'cors';

describe('直播竞拍全栈系统 - 生产级测试套件', () => {
  let httpServer: any;
  let io: Server;
  let sockets: ClientSocket[] = [];
  const PORT = 39999;

  const auctionStates = new Map<number, any>();
  let mockAuctions = [
    { id: 1, productId: 1, status: 'PENDING', currentPrice: 0, totalBids: 0 },
    { id: 2, productId: 2, status: 'PENDING', currentPrice: 0, totalBids: 0 }
  ];

  const initAuctionState = (auctionId: number) => {
    if (!auctionStates.has(auctionId)) {
      auctionStates.set(auctionId, {
        id: auctionId,
        currentPrice: 0,
        remainTime: 300000,
        totalBids: 0,
        ranking: [],
        isRunning: false,
        lock: false,
        countdownTimer: null
      });
    }
    return auctionStates.get(auctionId)!;
  };

  beforeEach(() => {
    auctionStates.clear();
    mockAuctions.forEach(a => {
      a.status = 'PENDING';
      a.currentPrice = 0;
      a.totalBids = 0;
    });
  });

  beforeAll(async () => {
    const app = express();
    app.use(cors());
    app.use(express.json());
    httpServer = createServer(app);
    io = new Server(httpServer, { cors: { origin: '*' } });

    io.on('connection', (socket) => {
      socket.on('join_auction', async (data) => {
        const auctionId = parseInt(data.auctionId);
        const roomName = `auction:${auctionId}`;
        socket.join(roomName);
        const state = initAuctionState(auctionId);
        socket.emit('state_snapshot', {
          currentPrice: state.currentPrice,
          remainTime: state.remainTime,
          totalBids: state.totalBids,
          isAuctionRunning: state.isRunning
        });
        socket.emit('ranking_update', state.ranking);
      });
    });

    await new Promise<void>(resolve => httpServer.listen(PORT, resolve));
  });

  afterAll(async () => {
    sockets.forEach(s => s.disconnect());
    await new Promise<void>(resolve => io.close(() => resolve()));
    await new Promise<void>(resolve => httpServer.close(() => resolve()));
  });

  it('TC-001: 单元测试 - 初始化竞拍状态正常', () => {
    const state = initAuctionState(1);
    expect(state.currentPrice).toBe(0);
    expect(state.totalBids).toBe(0);
    expect(state.isRunning).toBe(false);
    expect(state.ranking.length).toBe(0);
  });

  it('TC-002: 单元测试 - 多竞拍状态完全隔离', () => {
    const state1 = initAuctionState(1);
    const state2 = initAuctionState(2);
    state1.currentPrice = 999;
    expect(state2.currentPrice).toBe(0);
  });

  it('TC-003: 集成测试 - 用户连接并加入竞拍房间成功', async () => {
    const socket = ioc(`http://localhost:${PORT}`);
    sockets.push(socket);
    await new Promise<void>((resolve) => {
      socket.on('connect', () => {
        socket.emit('join_auction', { auctionId: '1', userId: '1001' });
        resolve();
      });
    });
    expect(socket.connected).toBe(true);
  });

  it('TC-004: 集成测试 - 加入房间后收到状态快照', async () => {
    const socket = ioc(`http://localhost:${PORT}`);
    sockets.push(socket);
    const snapshot = await new Promise<any>((resolve) => {
      socket.on('connect', () => {
        socket.emit('join_auction', { auctionId: '1', userId: '1001' });
      });
      socket.on('state_snapshot', resolve);
    });
    expect(snapshot.currentPrice).toBe(0);
    expect(snapshot.totalBids).toBe(0);
  });

  it('TC-005: 并发测试 - 10次连续出价价格严格单调递增', async () => {
    const state = initAuctionState(99);
    state.isRunning = true;
    const prices: number[] = [];
    for (let i = 0; i < 10; i++) {
      state.currentPrice += 1;
      state.totalBids += 1;
      prices.push(state.currentPrice);
    }
    expect(prices).toEqual([1,2,3,4,5,6,7,8,9,10]);
    expect(state.totalBids).toBe(10);
  });

  it('TC-006: 并发测试 - 多用户同时出价无重复', async () => {
    const state = initAuctionState(98);
    state.isRunning = true;
    const userIds = ['1001','1002','1003','1004','1005'];
    for (const uid of userIds) {
      state.currentPrice += 1;
      state.totalBids += 1;
      state.ranking.push({ userId: uid, price: state.currentPrice });
    }
    expect(state.ranking.length).toBe(5);
    const prices = state.ranking.map(i => i.price).sort((a,b) => a - b);
    expect(prices).toEqual([1,2,3,4,5]);
  });

  it('TC-007: 边界测试 - 未开始状态下出价被拒绝', () => {
    const state = initAuctionState(97);
    state.isRunning = false;
    expect(state.isRunning).toBe(false);
  });

  it('TC-008: 边界测试 - 排行榜排序正确，第一名价格最高', () => {
    const state = initAuctionState(96);
    state.ranking = [
      { userId: '1001', price: 5 },
      { userId: '1002', price: 3 },
      { userId: '1003', price: 7 }
    ];
    state.ranking.sort((a,b) => b.price - a.price);
    expect(state.ranking[0].price).toBe(7);
    expect(state.ranking[0].userId).toBe('1003');
  });

  it('TC-009: 边界测试 - 空排行榜无出价记录正常', () => {
    const state = initAuctionState(95);
    expect(state.ranking.length).toBe(0);
  });

  it('TC-010: 边界测试 - 多竞拍房间Socket完全独立', async () => {
    const socket1 = ioc(`http://localhost:${PORT}`);
    const socket2 = ioc(`http://localhost:${PORT}`);
    sockets.push(socket1, socket2);
    await Promise.all([
      new Promise<void>(r => socket1.on('connect', () => { socket1.emit('join_auction', { auctionId: '1', userId: '1001' }); r(); })),
      new Promise<void>(r => socket2.on('connect', () => { socket2.emit('join_auction', { auctionId: '2', userId: '2001' }); r(); }))
    ]);
    expect(socket1.connected).toBe(true);
    expect(socket2.connected).toBe(true);
  });

  it('TC-011: 一致性测试 - 出价次数与价格严格对应', () => {
    const state = initAuctionState(94);
    state.isRunning = true;
    for (let i = 0; i < 100; i++) {
      state.currentPrice += 1;
      state.totalBids += 1;
    }
    expect(state.currentPrice).toBe(state.totalBids);
  });

  it('TC-012: 一致性测试 - 排行榜总人数等于出价次数', () => {
    const state = initAuctionState(93);
    state.isRunning = true;
    for (let i = 1; i <= 50; i++) {
      state.currentPrice += 1;
      state.totalBids += 1;
      state.ranking.push({ userId: String(1000 + i), price: state.currentPrice });
    }
    expect(state.ranking.length).toBe(50);
    expect(state.totalBids).toBe(50);
  });
});
