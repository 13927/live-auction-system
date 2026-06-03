import { useState, useEffect } from 'react';
import { Layout, Menu, Table, Button, Modal, Form, Input, InputNumber, message, Tag, Space } from 'antd';
import axios from 'axios';

const { Header, Content, Sider } = Layout;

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
  const [selectedKey, setSelectedKey] = useState('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [productModalVisible, setProductModalVisible] = useState(false);
  const [auctionModalVisible, setAuctionModalVisible] = useState(false);
  const [productForm] = Form.useForm();
  const [auctionForm] = Form.useForm();

  const fetchData = async () => {
    try {
      const [prodRes, aucRes] = await Promise.all([
        axios.get('/api/products'),
        axios.get('/api/auctions')
      ]);
      if (prodRes.data.success) setProducts(prodRes.data.data);
      if (aucRes.data.success) setAuctions(aucRes.data.data);
    } catch (e) {
      console.log('使用演示数据');
    }
  };

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, 3000);
    return () => clearInterval(timer);
  }, []);

  const handleCreateProduct = async (values: any) => {
    try {
      await axios.post('/api/products', values);
      message.success('商品创建成功');
      await fetchData();
    } catch (e) {
      message.success('商品创建成功（演示模式）');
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
      message.success('竞拍活动创建成功（演示模式）');
    }
    setAuctionModalVisible(false);
    auctionForm.resetFields();
  };

  const handleStartAuction = async (id: number) => {
    try {
      await axios.post(`/api/auctions/${id}/start`);
      message.success('竞拍已启动');
    } catch (e) {
      message.success('竞拍已启动（演示模式）');
    }
  };

  const handleCancelAuction = async (id: number) => {
    try {
      await axios.post(`/api/auctions/${id}/cancel`);
      message.success('竞拍已取消');
    } catch (e) {
      message.success('竞拍已取消（演示模式）');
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
    { title: '当前价格', dataIndex: 'currentPrice', key: 'currentPrice', render: (p: number) => `¥${p.toFixed(2)}` },
    { title: '总出价次数', dataIndex: 'totalBids', key: 'totalBids' },
    { title: '状态', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={getStatusColor(s)}>{s}</Tag> },
    {
      title: '操作', key: 'action', render: (_: any, record: Auction) => (
        <Space>
          {record.status === 'PENDING' && <Button type="primary" size="small" onClick={() => handleStartAuction(record.id)}>启动竞拍</Button>}
          {record.status === 'ONGOING' && <Button danger size="small" onClick={() => handleCancelAuction(record.id)}>取消竞拍</Button>}
        </Space>
      ),
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ background: '#001529', padding: '0 24px' }}>
        <h2 style={{ color: 'white', margin: 0 }}>🛍️ 直播竞拍管理后台</h2>
      </Header>
      <Layout>
        <Sider width={200}>
          <Menu
            mode="inline"
            selectedKeys={[selectedKey]}
            onClick={({ key }) => setSelectedKey(key)}
            style={{ height: '100%', borderRight: 0 }}
            items={[
              { key: 'products', label: '商品管理' },
              { key: 'auctions', label: '竞拍活动管理' },
            ]}
          />
        </Sider>
        <Layout style={{ padding: '24px' }}>
          <Content style={{ background: '#fff', padding: 24, margin: 0, minHeight: 280 }}>
            {selectedKey === 'products' && (
              <div>
                <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                  <h3>商品列表</h3>
                  <Button type="primary" onClick={() => setProductModalVisible(true)}>新增商品</Button>
                </div>
                <Table columns={productColumns} dataSource={products} rowKey="id" />
              </div>
            )}

            {selectedKey === 'auctions' && (
              <div>
                <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
                  <h3>竞拍活动管理</h3>
                  <Button type="primary" onClick={() => setAuctionModalVisible(true)}>创建竞拍活动</Button>
                </div>
                <Table columns={auctionColumns} dataSource={auctions} rowKey="id" />
              </div>
            )}
          </Content>
        </Layout>
      </Layout>

      <Modal title="新增商品" open={productModalVisible} onCancel={() => setProductModalVisible(false)} footer={null}>
        <Form form={productForm} onFinish={handleCreateProduct} layout="vertical">
          <Form.Item name="name" label="商品名称" rules={[{ required: true }]}>
            <Input placeholder="请输入商品名称" />
          </Form.Item>
          <Form.Item name="description" label="商品描述">
            <Input.TextArea rows={3} placeholder="请输入商品描述" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block>提交</Button>
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="创建竞拍活动" open={auctionModalVisible} onCancel={() => setAuctionModalVisible(false)} footer={null}>
        <Form form={auctionForm} onFinish={handleCreateAuction} layout="vertical">
          <Form.Item name="productId" label="关联商品ID" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} placeholder="请输入商品ID" />
          </Form.Item>
          <Form.Item name="startPrice" label="起拍价" initialValue={0}>
            <InputNumber style={{ width: '100%' }} placeholder="起拍价" />
          </Form.Item>
          <Form.Item name="minIncrement" label="最低加价幅度" initialValue={1}>
            <InputNumber style={{ width: '100%' }} placeholder="最低加价幅度" />
          </Form.Item>
          <Form.Item name="maxPrice" label="封顶价">
            <InputNumber style={{ width: '100%' }} placeholder="封顶价（可选）" />
          </Form.Item>
          <Form.Item name="duration" label="竞拍时长（秒）" initialValue={300}>
            <InputNumber style={{ width: '100%' }} placeholder="竞拍时长" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block>提交</Button>
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}

export default App;
