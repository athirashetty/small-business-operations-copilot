import React, { useEffect, useState } from 'react';
import { AlertTriangle, Boxes, History, Package, Plus, Search, Sparkles, Trash2, Edit3, ArrowUpDown } from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import { api } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const BLANK_FORM = {
  name: '',
  category: 'Grains',
  unit: 'kg',
  selling_price: '',
  cost_price: '',
  stock: '0',
  low_stock_threshold: '5',
  aliases: '',
  image_url: '',
};

export default function OwnerInventoryPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [stockFilter, setStockFilter] = useState('all');
  const [sort, setSort] = useState('name');
  const [loading, setLoading] = useState(true);

  const [editModal, setEditModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(BLANK_FORM);

  const [stockModal, setStockModal] = useState(null);
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('restock');
  const [txNotes, setTxNotes] = useState('');

  const [historyModal, setHistoryModal] = useState(null);
  const [transactions, setTransactions] = useState([]);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, category: category === 'All' ? '' : category, stock_filter: stockFilter, sort });
      const res = await api.get(`/api/products?${qs.toString()}`);
      setProducts(res.products || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [stockFilter, sort]);

  const categories = ['All', ...new Set(products.map((p) => p.category))];

  const openAdd = () => {
    setEditingId(null);
    setForm(BLANK_FORM);
    setEditModal(true);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      category: p.category,
      unit: p.unit,
      selling_price: String(p.unit_price),
      cost_price: p.cost_price != null ? String(p.cost_price) : '',
      stock: String(p.stock),
      low_stock_threshold: String(p.low_stock_threshold),
      aliases: (p.aliases || []).join(', '),
      image_url: p.image_url || '',
    });
    setEditModal(true);
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    const payload = {
      name: form.name.trim(),
      category: form.category.trim(),
      unit: form.unit.trim(),
      selling_price: Number(form.selling_price),
      cost_price: form.cost_price !== '' ? Number(form.cost_price) : null,
      low_stock_threshold: Number(form.low_stock_threshold || 5),
      aliases: form.aliases.split(',').map((s) => s.trim()).filter(Boolean),
      image_url: form.image_url.trim() || null,
    };
    try {
      if (editingId) {
        await api.patch(`/api/products/${editingId}`, payload);
        showToast('Product updated.', 'success');
      } else {
        await api.post('/api/products', { ...payload, stock: Number(form.stock || 0) });
        showToast('Product added to catalog.', 'success');
      }
      setEditModal(false);
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteProduct = async (p) => {
    if (!window.confirm(`Remove "${p.name}" from active catalog?`)) return;
    try {
      await api.delete(`/api/products/${p.id}`);
      showToast(`${p.name} removed.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const submitStockAdjust = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/api/products/${stockModal.id}/adjust-stock`, {
        delta: Number(delta),
        reason,
        notes: txNotes.trim() || null,
      });
      showToast(`Stock updated for ${stockModal.name}.`, 'success');
      setStockModal(null);
      setDelta('');
      setTxNotes('');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openHistory = async (p) => {
    setHistoryModal(p);
    try {
      const res = await api.get(`/api/products/${p.id}/transactions`);
      setTransactions(res.transactions || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const seedStarter = async () => {
    try {
      const res = await api.post('/api/products/seed-starter');
      showToast(res.message, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const visible = products.filter((p) => {
    const matchesSearch = !search.trim() || p.name.toLowerCase().includes(search.toLowerCase()) || p.category.toLowerCase().includes(search.toLowerCase());
    const matchesCat = category === 'All' || p.category === category;
    return matchesSearch && matchesCat;
  });

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><Boxes size={14} /> Catalog & Stock Control</div>
          <h1>Products & Inventory</h1>
          <p>Manage selling/cost prices, units, aliases for AI matching, and stock movement history.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="button button-outline" onClick={seedStarter}>
            <Sparkles size={15} /> Load Starter Kirana Items
          </button>
          <button className="button button-primary" onClick={openAdd}>
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      <div className="inventory-top">
        <div className="inventory-summary">
          <select className="field" style={{ width: 'auto' }} value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select className="field" style={{ width: 'auto' }} value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
            <option value="all">All stock levels</option>
            <option value="low">Low stock only</option>
            <option value="out">Out of stock</option>
          </select>
          <select className="field" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="name">Sort: Name</option>
            <option value="stock_asc">Sort: Lowest stock</option>
            <option value="price_desc">Sort: Highest price</option>
          </select>
        </div>
        <label className="search-field">
          <Search size={17} />
          <input placeholder="Search product or alias..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      <section className="portal-card">
        {loading ? (
          <div className="empty-state">Loading inventory...</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>On Hand</th>
                  <th>Selling Price</th>
                  <th>Cost Price</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p, idx) => (
                  <tr key={p.id}>
                    <td>
                      <div className="product-cell">
                        <span className={`product-thumb ${idx % 3 === 1 ? 'orange' : idx % 3 === 2 ? 'yellow' : ''}`}>
                          <Package size={17} />
                        </span>
                        <div>
                          <strong>{p.name}</strong>
                          {p.aliases?.length > 0 && (
                            <div style={{ fontSize: 10, color: 'var(--muted)' }}>Aliases: {p.aliases.join(', ')}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>{p.category}</td>
                    <td><strong>{p.stock}</strong> {p.unit}</td>
                    <td><strong>{money(p.unit_price)}</strong> / {p.unit}</td>
                    <td>{p.cost_price != null ? money(p.cost_price) : '—'}</td>
                    <td>
                      <StatusPill value={p.is_out_of_stock ? 'Out of stock' : p.is_low_stock ? 'Low stock' : 'Available'} />
                    </td>
                    <td>
                      <div className="row-actions">
                        <button className="button button-small button-outline" onClick={() => setStockModal(p)} title="Adjust stock">
                          <ArrowUpDown size={13} /> Stock
                        </button>
                        <button className="button button-small button-outline" onClick={() => openHistory(p)} title="Stock history">
                          <History size={13} />
                        </button>
                        <button className="button button-small button-outline" onClick={() => openEdit(p)} title="Edit product">
                          <Edit3 size={13} />
                        </button>
                        <button className="button button-small button-quiet" onClick={() => deleteProduct(p)} title="Remove product">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && (
              <div className="empty-state">
                No products found. Click <strong>Add Product</strong> or <strong>Load Starter Kirana Items</strong> to populate your shop.
              </div>
            )}
          </div>
        )}
      </section>

      <Modal open={editModal} title={editingId ? 'Edit Product' : 'Add New Product'} onClose={() => setEditModal(false)}>
        <form onSubmit={saveProduct} className="ds-stack">
          <div className="form-grid">
            <label>
              Product Name *
              <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </label>
            <label>
              Category *
              <input className="field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required />
            </label>
            <label>
              Unit *
              <select className="field" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                <option value="kg">kg</option>
                <option value="litre">litre</option>
                <option value="pack">pack</option>
                <option value="piece">piece</option>
                <option value="box">box</option>
                <option value="bottle">bottle</option>
                <option value="dozen">dozen</option>
              </select>
            </label>
            <label>
              Selling Price (₹) *
              <input className="field" type="number" step="0.01" min="0" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} required />
            </label>
            <label>
              Cost Price (₹)
              <input className="field" type="number" step="0.01" min="0" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
            </label>
            {!editingId && (
              <label>
                Initial Stock
                <input className="field" type="number" step="any" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
              </label>
            )}
            <label>
              Low-Stock Threshold
              <input className="field" type="number" step="any" min="0" value={form.low_stock_threshold} onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })} />
            </label>
          </div>
          <label>
            Aliases / Regional Names (comma separated — improves AI matching)
            <input className="field" value={form.aliases} onChange={(e) => setForm({ ...form, aliases: e.target.value })} placeholder="e.g. atta, gehun atta, akki" />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setEditModal(false)}>Cancel</button>
            <button type="submit" className="button button-primary">Save Product</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(stockModal)} title={`Adjust Stock: ${stockModal?.name || ''}`} onClose={() => setStockModal(null)} width={440}>
        <form onSubmit={submitStockAdjust} className="ds-stack">
          <p className="muted">Current stock: <strong>{stockModal?.stock} {stockModal?.unit}</strong></p>
          <label>
            Quantity Change (positive to add, negative to deduct) *
            <input className="field" type="number" step="any" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="e.g. 10 or -2" required />
          </label>
          <label>
            Reason
            <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="restock">Supplier Restock</option>
              <option value="manual_adjustment">Physical Count Adjustment</option>
              <option value="damaged_expired">Damaged / Expired</option>
            </select>
          </label>
          <label>
            Notes
            <input className="field" value={txNotes} onChange={(e) => setTxNotes(e.target.value)} placeholder="Optional reference note" />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setStockModal(null)}>Cancel</button>
            <button type="submit" className="button button-primary">Update Stock</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(historyModal)} title={`Stock History: ${historyModal?.name || ''}`} onClose={() => setHistoryModal(null)}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Change</th><th>Balance</th><th>Reason</th><th>Notes</th></tr></thead>
            <tbody>
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td>{t.created_at ? new Date(t.created_at).toLocaleString('en-IN') : ''}</td>
                  <td><strong style={{ color: t.change_qty >= 0 ? '#2b6a43' : '#9b3e33' }}>{t.change_qty >= 0 ? `+${t.change_qty}` : t.change_qty}</strong></td>
                  <td>{t.balance_after}</td>
                  <td>{t.reason.replace(/_/g, ' ')}</td>
                  <td>{t.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!transactions.length && <div className="empty-state">No inventory movements recorded yet.</div>}
        </div>
      </Modal>
    </>
  );
}
