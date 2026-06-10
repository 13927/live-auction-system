import { useState, useEffect } from 'react';
import { Layout, Menu, Table, Button, Modal, Form, Input, InputNumber, message, Tag, Space, Card, Statistic, Progress } from 'antd';
import axios from 'axios';
import { io } from 'socket.io-client';

const { Header, Content, Sider } = Layout;
const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000';

interface Product {
  id: number;
  name: string;
  description?: string;
  status: string;
}

interface Auction {
  id: number;
  productId: number;
  startPrice: number;
  minIncrement: number;
  maxPrice?: number;
  duration: number;
  status: string;
  currentPrice: number;
  totalBids: number;
}

function App() {
  const [selectedKey, setSelectedKey] = useState('dashboard');
  const [products, setProducts] = useState<Product[]>([]);
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [productModalVisible, setProductModalVisible] = useState(false);
  const [auctionModalVisible, setAuctionModalVisible] = useState(false);
  const [productForm] = Form.useForm();
  const [auctionForm] = Form.useForm();
  const [dashboardData, setDashboardData] = useState({ onlineCount: 0, totalBids: 0, currentPrice: 0, remainTime: 0 });
  const [heatData, setHeatData] = useState<number[]>(Array(10).fill(0));
  const [techMetrics, setTechMetrics] = useState({ latency: 0, lockStatus: 0, qps: 0 });
  const [operationLogs, setOperationLogs] = useState<any[]>([]);

  const fetchData = async () => {
    try {
      const [prodRes, aucRes, dashRes, heatRes, metricsRes] = await Promise.all([
        axios.get('/api/products'),
        axios.get('/api/auctions'),
        axios.get('/api/auctions/1/dashboard'),
        axios.get('/api/auctions/1/heatmap'),
        axios.get('/api/auctions/1/tech-metrics')
      ]);
      if (prodRes.data.success) setProducts(prodRes.data.data);
      if (aucRes.data.success) setAuctions(aucRes.data.data);
      if (dashRes.data.success) setDashboardData(dashRes.data.data);
      if (heatRes.data.success) setHeatData(heatRes.data.data);
      if (metricsRes.data.success) setTechMetrics(metricsRes.data.data);
    } catch (e) {
      console.log('使用演示数据');
    }
  };

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, 3000);

    try {
      const socket = io(SERVER_URL, { transports: ['websocket'] });
      socket.on('catalog_updated', () => {
        fetchData();
      });
      socket.on('system_operation_log', (log) => {
        setOperationLogs(prev => [log, ...prev].slice(0, 20));
      });
      return () => {
        clearInterval(timer);
        socket.disconnect();
      };
    } catch (e) {
      console.log('Socket连接失败，使用演示模式');
    }
  }, []);

  const handleCreateProduct = async (values: any) => {
    try {
      await axios.post('/api/products', values);
      message.success('商品创建成功');
      await fetchData();
    } catch (e) {
      message.error('商品创建失败');
    }
    setProductModalVisible(false);
    productForm.resetFields();
  };

  const handleCreateAuction = async (values: any) => {
    try {
      await axios.post('/api/auctions', values);
      message.success('竞拍活动创建成功');
      await fetchData();
    } catch (e) {
      message.error('竞拍活动创建失败');
    }
    setAuctionModalVisible(false);
    auctionForm.resetFields();
  };

  const handleStartAuction = async (id: number) => {
    try {
      await axios.post(`/api/auctions/${id}/start`);
      message.success('竞拍已启动');
      await fetchData();
    } catch (e) {
      message.error('竞拍启动失败');
    }
  };

  const handleCancelAuction = async (id: number) => {
    try {
      await axios.post(`/api/auctions/${id}/cancel`);
      message.success('竞拍已取消');
      await fetchData();
    } catch (e) {
      message.error('竞拍取消失败');
    }
  };

  const getStatusColor = (status: string) => {
    const map: Record<string, string> = {
      PENDING: 'blue',
      ONGOING: 'green',
      ENDED: 'purple',
      CANCELLED: 'red',
    };
    return map[status] || 'default';
  };

  const productColumns = [
    { title: 'ID', dataIndex: 'id', key: 'id' },
    { title: '商品名称', dataIndex: 'name', key: 'name' },
    { title: '描述', dataIndex: 'description', key: 'description' },
    { title: '状态', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={s === 'PUBLISHED' ? 'green' : 'gray'}>{s}</Tag> },
  ];

  const auctionColumns = [
    { title: 'ID', dataIndex: 'id', key: 'id' },
    { title: '商品ID', dataIndex: 'productId', key: 'productId' },
    { title: '当前价格', dataIndex: 'currentPrice', key: 'currentPrice', render: (p: number) => <span style={{ color: '#FFD700', fontWeight: 'bold' }}>¥{p.toFixed(2)}</span> },
    { title: '总出价次数', dataIndex: 'totalBids', key: 'totalBids' },
    { title: '状态', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={getStatusColor(s)}>{s}</Tag> },
    {
      title: '操作', key: 'action', render: (_: any, record: Auction) => (
        <Space>
          {record.status === 'PENDING' && <Button type="primary" size="small" onClick={() => handleStartAuction(record.id)} style={{ background: '#FE2C55', borderColor: '#FE2C55' }}>启动竞拍</Button>}
          {record.status === 'ONGOING' && <Button danger size="small" onClick={() => handleCancelAuction(record.id)}>取消竞拍</Button>}
        </Space>
      ),
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh', background: '#0A0A0A' }}>
      <Header style={{ background: '#000000', padding: '0 24px', borderBottom: '1px solid #1A1A1A' }}>
        <h2 style={{ color: '#FE2C55', margin: 0, fontWeight: 'bold' }}>🛍️ 抖音电商直播竞拍 - 管理后台</h2>
      </Header>
      <Layout>
        <Sider width={200} style={{ background: '#0A0A0A', borderRight: '1px solid #1A1A1A' }}>
          <Menu
            mode="inline"
            selectedKeys={[selectedKey]}
            onClick={({ key }) => setSelectedKey(key)}
            style={{ height: '100%', background: '#0A0A0A', borderRight: 0 }}
            theme="dark"
            items={[
              { key: 'dashboard', label: '📊 全局大盘' },
              { key: 'products', label: '📦 商品管理' },
              { key: 'auctions', label: '🎯 竞拍活动管理' },
              { key: 'tech', label: '⚙️ 技术可视化' },
            ]}
          />
        </Sider>
        <Layout style={{ padding: '24px', background: '#0A0A0A' }}>
          <Content style={{ background: 'transparent', padding: 0, margin: 0, minHeight: 280 }}>
            {selectedKey === 'dashboard' && (
              <div>
                <h3 style={{ marginBottom: 24, color: '#FFFFFF', fontSize: 24, fontWeight: 'bold' }}>📊 全局实时大盘</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16, marginBottom: 24 }}>
                  <Card style={{ background: '#121212', border: 'none', borderRadius: 20, boxShadow: '0 4px 24px rgba(0,0,0,0.4)' }}>
                    <Statistic title={<span style={{ color: '#B3B3B3' }}>当前在线人数</span>} value={dashboardData.onlineCount} valueStyle={{ color: '#25F4EE', fontSize: 36, fontWeight: 'bold' }} />
                  </Card>
                  <Card style={{ background: '#121212', border: 'none', borderRadius: 20, boxShadow: '0 4px 24px rgba(0,0,0,0.4)' }}>
                    <Statistic title={<span style={{ color: '#B3B3B3' }}>总出价次数</span>} value={dashboardData.totalBids} valueStyle={{ color: '#52c41a', fontSize: 36, fontWeight: 'bold' }} />
                  </Card>
                  <Card style={{ background: '#121212', border: 'none', borderRadius: 20, boxShadow: '0 4px 24px rgba(0,0,0,0.4)' }}>
                    <Statistic title={<span style={{ color: '#B3B3B3' }}>当前价格</span>} prefix="¥" value={dashboardData.currentPrice} valueStyle={{ color: '#FFD700', fontSize: 36, fontWeight: 'bold' }} />
                  </Card>
                  <Card style={{ background: '#121212', border: 'none', borderRadius: 20, boxShadow: '0 4px 24px rgba(0,0,0,0.4)' }}>
                    <Statistic title={<span style={{ color: '#B3B3B3' }}>剩余时间</span>} suffix="秒" value={Math.floor(dashboardData.remainTime / 1000)} valueStyle={{ color: '#FE2C55', fontSize: 36, fontWeight: 'bold' }} />
                  </Card>
                </div>

                <Card title={<span style={{ color: '#FFFFFF' }}>最近10秒出价热力图</span>} style={{ background: '#121212', border: 'none', borderRadius: 20, marginBottom: 24 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'end', height: 120 }}>
                    {heatData.map((v, i) => (
                      <div key={i} style={{ flex: 1, background: v > 5 ? '#FE2C55' : v > 2 ? '#FFD700' : '#25F4EE', height: `${Math.max(v * 15, 10)}px`, borderRadius: 8 }} />
                    ))}
                  </div>
                </Card>

                <Card title={<span style={{ color: '#FFFFFF' }}>操作日志审计</span>} style={{ background: '#121212', border: 'none', borderRadius: 20 }}>
                  {operationLogs.length === 0 ? <p className="text-gray-500">暂无操作记录</p> : operationLogs.map((log, i) => (
                    <div key={i} style={{ padding: '12px 0', borderBottom: '1px solid #1A1A1A' }}>
                      <Tag color="blue">{new Date(log.time).toLocaleTimeString()}</Tag> <span style={{ color: '#FFFFFF' }}>{log.operator}: {log.action}</span>
                    </div>
                  ))}
                </Card>
              </div>
            )}

            {selectedKey === 'products' && (
              <div>
                <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                  <h3 style={{ color: '#FFFFFF', fontSize: 24, fontWeight: 'bold' }}>📦 商品管理</h3>
                  <Button type="primary" onClick={() => setProductModalVisible(true)} style={{ background: '#FE2C55', borderColor: '#FE2C55', borderRadius: 12 }}>新增商品</Button>
                </div>
                <Table columns={productColumns} dataSource={products} rowKey="id" style={{ background: '#121212', borderRadius: 20 }} pagination={false} />
              </div>
            )}

            {selectedKey === 'auctions' && (
              <div>
                <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                  <h3 style={{ color: '#FFFFFF', fontSize: 24, fontWeight: 'bold' }}>🎯 竞拍活动管理</h3>
                  <Button type="primary" onClick={() => setAuctionModalVisible(true)} style={{ background: '#FE2C55', borderColor: '#FE2C55', borderRadius: 12 }}>创建竞拍活动</Button>
                </div>
                <Table columns={auctionColumns} dataSource={auctions} rowKey="id" style={{ background: '#121212', borderRadius: 20 }} pagination={false} />
              </div>
            )}

            {selectedKey === 'tech' && (
              <div>
                <h3 style={{ marginBottom: 24, color: '#FFFFFF', fontSize: 24, fontWeight: 'bold' }}>⚙️ 技术可视化彩蛋面板</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginBottom: 24 }}>
                  <Card style={{ background: '#121212', border: 'none', borderRadius: 20, boxShadow: '0 4px 24px rgba(0,0,0,0.4)' }}>
                    <Statistic
                      title={<span style={{ color: '#B3B3B3' }}>WebSocket往返延迟</span>}
                      value={techMetrics.latency}
                      suffix="ms"
                      valueStyle={{ color: techMetrics.latency < 50 ? '#25F4EE' : '#FE2C55', fontSize: 36, fontWeight: 'bold' }}
                      prefix={<span style={{ fontSize: 24 }}>📡</span>}
                    />
                    <Progress percent={Math.min(techMetrics.latency * 2, 100)} status={techMetrics.latency < 50 ? 'success' : 'exception'} strokeColor={techMetrics.latency < 50 ? '#25F4EE' : '#FE2C55'} />
                  </Card>
                  <Card style={{ background: '#121212', border: 'none', borderRadius: 20, boxShadow: '0 4px 24px rgba(0,0,0,0.4)' }}>
                    <Statistic
                      title={<span style={{ color: '#B3B3B3' }}>分布式锁状态</span>}
                      value={techMetrics.lockStatus === 0 ? '空闲' : '占用中'}
                      valueStyle={{ color: techMetrics.lockStatus === 0 ? '#25F4EE' : '#FFD700', fontSize: 36, fontWeight: 'bold' }}
                      prefix={<span style={{ fontSize: 24 }}>🔒</span>}
                    />
                    <div style={{ width: 48, height: 48, borderRadius: '50%', background: techMetrics.lockStatus === 0 ? '#25F4EE' : '#FFD700', margin: '16px auto', boxShadow: `0 0 20px ${techMetrics.lockStatus === 0 ? 'rgba(37, 244, 238, 0.6)' : 'rgba(255, 215, 0, 0.6)'}` }} />
                  </Card>
                  <Card style={{ background: '#121212', border: 'none', borderRadius: 20, boxShadow: '0 4px 24px rgba(0,0,0,0.4)' }}>
                    <Statistic
                      title={<span style={{ color: '#B3B3B3' }}>当前QPS</span>}
                      value={techMetrics.qps}
                      suffix="req/s"
                      valueStyle={{ color: '#1890ff', fontSize: 36, fontWeight: 'bold' }}
                      prefix={<span style={{ fontSize: 24 }}>⚡</span>}
                    />
                    <Progress percent={Math.min(techMetrics.qps / 25, 100)} strokeColor="#1890ff" />
                  </Card>
                </div>
              </div>
            )}
          </Content>
        </Layout>
      </Layout>

      <Modal title="新增商品" open={productModalVisible} onCancel={() => setProductModalVisible(false)} footer={null} style={{ background: '#121212' }}>
        <Form form={productForm} onFinish={handleCreateProduct} layout="vertical">
          <Form.Item name="name" label={<span style={{ color: '#FFFFFF' }}>商品名称</span>} rules={[{ required: true }]}>
            <Input placeholder="请输入商品名称" style={{ background: '#1A1A1A', border: 'none', color: '#FFFFFF', borderRadius: 8 }} />
          </Form.Item>
          <Form.Item name="description" label={<span style={{ color: '#FFFFFF' }}>商品描述</span>}>
            <Input.TextArea rows={3} placeholder="请输入商品描述" style={{ background: '#1A1A1A', border: 'none', color: '#FFFFFF', borderRadius: 8 }} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block style={{ background: '#FE2C55', borderColor: '#FE2C55', borderRadius: 12, height: 48, fontSize: 16, fontWeight: 'bold' }}>提交</Button>
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="创建竞拍活动" open={auctionModalVisible} onCancel={() => setAuctionModalVisible(false)} footer={null} style={{ background: '#121212' }}>
        <Form form={auctionForm} onFinish={handleCreateAuction} layout="vertical">
          <Form.Item name="productId" label={<span style={{ color: '#FFFFFF' }}>关联商品ID</span>} rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%', background: '#1A1A1A', border: 'none', color: '#FFFFFF', borderRadius: 8 }} placeholder="请输入商品ID" />
          </Form.Item>
          <Form.Item name="startPrice" label={<span style={{ color: '#FFFFFF' }}>起拍价</span>} initialValue={0}>
            <InputNumber style={{ width: '100%', background: '#1A1A1A', border: 'none', color: '#FFFFFF', borderRadius: 8 }} placeholder="起拍价" />
          </Form.Item>
          <Form.Item name="minIncrement" label={<span style={{ color: '#FFFFFF' }}>最低加价幅度</span>} initialValue={1}>
            <InputNumber style={{ width: '100%', background: '#1A1A1A', border: 'none', color: '#FFFFFF', borderRadius: 8 }} placeholder="最低加价幅度" />
          </Form.Item>
          <Form.Item name="maxPrice" label={<span style={{ color: '#FFFFFF' }}>封顶价</span>}>
            <InputNumber style={{ width: '100%', background: '#1A1A1A', border: 'none', color: '#FFFFFF', borderRadius: 8 }} placeholder="封顶价（可选）" />
          </Form.Item>
          <Form.Item name="duration" label={<span style={{ color: '#FFFFFF' }}>竞拍时长（秒）</span>} initialValue={300}>
            <InputNumber style={{ width: '100%', background: '#1A1A1A', border: 'none', color: '#FFFFFF', borderRadius: 8 }} placeholder="竞拍时长" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block style={{ background: '#FE2C55', borderColor: '#FE2C55', borderRadius: 12, height: 48, fontSize: 16, fontWeight: 'bold' }}>提交</Button>
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}

export default App;
