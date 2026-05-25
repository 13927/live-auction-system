import prisma from '../models/prisma';
import redis from '../utils/redis';
import { DistributedLock } from '../utils/distributedLock';
import { Server as SocketIOServer } from 'socket.io';

export class AuctionService {
  private io: SocketIOServer | null = null;

  setSocketIO(io: SocketIOServer) {
    this.io = io;
  }

  async initAuctionLiveData(auctionId: bigint) {
    const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
    if (!auction) throw new Error('Auction not found');

    const liveKey = `auction:live:${auctionId.toString()}`;
    await redis.hset(liveKey, {
      current_price: auction.current_price.toString(),
      remain_time: '0',
      total_bids: auction.total_bids.toString(),
      status: auction.status,
      last_bid_time: '0'
    });

    const rankingKey = `auction:ranking:${auctionId.toString()}`;
    await redis.del(rankingKey);
  }

  async startAuction(auctionId: bigint) {
    const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
    if (!auction) throw new Error('Auction not found');
    if (auction.status !== 'PENDING') throw new Error('Auction status invalid');

    await prisma.auction.update({
      where: { id: auctionId },
      data: {
        status: 'ONGOING',
        actualStartTime: new Date()
      }
    });

    await this.initAuctionLiveData(auctionId);

    const liveKey = `auction:live:${auctionId.toString()}`;
    const startTime = Date.now();
    const totalDuration = auction.duration * 1000;
    
    await redis.hset(liveKey, 'remain_time', totalDuration.toString());
    await redis.hset(liveKey, 'status', 'ONGOING');

    if (this.io) {
      this.io.to(`auction:${auctionId.toString()}`).emit('auction_started', {
        auctionId: auctionId.toString(),
        startTime
      });
    }

    this.startCountdown(auctionId, totalDuration);
  }

  private async startCountdown(auctionId: bigint, initialRemainTime: number) {
    const liveKey = `auction:live:${auctionId.toString()}`;
    let remainTime = initialRemainTime;

    const countdownInterval = setInterval(async () => {
      const status = await redis.hget(liveKey, 'status');
      if (status !== 'ONGOING') {
        clearInterval(countdownInterval);
        return;
      }

      remainTime -= 100;
      await redis.hset(liveKey, 'remain_time', remainTime.toString());

      if (this.io) {
        this.io.to(`auction:${auctionId.toString()}`).emit('countdown_tick', {
          remainTime
        });
      }

      if (remainTime <= 0) {
        clearInterval(countdownInterval);
        await this.endAuction(auctionId);
      }
    }, 100);
  }

  async placeBid(auctionId: bigint, userId: bigint, clientReqId: string) {
    const lock = new DistributedLock(`auction:lock:${auctionId.toString()}`, 3000);
    const acquired = await lock.acquire();
    
    if (!acquired) {
      return { success: false, message: '系统繁忙，请稍后重试' };
    }

    try {
      const existingBid = await prisma.bid.findUnique({
        where: { clientReqId }
      });
      if (existingBid) {
        return { success: false, message: '重复出价请求' };
      }

      const liveKey = `auction:live:${auctionId.toString()}`;
      const status = await redis.hget(liveKey, 'status');
      
      if (status !== 'ONGOING') {
        return { success: false, message: '竞拍未开始或已结束' };
      }

      const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
      if (!auction) return { success: false, message: '竞拍不存在' };

      const currentPriceStr = await redis.hget(liveKey, 'current_price') || '0';
      const currentPrice = parseFloat(currentPriceStr);
      const newPrice = currentPrice + Number(auction.min_increment);

      if (auction.maxPrice && newPrice > Number(auction.maxPrice)) {
        return { success: false, message: '出价超过封顶价' };
      }

      const rankingKey = `auction:ranking:${auctionId.toString()}`;
      await redis.zadd(rankingKey, newPrice, userId.toString());

      await redis.hset(liveKey, 'current_price', newPrice.toString());
      const totalBids = await redis.hincrby(liveKey, 'total_bids', 1);
      await redis.hset(liveKey, 'last_bid_time', Date.now().toString());

      const remainTimeStr = await redis.hget(liveKey, 'remain_time') || '0';
      const remainTime = parseInt(remainTimeStr);
      const extendThreshold = 30 * 1000;
      
      if (remainTime < extendThreshold && remainTime > 0) {
        const newRemainTime = remainTime + auction.extendDuration * 1000;
        await redis.hset(liveKey, 'remain_time', newRemainTime.toString());
        
        if (this.io) {
          this.io.to(`auction:${auctionId.toString()}`).emit('auction_extended', {
            extendSeconds: auction.extendDuration,
            newRemainTime
          });
        }
      }

      await prisma.bid.create({
        data: {
          auctionId,
          userId,
          price: newPrice,
          clientReqId
        }
      });

      if (this.io) {
        this.io.to(`auction:${auctionId.toString()}`).emit('new_bid', {
          userId: userId.toString(),
          newPrice,
          totalBids
        });
      }

      if (auction.maxPrice && newPrice >= Number(auction.maxPrice)) {
        await this.endAuction(auctionId);
      }

      return { success: true, newPrice, totalBids };
    } finally {
      await lock.release();
    }
  }

  async endAuction(auctionId: bigint) {
    const liveKey = `auction:live:${auctionId.toString()}`;
    const rankingKey = `auction:ranking:${auctionId.toString()}`;

    await redis.hset(liveKey, 'status', 'ENDED');
    await redis.hset(liveKey, 'remain_time', '0');

    const topUser = await redis.zrevrange(rankingKey, 0, 0, 'WITHSCORES');
    
    let winnerUserId: bigint | null = null;
    let finalPrice = 0;

    if (topUser.length >= 2) {
      winnerUserId = BigInt(topUser[0]);
      finalPrice = parseFloat(topUser[1]);
    }

    await prisma.auction.update({
      where: { id: auctionId },
      data: {
        status: 'ENDED',
        actualEndTime: new Date(),
        winnerUserId,
        final_price: finalPrice > 0 ? finalPrice : undefined
      }
    });

    if (winnerUserId && finalPrice > 0) {
      const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
      if (auction) {
        await prisma.order.create({
          data: {
            auctionId,
            userId: winnerUserId,
            productId: auction.productId,
            totalAmount: finalPrice
          }
        });
      }
    }

    if (this.io) {
      this.io.to(`auction:${auctionId.toString()}`).emit('auction_ended', {
        auctionId: auctionId.toString(),
        winnerUserId: winnerUserId?.toString(),
        finalPrice
      });
    }
  }

  async cancelAuction(auctionId: bigint) {
    const liveKey = `auction:live:${auctionId.toString()}`;
    await redis.hset(liveKey, 'status', 'CANCELLED');

    await prisma.auction.update({
      where: { id: auctionId },
      data: {
        status: 'CANCELLED',
        actualEndTime: new Date()
      }
    });

    if (this.io) {
      this.io.to(`auction:${auctionId.toString()}`).emit('auction_cancelled', {
        auctionId: auctionId.toString()
      });
    }
  }

  async getAuctionRanking(auctionId: bigint, topN: number = 10) {
    const rankingKey = `auction:ranking:${auctionId.toString()}`;
    const result = await redis.zrevrange(rankingKey, 0, topN - 1, 'WITHSCORES');
    
    const ranking = [];
    for (let i = 0; i < result.length; i += 2) {
      ranking.push({
        userId: result[i],
        price: parseFloat(result[i + 1])
      });
    }
    return ranking;
  }
}

export const auctionService = new AuctionService();
