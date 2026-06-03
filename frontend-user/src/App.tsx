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
  const [ranking, setRanking] = useState<{ userId: string; price: number }[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [showPriceAnim, setShowPriceAnim] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [showOverModal, setShowOverModal] = useState(false);
  const lastPriceRef = useRef(0);
  const myLastRankRef = useRef(-1);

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
      lastPriceRef.current = data.currentPrice;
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

    newSocket.on('ranking_update', (data) => {
      setRanking(data);
      const myRank = data.findIndex((item: any) => item.userId === customUserId);
      if (myRank === 0 && myLastRankRef.current !== 0) {
        setShowLeadModal(true);
        setTimeout(() => setShowLeadModal(false), 2000);
      }
      if (myRank > 0 && myLastRankRef.current === 0) {
        setShowOverModal(true);
        setTimeout(() => setShowOverModal(false), 2000);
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

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-black text-white">
      {notification && (
        <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-50 bg-red-600 text-white px-6 py-3 rounded-lg shadow-2xl animate-bounce">
          {notification}
        </div>
      )}

      {showLeadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
          <div className="text-center animate-bounce">
            <div className="text-8xl mb-4">🎉</div>
            <p className="text-3xl font-bold text-yellow-400">恭喜领先！</p>
          </div>
        </div>
      )}

      {showOverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
          <div className="text-center animate-pulse">
            <div className="text-8xl mb-4">⚡</div>
            <p className="text-3xl font-bold text-red-500">您已被超越！</p>
          </div>
        </div>
      )}

      <div className="p-4 max-w-md mx-auto">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-red-500">🛍️ 实时竞拍大师</h1>
          <p className="text-gray-400 text-sm mt-1">抖音电商直播竞拍</p>
          <div className={`mt-2 inline-block px-3 py-1 rounded-full text-xs ${isConnected ? 'bg-green-600' : 'bg-red-600'}`}>
            {isConnected ? '✅ 已连接' : '❌ 未连接'}
          </div>
        </div>

        {!isJoined && (
          <div className="bg-gray-800 rounded-2xl p-6 mb-6">
            <h3 className="text-lg font-bold mb-4 text-center">选择竞拍活动并加入</h3>
            <div className="mb-4">
              <label className="text-gray-300 text-sm mb-2 block">选择竞拍活动</label>
              <select
                value={selectedAuctionId}
                onChange={(e) => setSelectedAuctionId(e.target.value)}
                className="w-full bg-gray-700 text-white px-4 py-3 rounded-lg text-lg"
              >
                {auctionList.map(item => (
                  <option key={item.id} value={String(item.id)}>
                    竞拍活动 #{item.id}
                  </option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label className="text-gray-300 text-sm mb-2 block">您的用户ID</label>
              <input
                type="text"
                value={customUserId}
                onChange={(e) => setCustomUserId(e.target.value)}
                placeholder="例如 1001 / 1002 / 1003"
                className="w-full bg-gray-700 text-white px-4 py-3 rounded-lg text-center text-lg"
              />
            </div>
            <button
              onClick={handleJoin}
              className="w-full bg-red-600 hover:bg-red-700 py-4 rounded-xl text-xl font-bold"
            >
              🚀 加入竞拍房间
            </button>
            <p className="text-gray-400 text-xs text-center mt-3">开多个窗口输入不同用户ID，即可模拟多用户同时竞拍，刷新页面自动记住您的用户ID</p>
          </div>
        )}

        {isJoined && (
          <div>
            <div className="bg-gray-800 rounded-2xl overflow-hidden mb-6">
              <div className="aspect-video bg-gradient-to-br from-purple-900 to-red-900 flex items-center justify-center">
                <div className="text-center">
                  <div className="text-6xl mb-4">💎</div>
                  <p className="text-xl font-bold">稀世珠宝专场</p>
                  <p className="text-gray-300 text-sm mt-2">当前用户: {customUserId}</p>
                </div>
              </div>
            </div>

        <div className="bg-gray-800 rounded-2xl p-6 mb-6">
          <div className="text-center mb-4">
            <p className="text-gray-400 text-sm mb-2">当前价格</p>
            <p className={`text-5xl font-bold text-yellow-400 ${showPriceAnim ? 'animate-price-pop' : ''}`}>
              ¥ {currentPrice.toFixed(2)}
            </p>
          </div>

          <div className="text-center mb-4">
            <p className="text-gray-400 text-sm mb-2">剩余时间</p>
            <p className={`text-4xl font-mono font-bold ${remainTime < 30000 ? 'text-red-500 animate-pulse' : 'text-white'}`}>
              {formatTime(remainTime)}
            </p>
          </div>

          <div className="flex justify-between text-gray-400 text-sm mb-6">
            <span>总出价次数: {totalBids}</span>
            <span>加价幅度: ¥1.00</span>
          </div>

          <button
            onClick={handlePlaceBid}
            disabled={!isConnected}
            className={`w-full py-5 rounded-xl text-xl font-bold text-white ${
              isConnected ? 'bg-red-600 hover:bg-red-700 animate-pulse-glow' : 'bg-gray-600 cursor-not-allowed'
            } transition-all`}
          >
            🔥 立即出价 +¥1
          </button>
        </div>

        <div className="bg-gray-800 rounded-2xl p-5">
          <h3 className="text-lg font-bold mb-4 flex items-center">
            🏆 实时排行榜
          </h3>
          <div className="space-y-3">
            {ranking.length === 0 ? (
              <p className="text-gray-500 text-center py-4">暂无出价记录</p>
            ) : (
              ranking.map((item, index) => (
                <div
                  key={`${item.userId}-${index}`}
                  className={`flex items-center justify-between p-3 rounded-lg ${
                    index === 0 ? 'bg-yellow-900/30 border border-yellow-600' :
                    index === 1 ? 'bg-gray-600/30 border border-gray-500' :
                    index === 2 ? 'bg-orange-900/30 border border-orange-700' :
                    'bg-gray-700/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-8 h-8 flex items-center justify-center rounded-full font-bold ${
                      index === 0 ? 'bg-yellow-500 text-black' :
                      index === 1 ? 'bg-gray-400 text-black' :
                      index === 2 ? 'bg-orange-600 text-white' :
                      'bg-gray-600 text-white'
                    }`}>
                      {index + 1}
                    </span>
                    <span className="font-medium">用户 {item.userId}</span>
                  </div>
                  <span className="font-bold text-yellow-400">¥ {item.price.toFixed(2)}</span>
                </div>
              ))
            )}
          </div>
        </div>
        </div>
        )}
      </div>
    </div>
  );
}

export default App;
