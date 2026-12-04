
import { useState } from 'react';
import { ArrowLeft, CheckCircle, XCircle, AlertTriangle, FileText } from 'lucide-react';

const STATUS_STORAGE_KEY = 'dukaan-saathi:quotation-status';
const VALID_STATUSES = ['Pending', 'Approved', 'Rejected'];

function readSavedStatus() {
  try {
    const savedStatus = window.localStorage.getItem(STATUS_STORAGE_KEY);
    return VALID_STATUSES.includes(savedStatus) ? savedStatus : 'Pending';
  } catch {
    return 'Pending';
  }
}

export default function ReviewQuotation({ onBack }) {
  const [status, setStatus] = useState(readSavedStatus);

  const updateStatus = (nextStatus) => {
    setStatus(nextStatus);
    try {
      window.localStorage.setItem(STATUS_STORAGE_KEY, nextStatus);
    } catch {
      // Keep the current status usable when browser storage is unavailable.
    }
  };

  const items = [
    { name: 'Rice', quantity: '2 kg', price: 120, stock: 'Available' },
    { name: 'Cooking Oil', quantity: '1 litre', price: 150, stock: 'Available' },
    { name: 'Sugar', quantity: '3 packets', price: 90, stock: 'Low stock' },
  ];

  const total = items.reduce((sum, item) => sum + item.price, 0);

  return (
    <div style={styles.page}>
      <button style={styles.back} onClick={onBack}>
        <ArrowLeft size={18} /> Back
      </button>

      <div style={styles.heading}>
        <FileText size={28} color="#286344" />
        <div>
          <h1>Review Quotation</h1>
          <p>Check the extracted items before approving the order.</p>
        </div>
      </div>

      <div style={styles.card}>
        <h3>Customer Details</h3>
        <p><strong>Customer:</strong> Rahul</p>
        <p><strong>Request:</strong> 2 kg rice, 1 litre oil and 3 packets of sugar</p>
      </div>

      <div style={styles.card}>
        <h3>Extracted Items</h3>
        <div style={styles.tableWrapper}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th>Product</th>
                <th>Quantity</th>
                <th>Price (₹)</th>
                <th>Stock Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.name}>
                  <td>{item.name}</td>
                  <td>{item.quantity}</td>
                  <td>{item.price}</td>
                  <td style={{ color: item.stock === 'Available' ? '#26734d' : '#b7791f' }}>
                    {item.stock === 'Available' ? '✓ ' : '⚠ '}
                    {item.stock}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={styles.total}>
          <span>Estimated Total</span>
          <strong>₹{total}</strong>
        </div>

        <p style={styles.note}>
          <AlertTriangle size={17} />
          Demo data only. Final stock and prices must be verified by the backend.
        </p>
      </div>

      <div style={styles.card}>
        <h3>Shopkeeper Approval</h3>
        <p>Current Status: <strong>{status}</strong></p>

        <div style={styles.actions}>
          <button style={styles.approve} onClick={() => updateStatus('Approved')}>
            <CheckCircle size={18} /> Approve
          </button>
          <button style={styles.reject} onClick={() => updateStatus('Rejected')}>
            <XCircle size={18} /> Reject
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    maxWidth: '1000px',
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
    alignItems: 'center',
    gap: '14px',
    marginBottom: '25px',
  },
  card: {
    background: 'white',
    padding: '25px',
    borderRadius: '15px',
    marginBottom: '20px',
    boxShadow: '0 5px 25px rgba(0,0,0,0.05)',
  },
  tableWrapper: { overflowX: 'auto' },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  total: {
    display: 'flex',
    justifyContent: 'space-between',
    borderTop: '1px solid #e5ebe6',
    marginTop: '20px',
    paddingTop: '18px',
    fontSize: '19px',
  },
  note: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#9a6b21',
    background: '#fff8e8',
    padding: '12px',
    borderRadius: '8px',
    fontSize: '13px',
  },
  actions: { display: 'flex', gap: '12px', marginTop: '18px' },
  approve: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: '#286344',
    color: 'white',
    border: 'none',
    padding: '12px 20px',
    borderRadius: '8px',
    cursor: 'pointer',
  },
  reject: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: '#fff0f0',
    color: '#b42318',
    border: 'none',
    padding: '12px 20px',
    borderRadius: '8px',
    cursor: 'pointer',
  },
};
