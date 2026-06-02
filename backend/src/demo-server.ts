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

let currentPrice = 0;
let remainTime = 300000;
let totalBids = 0;
let ranking: { userId: string; price: number }[] = [];
let isAuctionRunning = false;
let demoLock = false;

io.on('connection', (socket) => {
  console.log('新用户连接:', socket.id);

  socket.on('join_auction', (data) => {
    const roomName = `auction:${data.auctionId}`;
    socket.join(roomName);
    console.log(`用户 ${data.userId} 加入竞拍房间`);
    socket.emit('state_snapshot', {
      currentPrice,
      remainTime,
      totalBids,
      isAuctionRunning
    });
    socket.emit('ranking_update', ranking);
  });

  const acquireLock = async () => {
    for (let i = 0; i < 10; i++) {
      if (!demoLock) {
        demoLock = true;
        return true;
      }
      await new Promise(r => setTimeout(r, 5));
    }
    return false;
  };

  socket.on('place_bid', async (data) => {
    if (!isAuctionRunning) {
      socket.emit('bid_result', { success: false, message: '竞拍未开始' });
      return;
    }

    const locked = await acquireLock();
    if (!locked) {
      socket.emit('bid_result', { success: false, message: '系统繁忙，请稍后重试' });
      return;
    }

    try {
      currentPrice += 1;
      totalBids += 1;

      const existingIndex = ranking.findIndex(item => item.userId === data.userId);
      if (existingIndex >= 0) {
        ranking[existingIndex].price = currentPrice;
      } else {
        ranking.push({ userId: data.userId, price: currentPrice });
      }
      ranking.sort((a, b) => b.price - a.price);

      io.to(`auction:${data.auctionId}`).emit('new_bid', {
        userId: data.userId,
        newPrice: currentPrice,
        totalBids
      });

      io.to(`auction:${data.auctionId}`).emit('ranking_update', ranking);

      if (remainTime < 30000 && remainTime > 0) {
        remainTime += 10000;
        io.to(`auction:${data.auctionId}`).emit('auction_extended', {
          extendSeconds: 10,
          newRemainTime: remainTime
        });
      }

      socket.emit('bid_result', { success: true, newPrice: currentPrice, totalBids });
    } finally {
      demoLock = false;
    }
  });

  socket.on('disconnect', () => {
    console.log('用户断开连接:', socket.id);
  });
});

let mockProducts = [
  { id: 1, name: '稀世珠宝', description: '价值连城的稀有珠宝', status: 'PUBLISHED' },
  { id: 2, name: '限量版手表', description: '全球限量10只', status: 'PUBLISHED' }
];

let mockAuctions = [
  { id: 1, productId: 1, startPrice: 0, minIncrement: 1, maxPrice: 100, duration: 300, status: 'PENDING', currentPrice: 0, totalBids: 0 }
];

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
  res.json({ success: true, data: mockAuctions });
});

app.post('/api/auctions', (req, res) => {
  const newAuction = { id: mockAuctions.length + 1, ...req.body, status: 'PENDING', currentPrice: 0, totalBids: 0 };
  mockAuctions.push(newAuction);
  res.json({ success: true, data: newAuction });
});

app.post('/api/auctions/:id/start', (req, res) => {
  isAuctionRunning = true;
  currentPrice = 0;
  remainTime = 300000;
  totalBids = 0;
  ranking = [];
  console.log('竞拍已启动！');
  
  const countdown = setInterval(() => {
    if (!isAuctionRunning || remainTime <= 0) {
      clearInterval(countdown);
      isAuctionRunning = false;
      io.emit('auction_ended', {
        auctionId: '1',
        winnerUserId: ranking[0]?.userId,
        finalPrice: currentPrice
      });
      return;
    }
    remainTime -= 100;
    io.emit('countdown_tick', { remainTime });
  }, 100);

  res.json({ success: true, message: '竞拍已启动' });
});

app.post('/api/auctions/:id/cancel', (req, res) => {
  isAuctionRunning = false;
  io.emit('auction_cancelled', { auctionId: req.params.id });
  res.json({ success: true, message: '竞拍已取消' });
});

server.listen(PORT, () => {
  console.log(`\n🎉 演示服务已启动！`);
  console.log(`📍 后端服务地址: http://localhost:${PORT}`);
  console.log(`\n现在可以启动前端用户端和管理后台体验完整功能！\n`);
});
