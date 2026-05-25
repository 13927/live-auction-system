import { Server as SocketIOServer, Socket } from 'socket.io';
import { auctionService } from '../services/auctionService';
import { v4 as uuidv4 } from 'uuid';

export function setupWebSocket(io: SocketIOServer) {
  auctionService.setSocketIO(io);

  io.on('connection', (socket: Socket) => {
    console.log('New client connected:', socket.id);

    socket.on('join_auction', async (data: { auctionId: string; userId: string }) => {
      const { auctionId, userId } = data;
      const roomName = `auction:${auctionId}`;
      
      socket.join(roomName);
      console.log(`User ${userId} joined auction room ${auctionId}`);
      
      const ranking = await auctionService.getAuctionRanking(BigInt(auctionId), 10);
      socket.emit('ranking_update', ranking);
    });

    socket.on('place_bid', async (data: { auctionId: string; userId: string }) => {
      const { auctionId, userId } = data;
      const clientReqId = uuidv4();
      
      const result = await auctionService.placeBid(
        BigInt(auctionId),
        BigInt(userId),
        clientReqId
      );

      if (result.success) {
        const ranking = await auctionService.getAuctionRanking(BigInt(auctionId), 10);
        io.to(`auction:${auctionId}`).emit('ranking_update', ranking);
      }

      socket.emit('bid_result', result);
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });
}
