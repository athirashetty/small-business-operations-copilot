import { useState } from 'react';
import { ArrowLeft, History, Search } from 'lucide-react';

export const orders = [
  { id: 'ORD001', customer: 'Rahul', items: 'Rice, Cooking Oil', total: 270, date: '04 Dec 2026', status: 'Approved' },
  { id: 'ORD002', customer: 'Priya', items: 'Sugar, Milk', total: 120, date: '04 Dec 2026', status: 'Pending' },
  { id: 'ORD003', customer: 'Ananya', items: 'Wheat Flour, Biscuits', total: 150, date: '03 Dec 2026', status: 'Completed' },
  { id: 'ORD004', customer: 'Kiran', items: 'Rice, Sugar', total: 165, date: '03 Dec 2026', status: 'Rejected' },
];

const statusClass = { Approved: 'tag-green', Pending: 'tag-yellow', Completed: 'tag', Rejected: 'tag-orange' };

export default function OrderHistory({ onBack }) {
  const [search, setSearch] = useState('');
  const filteredOrders = orders.filter((order) => `${order.id} ${order.customer}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <button className="back-link" onClick={onBack}><ArrowLeft size={17} /> Back to dashboard</button>
      <div className="page-heading"><div><div className="eyebrow"><History size={15} /> The day, at a glance</div><h1>Order history</h1><p>Every basket has a story. Find an order or see how things are going.</p></div><span className="tag tag-yellow">{orders.length} sample orders</span></div>
      <div className="inventory-top"><span className="tag">Recent orders</span><label className="search-field"><Search size={18} /><input aria-label="Search by order ID or customer" placeholder="Search ID or customer..." value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
      <section className="panel table-panel" style={{ padding: 22 }}>
        <div className="panel-head"><div><div className="section-kicker">Your recent customers</div><h2>Orders at a glance</h2></div><span className="tag tag-green">{filteredOrders.length} found</span></div>
        <div className="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Amount</th><th>Date</th><th>Status</th></tr></thead><tbody>
          {filteredOrders.map((order) => <tr key={order.id}><td><span className="order-id">{order.id}</span></td><td><strong>{order.customer}</strong></td><td>{order.items}</td><td><strong>₹{order.total}</strong></td><td>{order.date}</td><td><span className={`tag ${statusClass[order.status]}`}>{order.status}</span></td></tr>)}
        </tbody></table>{filteredOrders.length === 0 && <div className="empty-state">No orders found. Try an order ID or another customer name.</div>}</div>
      </section>
      <p style={{ marginTop: 17, color: '#756e79', fontSize: 12 }}>Sample order history for demonstration. Actual orders will be loaded from the backend.</p>
    </>
  );
}
