import React, { useEffect, useState } from 'react';
import { Check, Link2, MessageCircle, PackageCheck, Plus, Sparkles, Truck } from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function OwnerSuppliersPage() {
  const { showToast } = useToast();
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', notes: '' });
  const [linkModal, setLinkModal] = useState(null);
  const [linkForm, setLinkForm] = useState({ product_id: '', purchase_price: '', lead_time_days: '2' });

  const load = async () => {
    try {
      const [sRes, pRes] = await Promise.all([api.get('/api/suppliers'), api.get('/api/products')]);
      setSuppliers(sRes.suppliers || []);
      setProducts(pRes.products || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createSupplier = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/suppliers', form);
      showToast('Supplier added.', 'success');
      setShowAdd(false);
      setForm({ name: '', phone: '', email: '', address: '', notes: '' });
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const linkProduct = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/api/suppliers/${linkModal.id}/products`, {
        product_id: Number(linkForm.product_id),
        purchase_price: Number(linkForm.purchase_price),
        lead_time_days: Number(linkForm.lead_time_days || 2),
      });
      showToast('Product mapped to supplier.', 'success');
      setLinkModal(null);
      setLinkForm({ product_id: '', purchase_price: '', lead_time_days: '2' });
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><Truck size={14} /> Wholesalers & Distributors</div>
          <h1>Suppliers</h1>
          <p>Store supplier contacts, map product purchase prices, and track lead times.</p>
        </div>
        <button className="button button-primary" onClick={() => setShowAdd(true)}>
          <Plus size={16} /> Add Supplier
        </button>
      </div>

      <div className="portal-card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Supplier</th><th>Phone</th><th>Mapped Products</th><th>Actions</th></tr></thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.name}</strong><div style={{ fontSize: 10, color: 'var(--muted)' }}>{s.address || ''}</div></td>
                  <td>{s.phone || '—'}</td>
                  <td>
                    {s.products.length ? s.products.map((p) => `${p.product_name} (${money(p.purchase_price)})`).join(', ') : 'None mapped'}
                  </td>
                  <td>
                    <button className="button button-small button-outline" onClick={() => setLinkModal(s)}>
                      <Link2 size={13} /> Map Product
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!suppliers.length && <div className="empty-state">No suppliers added yet.</div>}
        </div>
      </div>

      <Modal open={showAdd} title="Add Supplier" onClose={() => setShowAdd(false)}>
        <form onSubmit={createSupplier} className="ds-stack">
          <label>Supplier Name *<input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Phone<input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Email<input className="field" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Address<input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setShowAdd(false)}>Cancel</button>
            <button type="submit" className="button button-primary">Save Supplier</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(linkModal)} title={`Map Product to ${linkModal?.name || ''}`} onClose={() => setLinkModal(null)} width={440}>
        <form onSubmit={linkProduct} className="ds-stack">
          <label>
            Product *
            <select className="field" value={linkForm.product_id} onChange={(e) => setLinkForm({ ...linkForm, product_id: e.target.value })} required>
              <option value="">Select product...</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>)}
            </select>
          </label>
          <label>
            Supplier Purchase Price (₹) *
            <input className="field" type="number" step="0.01" min="0" value={linkForm.purchase_price} onChange={(e) => setLinkForm({ ...linkForm, purchase_price: e.target.value })} required />
          </label>
          <label>
            Lead Time (days)
            <input className="field" type="number" min="0" value={linkForm.lead_time_days} onChange={(e) => setLinkForm({ ...linkForm, lead_time_days: e.target.value })} />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setLinkModal(null)}>Cancel</button>
            <button type="submit" className="button button-primary">Save Link</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function OwnerPurchaseOrdersPage() {
  const { shop } = useAuth();
  const { showToast } = useToast();
  const [pos, setPos] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [recs, setRecs] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ product_id: '', product_name: '', quantity_ordered: 10, unit: 'kg', unit_price: 0 }]);

  const load = async () => {
    try {
      const [poRes, supRes, prodRes, insRes] = await Promise.all([
        api.get('/api/purchase-orders'),
        api.get('/api/suppliers'),
        api.get('/api/products'),
        api.get('/api/ai/insights'),
      ]);
      setPos(poRes.purchase_orders || []);
      setSuppliers(supRes.suppliers || []);
      setProducts(prodRes.products || []);
      setRecs(insRes.supplier_recommendations || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const draftFromRec = (r) => {
    setSupplierId(r.recommended_supplier ? String(r.recommended_supplier.supplier_id) : (suppliers[0]?.id ? String(suppliers[0].id) : ''));
    setItems([{
      product_id: r.product_id,
      product_name: r.product_name,
      quantity_ordered: r.suggested_reorder_qty,
      unit: r.unit,
      unit_price: r.recommended_supplier?.purchase_price ?? 0,
    }]);
    setNotes('AI restock recommendation');
    setShowCreate(true);
  };

  const createPO = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/purchase-orders', {
        supplier_id: Number(supplierId),
        notes: notes.trim() || null,
        items: items.map((it) => ({
          product_id: it.product_id ? Number(it.product_id) : null,
          product_name: it.product_name,
          quantity_ordered: Number(it.quantity_ordered),
          unit: it.unit,
          unit_price: Number(it.unit_price),
        })),
      });
      showToast('Purchase order created (pending your approval).', 'success');
      setShowCreate(false);
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const changeStatus = async (po, status) => {
    try {
      await api.patch(`/api/purchase-orders/${po.id}/status`, { status });
      showToast(`PO ${po.po_number} marked ${status}.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const receiveAll = async (po) => {
    try {
      const remaining = po.items
        .map((it) => ({ item_id: it.id, quantity_received: Math.max(0, it.quantity_ordered - it.quantity_received) }))
        .filter((x) => x.quantity_received > 0);
      await api.post(`/api/purchase-orders/${po.id}/receive`, { items: remaining });
      showToast(`Stock received for ${po.po_number} and inventory updated.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const sendWhatsApp = async (po) => {
    const sup = suppliers.find((s) => s.id === po.supplier_id);
    const linesText = po.items.map((it) => `- ${it.product_name}: ${it.quantity_ordered} ${it.unit}`).join('\n');
    const msg = `Hello ${po.supplier_name}, Purchase Order ${po.po_number} from ${shop?.name || 'our shop'}:\n${linesText}\nTotal Estimate: ${money(po.total)}`;
    try {
      const res = await api.post('/api/whatsapp/prepare', { phone: sup?.phone || undefined, message: msg });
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
          <div className="eyebrow"><PackageCheck size={14} /> Smart Restocking & Receiving</div>
          <h1>Purchase Orders</h1>
          <p>Review AI restock suggestions, approve supplier orders, and receive stock into inventory.</p>
        </div>
        <button className="button button-primary" onClick={() => setShowCreate(true)} disabled={!suppliers.length}>
          <Plus size={16} /> Create Purchase Order
        </button>
      </div>

      {recs.length > 0 && (
        <div className="portal-card">
          <div className="portal-card-head">
            <div><span className="section-kicker"><Sparkles size={12} /> AI Smart Supplier Ordering</span><h2>Recommended Restocks</h2></div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>Current</th><th>Suggested Qty</th><th>Suggested Supplier</th><th>Action</th></tr></thead>
              <tbody>
                {recs.map((r) => (
                  <tr key={r.product_id}>
                    <td><strong>{r.product_name}</strong></td>
                    <td>{r.current_stock} {r.unit}</td>
                    <td><strong>{r.suggested_reorder_qty} {r.unit}</strong></td>
                    <td>{r.recommended_supplier ? `${r.recommended_supplier.supplier_name} (${money(r.recommended_supplier.purchase_price)})` : 'No supplier mapped'}</td>
                    <td>
                      <button className="button button-small button-gold" onClick={() => draftFromRec(r)} disabled={!suppliers.length}>
                        Draft PO
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="portal-card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>PO #</th><th>Supplier</th><th>Items</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {pos.map((po) => (
                <tr key={po.id}>
                  <td><span className="order-id">{po.po_number}</span></td>
                  <td><strong>{po.supplier_name}</strong></td>
                  <td>{po.items.map((it) => `${it.quantity_ordered} ${it.unit} ${it.product_name}`).join(', ')}</td>
                  <td><strong>{money(po.total)}</strong></td>
                  <td><StatusPill value={po.status} /></td>
                  <td>
                    <div className="row-actions" style={{ flexWrap: 'wrap' }}>
                      {po.status === 'pending_approval' && (
                        <button className="button button-small button-primary" onClick={() => changeStatus(po, 'approved')}><Check size={12} /> Approve</button>
                      )}
                      {po.status === 'approved' && (
                        <button className="button button-small button-outline" onClick={() => changeStatus(po, 'sent')}>Mark Sent</button>
                      )}
                      {['approved', 'sent', 'partially_received'].includes(po.status) && (
                        <button className="button button-small button-gold" onClick={() => receiveAll(po)}>Receive Stock</button>
                      )}
                      <button className="button button-small button-outline" onClick={() => sendWhatsApp(po)}>
                        <MessageCircle size={12} /> WhatsApp
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!pos.length && <div className="empty-state">No purchase orders yet. Add a supplier first, then create a PO.</div>}
        </div>
      </div>

      <Modal open={showCreate} title="New Purchase Order" onClose={() => setShowCreate(false)} width={680}>
        <form onSubmit={createPO} className="ds-stack">
          <label>
            Supplier *
            <select className="field" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
              <option value="">Select supplier...</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          {items.map((it, idx) => (
            <div key={idx} className="ds-extract-row" style={{ gridTemplateColumns: '1.5fr 1fr 0.8fr 1fr' }}>
              <select
                className="field"
                value={it.product_id}
                onChange={(e) => {
                  const p = products.find((x) => String(x.id) === e.target.value);
                  setItems(items.map((x, i) => (i === idx && p ? { ...x, product_id: p.id, product_name: p.name, unit: p.unit, unit_price: p.cost_price ?? p.unit_price } : x)));
                }}
                required
              >
                <option value="">Product...</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="field" type="number" step="any" min="0.1" value={it.quantity_ordered} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, quantity_ordered: e.target.value } : x)))} required />
              <input className="field" value={it.unit} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))} required />
              <input className="field" type="number" step="0.01" min="0" value={it.unit_price} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, unit_price: e.target.value } : x)))} required />
            </div>
          ))}
          <label>Notes<input className="field" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="button button-primary">Create PO</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
