import React, { useEffect, useState } from 'react';
import { Eye, Plus, Search, Users } from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import { api } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function OwnerCustomersPage() {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', notes: '' });
  const [detail, setDetail] = useState(null);

  const load = async () => {
    try {
      const res = await api.get(`/api/customers?search=${encodeURIComponent(search)}`);
      setCustomers(res.customers || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createCustomer = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/customers', form);
      showToast('Customer added.', 'success');
      setShowAdd(false);
      setForm({ name: '', phone: '', email: '', address: '', notes: '' });
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openDetail = async (id) => {
    try {
      const res = await api.get(`/api/customers/${id}`);
      setDetail(res);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const filtered = customers.filter((c) => !search.trim() || `${c.name} ${c.phone || ''} ${c.email || ''}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><Users size={14} /> Customer Directory</div>
          <h1>Customers</h1>
          <p>View registered & walk-in customers, purchase history, and verified Udhaar balances.</p>
        </div>
        <button className="button button-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} /> Add Customer
        </button>
      </div>

      <div className="inventory-top">
        <span className="tag">{filtered.length} customers</span>
        <label className="search-field">
          <Search size={17} />
          <input placeholder="Search by name, phone or email..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      <div className="portal-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Account</th>
                <th>Orders</th>
                <th>Udhaar Balance</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td>{c.phone || '—'}</td>
                  <td><StatusPill value={c.is_registered ? 'Portal User' : 'Offline'} /></td>
                  <td>{c.order_count}</td>
                  <td><strong style={{ color: c.udhaar_balance > 0 ? '#9b3e33' : '#2b6a43' }}>{money(c.udhaar_balance)}</strong></td>
                  <td>
                    <button className="button button-small button-outline" onClick={() => openDetail(c.id)}>
                      <Eye size={13} /> Profile
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <div className="empty-state">No customers yet. Add one manually or share your Shop Code with customers.</div>}
        </div>
      </div>

      <Modal open={showAdd} title="Add Customer" onClose={() => setShowAdd(false)}>
        <form onSubmit={createCustomer} className="ds-stack">
          <label>Name *<input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Phone<input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Email<input className="field" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Address<input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
          <label>Notes<input className="field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setShowAdd(false)}>Cancel</button>
            <button type="submit" className="button button-primary">Save Customer</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} title={detail?.customer?.name || 'Customer Profile'} onClose={() => setDetail(null)} width={720}>
        {detail && (
          <div className="ds-stack">
            <div className="mini-stat-grid">
              <div className="mini-stat"><span><Users size={16} /></span><small>Phone</small><strong>{detail.customer.phone || '—'}</strong></div>
              <div className="mini-stat"><span><Users size={16} /></span><small>Orders</small><strong>{detail.orders.length}</strong></div>
              <div className="mini-stat"><span><Users size={16} /></span><small>Udhaar Balance</small><strong>{money(detail.customer.udhaar_balance)}</strong></div>
            </div>
            <h3>Recent Orders</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Order #</th><th>Status</th><th>Total</th><th>Date</th></tr></thead>
                <tbody>
                  {detail.orders.map((o) => (
                    <tr key={o.id}>
                      <td>{o.order_number}</td>
                      <td><StatusPill value={o.status} /></td>
                      <td>{money(o.total)}</td>
                      <td>{o.created_at ? new Date(o.created_at).toLocaleDateString('en-IN') : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!detail.orders.length && <div className="empty-state">No orders yet.</div>}
            </div>
            <h3>Udhaar Ledger</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Type</th><th>Amount</th><th>Description</th><th>Date</th></tr></thead>
                <tbody>
                  {detail.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td><StatusPill value={tx.tx_type} /></td>
                      <td>{money(tx.amount)}</td>
                      <td>{tx.description}</td>
                      <td>{tx.created_at ? new Date(tx.created_at).toLocaleDateString('en-IN') : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!detail.transactions.length && <div className="empty-state">No ledger entries yet.</div>}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
