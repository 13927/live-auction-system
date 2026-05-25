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

server.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
  console.log(`📡 WebSocket server initialized`);
});
