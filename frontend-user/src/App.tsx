import { useEffect, useState, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000';

function App() {
  const [customUserId, setCustomUserId] = useState(() => localStorage.getItem('lastUserId') || '1001');
  const [selectedAuctionId, setSelectedAuctionId] = useState('1');
  const [auctionList, setAuctionList] = useState<any[]>([]);
  const [isJoined, setIsJoined] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [remainTime, setRemainTime] = useState(300000);
  const [totalBids, setTotalBids] = useState(0);
  const [onlineCount, setOnlineCount] = useState(0);
  const [ranking, setRanking] = useState<{ userId: string; price: number }[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [showPriceAnim, setShowPriceAnim] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [showOverModal, setShowOverModal] = useState(false);
  const [bidBarrages, setBidBarrages] = useState<{ id: number; userId: string; price: number }[]>([]);
  const lastPriceRef = useRef(0);
  const myLastRankRef = useRef(-1);
  const barrageIdRef = useRef(0);

  useEffect(() => {
    fetch(`${SERVER_URL}/api/auctions`)
      .then(res => res.json())
      .then(data => {
        if (data.success) setAuctionList(data.data);
      })
      .catch(() => {
        setAuctionList([{ id: 1, name: '稀世珠宝专场' }]);
      });
  }, []);

  const handleJoin = () => {
    if (!customUserId.trim() || !selectedAuctionId.trim()) return;
    localStorage.setItem('lastUserId', customUserId);
    const newSocket = io(SERVER_URL, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
    });

    newSocket.on('connect', () => {
      console.log('Connected to server');
      setIsConnected(true);
      newSocket.emit('join_auction', { auctionId: selectedAuctionId, userId: customUserId });
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
    });

    newSocket.on('state_snapshot', (data) => {
      setCurrentPrice(data.currentPrice);
      setRemainTime(data.remainTime);
      setTotalBids(data.totalBids);
      setOnlineCount(data.onlineCount || 0);
      lastPriceRef.current = data.currentPrice;
    });

    newSocket.on('online_count_update', (data) => {
      setOnlineCount(data.onlineCount || 0);
    });

    newSocket.on('countdown_tick', (data) => {
      setRemainTime(data.remainTime);
    });

    newSocket.on('new_bid', (data) => {
      if (data.newPrice > lastPriceRef.current) {
        setCurrentPrice(data.newPrice);
        setTotalBids(data.totalBids);
        lastPriceRef.current = data.newPrice;
        setShowPriceAnim(true);
        setTimeout(() => setShowPriceAnim(false), 300);
      }
    });

    newSocket.on('bid_barrage', (data) => {
      const newBarrage = { id: barrageIdRef.current++, userId: data.userId, price: data.price };
      setBidBarrages(prev => [...prev, newBarrage]);
      setTimeout(() => {
        setBidBarrages(prev => prev.filter(b => b.id !== newBarrage.id));
      }, 3000);
    });

    newSocket.on('ranking_update', (data) => {
      setRanking(data);
      const myRank = data.findIndex((item: any) => item.userId === customUserId);
      if (myRank === 0 && myLastRankRef.current !== 0) {
        setShowLeadModal(true);
        setTimeout(() => setShowLeadModal(false), 1500);
      }
      if (myRank > 0 && myLastRankRef.current === 0) {
        setShowOverModal(true);
        setTimeout(() => setShowOverModal(false), 1500);
      }
      myLastRankRef.current = myRank;
    });

    newSocket.on('auction_extended', (data) => {
      showNotification(`⏰ 竞拍延时 ${data.extendSeconds} 秒！`);
    });

    newSocket.on('auction_ended', (data) => {
      showNotification(`🏆 竞拍结束！获胜者: ${data.winnerUserId}, 成交价: ¥${data.finalPrice}`);
    });

    newSocket.on('auction_cancelled', () => {
      showNotification('❌ 竞拍已被主播取消');
    });

    newSocket.on('bid_result', (result) => {
      if (!result.success) {
        showNotification(`⚠️ ${result.message}`);
      }
    });

    newSocket.on('catalog_updated', () => {
      fetch(`${SERVER_URL}/api/auctions`)
        .then(res => res.json())
        .then(data => {
          if (data.success) setAuctionList(data.data);
        })
        .catch(() => {});
    });

    setSocket(newSocket);
    setIsJoined(true);
  };

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  const handlePlaceBid = () => {
    if (!socket || !isConnected) {
      showNotification('请先连接服务器');
      return;
    }
    socket.emit('place_bid', { auctionId: selectedAuctionId, userId: customUserId });
  };

  const formatTime = (ms: number) => {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const isLast10Seconds = remainTime > 0 && remainTime <= 10000;

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white">
      {notification && (
        <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-50 bg-[#FE2C55] text-white px-6 py-3 rounded-xl shadow-2xl animate-bounce">
          {notification}
        </div>
      )}

      {showLeadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="text-center animate-bounce">
            <div className="text-9xl mb-6">🎉</div>
            <p className="text-4xl font-bold text-[#FFD700]">恭喜领先！</p>
          </div>
        </div>
      )}

      {showOverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="text-center animate-pulse">
            <div className="text-9xl mb-6">⚡</div>
            <p className="text-4xl font-bold text-[#FE2C55]">您已被超越！</p>
          </div>
        </div>
      )}

      <div className="p-4 max-w-md mx-auto">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold text-[#FE2C55]">🛍️ 抖音电商直播竞拍</h1>
          <p className="text-[#B3B3B3] text-sm mt-1">沉浸式实时竞拍体验</p>
          <div className={`mt-2 inline-block px-4 py-2 rounded-full text-sm font-medium ${isConnected ? 'bg-[#25F4EE] text-black' : 'bg-[#FE2C55] text-white'}`}>
            {isConnected ? `✅ 在线 ${onlineCount}人` : '❌ 未连接'}
          </div>
        </div>

        {!isJoined && (
          <div className="bg-[#121212] rounded-[20px] p-6 mb-6 shadow-[0_4px_24px_rgba(0,0,0,0.4)]">
            <h3 className="text-xl font-bold mb-6 text-center text-white">选择竞拍活动并加入</h3>
            <div className="mb-5">
              <label className="text-[#B3B3B3] text-sm mb-2 block">选择竞拍活动</label>
              <select
                value={selectedAuctionId}
                onChange={(e) => setSelectedAuctionId(e.target.value)}
                className="w-full bg-[#1A1A1A] text-white px-4 py-3 rounded-[8px] text-lg border-none outline-none"
              >
                {auctionList.map(item => (
                  <option key={item.id} value={String(item.id)}>
                    竞拍活动 #{item.id}
                  </option>
                ))}
              </select>
            </div>
            <div className="mb-5">
              <label className="text-[#B3B3B3] text-sm mb-2 block">您的用户ID</label>
              <input
                type="text"
                value={customUserId}
                onChange={(e) => setCustomUserId(e.target.value)}
                placeholder="例如 1001 / 1002 / 1003"
                className="w-full bg-[#1A1A1A] text-white px-4 py-3 rounded-[8px] text-center text-lg border-none outline-none"
              />
            </div>
            <button
              onClick={handleJoin}
              className="w-full bg-[#FE2C55] hover:bg-[#ff4d6d] py-4 rounded-[12px] text-xl font-bold text-white transition-all transform hover:scale-[1.02]"
            >
              🚀 加入竞拍房间
            </button>
            <p className="text-[#666666] text-xs text-center mt-4">开多个窗口输入不同用户ID，即可模拟多用户同时竞拍，刷新页面自动记住您的用户ID</p>
          </div>
        )}

        {isJoined && (
          <div>
            <div className="relative bg-[#121212] rounded-[20px] overflow-hidden mb-6 shadow-[0_4px_24px_rgba(0,0,0,0.4)]">
              <div className="aspect-video bg-gradient-to-br from-[#FE2C55] to-[#25F4EE] flex items-center justify-center">
                <div className="text-center">
                  <div className="text-7xl mb-4">💎</div>
                  <p className="text-2xl font-bold text-white">稀世珠宝专场</p>
                  <p className="text-white/80 text-sm mt-2">当前用户: {customUserId}</p>
                </div>
              </div>
              <div className="absolute top-2 left-0 right-0 h-8 overflow-hidden">
                {bidBarrages.map(barrage => (
                  <div
                    key={barrage.id}
                    className="absolute text-white text-sm bg-black/60 px-3 py-1 rounded-full whitespace-nowrap backdrop-blur-sm"
                    style={{
                      left: '-100%',
                      animation: 'marquee 3s linear forwards'
                    }}
                  >
                    👤 用户{barrage.userId} 出价 ¥{barrage.price}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#121212] rounded-[20px] p-6 mb-6 shadow-[0_4px_24px_rgba(0,0,0,0.4)]">
              <div className="text-center mb-5">
                <p className="text-[#B3B3B3] text-sm mb-2">当前价格</p>
                <p className={`text-6xl font-bold text-[#FFD700] ${showPriceAnim ? 'animate-price-pop' : ''}`}>
                  ¥ {currentPrice.toFixed(2)}
                </p>
              </div>

              <div className="text-center mb-5">
                <p className="text-[#B3B3B3] text-sm mb-2">剩余时间</p>
                <p className={`font-mono font-bold ${isLast10Seconds ? 'text-[#FE2C55] text-8xl animate-pulse' : 'text-5xl text-white'}`}>
                  {formatTime(remainTime)}
                </p>
              </div>

              <div className="flex justify-between text-[#B3B3B3] text-sm mb-6">
                <span>总出价次数: {totalBids}</span>
                <span>加价幅度: ¥1.00</span>
              </div>

              <button
                onClick={handlePlaceBid}
                disabled={!isConnected}
                className={`w-full py-5 rounded-[12px] text-2xl font-bold text-white transition-all transform hover:scale-[1.02] ${
                  isConnected ? 'bg-[#FE2C55] hover:bg-[#ff4d6d] animate-pulse-glow shadow-[0_0_30px_rgba(254,44,85,0.6)]' : 'bg-[#333333] cursor-not-allowed'
                }`}
              >
                🔥 立即出价 +¥1
              </button>
            </div>

            <div className="bg-[#121212] rounded-[20px] p-5 shadow-[0_4px_24px_rgba(0,0,0,0.4)]">
              <h3 className="text-xl font-bold mb-5 flex items-center text-white">
                🏆 实时排行榜
              </h3>
              <div className="space-y-3">
                {ranking.length === 0 ? (
                  <p className="text-[#666666] text-center py-8">暂无出价记录</p>
                ) : (
                  ranking.map((item, index) => (
                    <div
                      key={`${item.userId}-${index}`}
                      className={`flex items-center justify-between p-4 rounded-[12px] transition-all ${
                        index === 0 ? 'bg-[#FFD700]/10 border border-[#FFD700]/60 shadow-[0_0_20px_rgba(255,215,0,0.5)]' :
                        index === 1 ? 'bg-[#C0C0C0]/10 border border-[#C0C0C0]/40' :
                        index === 2 ? 'bg-[#CD7F32]/10 border border-[#CD7F32]/40' :
                        'bg-[#1A1A1A]'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <span className={`w-10 h-10 flex items-center justify-center rounded-full font-bold text-lg ${
                          index === 0 ? 'bg-[#FFD700] text-black' :
                          index === 1 ? 'bg-[#C0C0C0] text-black' :
                          index === 2 ? 'bg-[#CD7F32] text-white' :
                          'bg-[#333333] text-white'
                        }`}>
                          {index + 1}
                        </span>
                        <span className="font-medium text-white">用户 {item.userId}</span>
                      </div>
                      <span className="font-bold text-[#FFD700] text-xl">¥ {item.price.toFixed(2)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(200vw); }
        }
        @keyframes pulse-glow {
          0%, 100% {
            box-shadow: 0 0 30px rgba(254, 44, 85, 0.6);
          }
          50% {
            box-shadow: 0 0 50px rgba(254, 44, 85, 0.9);
          }
        }
        @keyframes price-pop {
          0% { transform: scale(1); }
          50% { transform: scale(1.3); }
          100% { transform: scale(1); }
        }
        .animate-pulse-glow {
          animation: pulse-glow 1s ease-in-out infinite;
        }
        .animate-price-pop {
          animation: price-pop 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
      `}</style>
    </div>
  );
}

export default App;
