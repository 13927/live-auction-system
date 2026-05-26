import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { setupWebSocket } from './ws/handler';
import { auctionService } from './services/auctionService';

dotenv.config();

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

setupWebSocket(io);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Live Auction System is running' });
});

app.post('/api/auctions/:id/start', async (req, res) => {
  try {
    const auctionId = BigInt(req.params.id);
    await auctionService.startAuction(auctionId);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

app.post('/api/auctions/:id/cancel', async (req, res) => {
  try {
    const auctionId = BigInt(req.params.id);
    await auctionService.cancelAuction(auctionId);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

app.get('/api/products', async (req, res) => {
  const products = await prisma.product.findMany();
  res.json({ success: true, data: products });
});

app.post('/api/products', async (req, res) => {
  try {
    const product = await prisma.product.create({ data: req.body });
    res.json({ success: true, data: product });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

app.get('/api/auctions', async (req, res) => {
  const auctions = await prisma.auction.findMany({ orderBy: { createdAt: 'desc' } });
  res.json({ success: true, data: auctions });
});

app.post('/api/auctions', async (req, res) => {
  try {
    const auction = await prisma.auction.create({ data: req.body });
    await auctionService.initAuctionLiveData(auction.id);
    res.json({ success: true, data: auction });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

server.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
  console.log(`📡 WebSocket server initialized`);
});
