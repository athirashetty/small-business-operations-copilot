import React, { useEffect, useState } from 'react';
import { AlertTriangle, CreditCard, MessageCircle, Plus, Wallet } from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function OwnerUdhaarPage() {
  const { shop } = useAuth();
  const { showToast } = useToast();
  const [summary, setSummary] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [modalMode, setModalMode] = useState(null); // 'credit' | 'payment' | null
  const [form, setForm] = useState({ customer_id: '', amount: '', description: '', payment_method: 'cash', due_date: '' });

  const load = async () => {
    try {
      const [sumRes, custRes] = await Promise.all([api.get('/api/udhaar/summary'), api.get('/api/customers')]);
      setSummary(sumRes);
      setCustomers(custRes.customers || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitEntry = async (e) => {
    e.preventDefault();
    try {
      const endpoint = modalMode === 'credit' ? '/api/udhaar/credit' : '/api/udhaar/payment';
      await api.post(endpoint, {
        customer_id: Number(form.customer_id),
        amount: Number(form.amount),
        description: form.description.trim(),
        payment_method: modalMode === 'credit' ? 'udhaar' : form.payment_method,
        due_date: form.due_date ? new Date(form.due_date).toISOString() : null,
      });
      showToast(`${modalMode === 'credit' ? 'Credit' : 'Payment'} recorded in verified ledger.`, 'success');
      setModalMode(null);
      setForm({ customer_id: '', amount: '', description: '', payment_method: 'cash', due_date: '' });
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const sendReminder = async (cust) => {
    try {
      const msg = `Namaste ${cust.customer_name}, gentle reminder from ${shop?.name || 'our shop'}: your pending Udhaar balance is ${money(cust.balance)}. Please settle at your convenience. Thank you!`;
      const res = await api.post('/api/whatsapp/prepare', { customer_id: cust.customer_id, message: msg });
      window.open(res.click_to_chat_url, '_blank', 'noopener,noreferrer');
      showToast(res.notice, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><Wallet size={14} /> Verified Credit & Payment Ledger</div>
          <h1>Udhaar & Payments</h1>
          <p>Balances are calculated from auditable transaction entries — never manually overwritten.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="button button-gold" onClick={() => setModalMode('credit')}>
            <Plus size={15} /> Add Udhaar Credit
          </button>
          <button className="button button-primary" onClick={() => setModalMode('payment')}>
            <CreditCard size={15} /> Record Payment
          </button>
        </div>
      </div>

      {summary && (
        <>
          <div className="mini-stat-grid">
            <div className="mini-stat"><span><Wallet size={17} /></span><small>Total Outstanding Udhaar</small><strong>{money(summary.total_outstanding)}</strong></div>
            <div className="mini-stat"><span><AlertTriangle size={17} /></span><small>Overdue Entries</small><strong>{summary.overdue.length}</strong></div>
            <div className="mini-stat"><span><CreditCard size={17} /></span><small>Ledger Entries</small><strong>{summary.transactions.length}</strong></div>
          </div>

          <div className="portal-card">
            <div className="portal-card-head">
              <div><span className="section-kicker">Customer-wise balances</span><h2>Outstanding Udhaar</h2></div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Customer</th><th>Phone</th><th>Balance</th><th>Reminder</th></tr></thead>
                <tbody>
                  {summary.customer_balances.map((c) => (
                    <tr key={c.customer_id}>
                      <td><strong>{c.customer_name}</strong></td>
                      <td>{c.phone || '—'}</td>
                      <td><strong style={{ color: c.balance > 0 ? '#9b3e33' : '#2b6a43' }}>{money(c.balance)}</strong></td>
                      <td>
                        {c.balance > 0 && (
                          <button className="button button-small button-outline" onClick={() => sendReminder(c)}>
                            <MessageCircle size={13} /> WhatsApp Reminder
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!summary.customer_balances.length && <div className="empty-state">No Udhaar balances recorded yet.</div>}
            </div>
          </div>

          <div className="portal-card">
            <div className="portal-card-head">
              <div><span className="section-kicker">Auditable history</span><h2>Transaction Ledger</h2></div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Customer</th><th>Type</th><th>Method</th><th>Description</th><th>Amount</th><th>Flag</th></tr></thead>
                <tbody>
                  {summary.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td>{tx.created_at ? new Date(tx.created_at).toLocaleDateString('en-IN') : ''}</td>
                      <td><strong>{tx.customer_name}</strong></td>
                      <td><StatusPill value={tx.tx_type} /></td>
                      <td>{tx.payment_method || '—'}</td>
                      <td>{tx.description}</td>
                      <td><strong>{money(tx.amount)}</strong></td>
                      <td>{tx.disputed ? <StatusPill value="Disputed by customer" /> : 'Verified'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!summary.transactions.length && <div className="empty-state">No transactions recorded yet.</div>}
            </div>
          </div>
        </>
      )}

      <Modal open={Boolean(modalMode)} title={modalMode === 'credit' ? 'Add Udhaar Credit' : 'Record Customer Payment'} onClose={() => setModalMode(null)} width={480}>
        <form onSubmit={submitEntry} className="ds-stack">
          <label>
            Customer *
            <select className="field" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })} required>
              <option value="">Select customer...</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name} (Bal: {money(c.udhaar_balance)})</option>)}
            </select>
          </label>
          <label>
            Amount (₹) *
            <input className="field" type="number" step="0.01" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
          </label>
          {modalMode === 'payment' && (
            <label>
              Payment Method
              <select className="field" value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </label>
          )}
          {modalMode === 'credit' && (
            <label>
              Due Date (optional)
              <input className="field" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </label>
          )}
          <label>
            Description *
            <input className="field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Monthly groceries or UPI settlement" required />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setModalMode(null)}>Cancel</button>
            <button type="submit" className="button button-primary">Confirm & Save</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
