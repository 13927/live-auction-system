import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

const app = express();
const server = http.createServer(app);
const PORT = 3000;

app.use(cors());
app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

interface AuctionState {
  id: number;
  currentPrice: number;
  remainTime: number;
  totalBids: number;
  ranking: { userId: string; price: number }[];
  isRunning: boolean;
  lock: boolean;
  countdownTimer: NodeJS.Timeout | null;
}

const auctionStates = new Map<number, AuctionState>();

let mockProducts = [
  { id: 1, name: '稀世珠宝', description: '价值连城的稀有珠宝', status: 'PUBLISHED' },
  { id: 2, name: '限量版手表', description: '全球限量10只', status: 'PUBLISHED' }
];

let mockAuctions = [
  { id: 1, productId: 1, startPrice: 0, minIncrement: 1, maxPrice: 100, duration: 300, status: 'PENDING', currentPrice: 0, totalBids: 0 },
  { id: 2, productId: 2, startPrice: 0, minIncrement: 1, maxPrice: 200, duration: 600, status: 'PENDING', currentPrice: 0, totalBids: 0 }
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

const acquireLock = async (state: AuctionState) => {
  for (let i = 0; i < 10; i++) {
    if (!state.lock) {
      state.lock = true;
      return true;
    }
    await new Promise(r => setTimeout(r, 5));
  }
  return false;
};

io.on('connection', (socket) => {
  console.log('新用户连接:', socket.id);

  socket.on('join_auction', async (data) => {
    const auctionId = parseInt(data.auctionId);
    const roomName = `auction:${auctionId}`;
    socket.join(roomName);
    console.log(`用户 ${data.userId} 加入竞拍房间 #${auctionId}`);
    
    const state = initAuctionState(auctionId);
    socket.emit('state_snapshot', {
      currentPrice: state.currentPrice,
      remainTime: state.remainTime,
      totalBids: state.totalBids,
      isAuctionRunning: state.isRunning
    });
    socket.emit('ranking_update', state.ranking);
  });

  socket.on('place_bid', async (data) => {
    const auctionId = parseInt(data.auctionId);
    const userId = data.userId;
    const state = initAuctionState(auctionId);

    if (!state.isRunning) {
      socket.emit('bid_result', { success: false, message: '竞拍未开始' });
      return;
    }

    const locked = await acquireLock(state);
    if (!locked) {
      socket.emit('bid_result', { success: false, message: '系统繁忙，请稍后重试' });
      return;
    }

    try {
      state.currentPrice += 1;
      state.totalBids += 1;

      const existingIndex = state.ranking.findIndex(item => item.userId === userId);
      if (existingIndex >= 0) {
        state.ranking[existingIndex].price = state.currentPrice;
      } else {
        state.ranking.push({ userId, price: state.currentPrice });
      }
      state.ranking.sort((a, b) => b.price - a.price);

      const roomName = `auction:${auctionId}`;
      io.to(roomName).emit('new_bid', {
        userId,
        newPrice: state.currentPrice,
        totalBids: state.totalBids
      });

      io.to(roomName).emit('ranking_update', state.ranking);

      if (state.remainTime < 30000 && state.remainTime > 0) {
        state.remainTime += 10000;
        io.to(roomName).emit('auction_extended', {
          extendSeconds: 10,
          newRemainTime: state.remainTime
        });
      }

      socket.emit('bid_result', { success: true, newPrice: state.currentPrice, totalBids: state.totalBids });
    } finally {
      state.lock = false;
    }
  });

  socket.on('disconnect', () => {
    console.log('用户断开连接:', socket.id);
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: '直播竞拍演示服务运行中 🚀' });
});

app.get('/api/products', (req, res) => {
  res.json({ success: true, data: mockProducts });
});

app.post('/api/products', (req, res) => {
  const newProduct = { id: mockProducts.length + 1, ...req.body, status: 'PUBLISHED' };
  mockProducts.push(newProduct);
  res.json({ success: true, data: newProduct });
});

app.get('/api/auctions', (req, res) => {
  const enrichedAuctions = mockAuctions.map(a => {
    const state = auctionStates.get(a.id);
    if (state) {
      return { ...a, currentPrice: state.currentPrice, totalBids: state.totalBids, status: state.isRunning ? 'ONGOING' : a.status };
    }
    return a;
  });
  res.json({ success: true, data: enrichedAuctions });
});

app.post('/api/auctions', (req, res) => {
  const newAuction = { 
    id: mockAuctions.length + 1, 
    ...req.body, 
    status: 'PENDING', 
    currentPrice: 0, 
    totalBids: 0 
  };
  mockAuctions.push(newAuction);
  initAuctionState(newAuction.id);
  res.json({ success: true, data: newAuction });
});

app.post('/api/auctions/:id/start', (req, res) => {
  const auctionId = parseInt(req.params.id);
  const targetAuction = mockAuctions.find(a => a.id === auctionId);
  const state = initAuctionState(auctionId);
  
  if (targetAuction) {
    targetAuction.status = 'ONGOING';
  }
  
  state.isRunning = true;
  state.currentPrice = 0;
  state.remainTime = 300000;
  state.totalBids = 0;
  state.ranking = [];
  
  console.log(`竞拍 #${auctionId} 已启动！`);
  
  if (state.countdownTimer) clearInterval(state.countdownTimer);
  
  state.countdownTimer = setInterval(() => {
    if (!state.isRunning || state.remainTime <= 0) {
      clearInterval(state.countdownTimer!);
      state.countdownTimer = null;
      state.isRunning = false;
      if (targetAuction) targetAuction.status = 'ENDED';
      const roomName = `auction:${auctionId}`;
      io.to(roomName).emit('auction_ended', {
        auctionId: String(auctionId),
        winnerUserId: state.ranking[0]?.userId,
        finalPrice: state.currentPrice
      });
      return;
    }
    state.remainTime -= 100;
    const roomName = `auction:${auctionId}`;
    io.to(roomName).emit('countdown_tick', { remainTime: state.remainTime });
  }, 100);

  res.json({ success: true, message: '竞拍已启动' });
});

app.post('/api/auctions/:id/cancel', (req, res) => {
  const auctionId = parseInt(req.params.id);
  const targetAuction = mockAuctions.find(a => a.id === auctionId);
  const state = auctionStates.get(auctionId);
  
  if (targetAuction) {
    targetAuction.status = 'CANCELLED';
  }
  
  if (state) {
    state.isRunning = false;
    if (state.countdownTimer) clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }
  
  const roomName = `auction:${auctionId}`;
  io.to(roomName).emit('auction_cancelled', { auctionId: req.params.id });
  res.json({ success: true, message: '竞拍已取消' });
});

server.listen(PORT, () => {
  console.log(`\n🎉 演示服务已启动！`);
  console.log(`📍 后端服务地址: http://localhost:${PORT}`);
  console.log(`✅ 多竞拍完全隔离模式已开启，不同竞拍活动状态100%独立互不干扰\n`);
});
