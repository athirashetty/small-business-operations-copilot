
import { useState } from 'react';
import { ArrowLeft, History, Search } from 'lucide-react';

export default function OrderHistory({ onBack }) {
  const [search, setSearch] = useState('');

  const orders = [
    { id: 'ORD001', customer: 'Rahul', items: 'Rice, Cooking Oil', total: 270, date: '04 Dec 2026', status: 'Approved' },
    { id: 'ORD002', customer: 'Priya', items: 'Sugar, Milk', total: 120, date: '04 Dec 2026', status: 'Pending' },
    { id: 'ORD003', customer: 'Ananya', items: 'Wheat Flour, Biscuits', total: 150, date: '03 Dec 2026', status: 'Completed' },
    { id: 'ORD004', customer: 'Kiran', items: 'Rice, Sugar', total: 165, date: '03 Dec 2026', status: 'Rejected' },
  ];

  const filteredOrders = orders.filter((order) =>
    `${order.id} ${order.customer}`.toLowerCase().includes(search.toLowerCase())
  );

  const statusColors = {
    Approved: { background: '#e6f5eb', color: '#26734d' },
    Pending: { background: '#fff5df', color: '#a66313' },
    Completed: { background: '#e8efff', color: '#365caa' },
    Rejected: { background: '#fff0f0', color: '#b42318' },
  };

  return (
    <div style={styles.page}>
      <button style={styles.back} onClick={onBack}>
        <ArrowLeft size={18} /> Back
      </button>

      <div style={styles.heading}>
        <div>
          <h1>Order History</h1>
          <p>View and track your shop's customer orders.</p>
        </div>
        <History size={32} color="#286344" />
      </div>

      <div style={styles.card}>
        <div style={styles.search}>
          <Search size={18} color="#718078" />
          <input
            placeholder="Search by order ID or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={styles.searchInput}
          />
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td><strong>{order.id}</strong></td>
                  <td>{order.customer}</td>
                  <td>{order.items}</td>
                  <td>₹{order.total}</td>
                  <td>{order.date}</td>
                  <td>
                    <span style={{
                      ...styles.status,
                      ...statusColors[order.status],
                    }}>
                      {order.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredOrders.length === 0 && (
            <p style={{ textAlign: 'center', padding: '25px' }}>
              No orders found.
            </p>
          )}
        </div>
      </div>

      <p style={styles.note}>
        Sample order history for demonstration. Actual orders will be loaded from the backend.
      </p>
    </div>
  );
}

const styles = {
  page: {
    maxWidth: '1100px',
    margin: '0 auto',
    padding: '35px 24px',
    color: '#263c31',
  },
  back: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    border: 'none',
    background: 'transparent',
    color: '#42634e',
    cursor: 'pointer',
    marginBottom: '20px',
  },
  heading: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '25px',
  },
  card: {
    background: 'white',
    padding: '22px',
    borderRadius: '15px',
    boxShadow: '0 5px 25px rgba(0,0,0,0.05)',
  },
  search: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    border: '1px solid #dce5de',
    borderRadius: '9px',
    padding: '11px',
    marginBottom: '20px',
    maxWidth: '380px',
  },
  searchInput: {
    border: 'none',
    outline: 'none',
    width: '100%',
    fontSize: '14px',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  status: {
    padding: '6px 10px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: '600',
  },
  note: {
    color: '#849189',
    fontSize: '13px',
    marginTop: '18px',
  },
};
