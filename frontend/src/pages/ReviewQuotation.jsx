import { useState } from 'react';
import { AlertTriangle, ArrowLeft, BadgeCheck, CheckCircle, FileText, PackageCheck, XCircle } from 'lucide-react';

const STATUS_STORAGE_KEY = 'dukaan-saathi:quotation-status';
const VALID_STATUSES = ['Pending', 'Approved', 'Rejected'];
const items = [
  { name: 'Rice', quantity: '2 kg', price: 120, stock: 'Available' },
  { name: 'Cooking Oil', quantity: '1 litre', price: 150, stock: 'Available' },
  { name: 'Sugar', quantity: '3 packets', price: 90, stock: 'Low stock' },
];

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
    try { window.localStorage.setItem(STATUS_STORAGE_KEY, nextStatus); } catch { /* Keep this session usable when storage is unavailable. */ }
  };
  const total = items.reduce((sum, item) => sum + item.price, 0);

  return (
    <>
      <button className="back-link" onClick={onBack}><ArrowLeft size={17} /> Back to dashboard</button>
      <div className="page-heading"><div><div className="eyebrow"><FileText size={15} /> Ready for your call</div><h1>Review quotation</h1><p>Check the items and estimated total before deciding.</p></div><span className={`tag ${status === 'Approved' ? 'tag-green' : status === 'Rejected' ? 'tag-orange' : 'tag-yellow'}`}><BadgeCheck size={14} /> {status}</span></div>
      <div className="quotation-grid">
        <div>
          <section className="panel" style={{ padding: 22 }}>
            <div className="panel-head"><div><div className="section-kicker">Customer snapshot</div><h2>Who’s this for?</h2></div><span className="tag">Draft quote</span></div>
            <div className="customer-strip"><div><span>Customer</span><strong>Rahul</strong></div><div><span>Request</span><strong>2 kg rice, 1 litre oil and 3 packets of sugar</strong></div></div>
          </section>
          <section className="panel table-panel" style={{ padding: 22, marginTop: 18 }}>
            <div className="panel-head"><div><div className="section-kicker">Double-check the basket</div><h2>Requested items</h2></div><span className="tag tag-yellow">{items.length} items</span></div>
            <div className="table-wrap"><table><thead><tr><th>Product</th><th>Quantity</th><th>Price</th><th>Stock check</th></tr></thead><tbody>{items.map((item, index) => <tr key={item.name}><td><div className="product-cell"><span className={`product-thumb ${index === 1 ? 'orange' : index === 2 ? 'yellow' : ''}`}><PackageCheck size={17} /></span><strong>{item.name}</strong></div></td><td>{item.quantity}</td><td><strong>₹{item.price}</strong></td><td><span className={`tag ${item.stock === 'Available' ? 'tag-green' : 'tag-orange'}`}>{item.stock === 'Available' ? '✓ Available' : '⚠ Low stock'}</span></td></tr>)}</tbody></table></div>
            <div className="warning-box"><AlertTriangle size={17} /><span>Demo data only. Final stock and prices must be verified by the backend.</span></div>
          </section>
        </div>
        <aside className="panel quotation-side">
          <div className="section-kicker">Your decision</div><h2 style={{ margin: '7px 0 0', fontSize: 23 }}>Order summary</h2>
          <div className="total-row"><span>Estimated total</span><strong>₹{total}</strong></div>
          <div className="approval-status" role="status">Current status: {status}</div>
          <div className="approval-actions">
            <button className="button button-primary" onClick={() => updateStatus('Approved')}><CheckCircle size={18} /> Approve quotation</button>
            <button className="button button-danger" onClick={() => updateStatus('Rejected')}><XCircle size={18} /> Reject quotation</button>
          </div>
          <p style={{ margin: '15px 0 0', color: '#625c68', fontSize: 11, lineHeight: 1.5 }}>Your choice is saved in this browser and stays after refresh.</p>
        </aside>
      </div>
    </>
  );
}
