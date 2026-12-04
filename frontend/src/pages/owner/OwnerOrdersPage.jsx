import React, { useEffect, useState } from 'react';
import { ClipboardList, FileText, MessageCircle, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import ApprovalButtons from '../../components/ApprovalButtons.jsx';
import Modal from '../../components/Modal.jsx';
import OrderTimeline from '../../components/OrderTimeline.jsx';
import QuotationTable from '../../components/QuotationTable.jsx';
import RequestInput from '../../components/RequestInput.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import { api } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const NEXT_STATUSES = {
  confirmed: ['preparing', 'ready', 'dispatched', 'completed', 'cancelled'],
  preparing: ['ready', 'dispatched', 'completed', 'cancelled'],
  ready: ['dispatched', 'completed', 'cancelled'],
  dispatched: ['completed', 'cancelled'],
};

export default function OwnerOrdersPage() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingItems, setEditingItems] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [ordRes, custRes, prodRes] = await Promise.all([
        api.get(`/api/orders?status=${encodeURIComponent(statusFilter)}&search=${encodeURIComponent(search)}`),
        api.get('/api/customers'),
        api.get('/api/products'),
      ]);
      setOrders(ordRes.orders || []);
      setCustomers(custRes.customers || []);
      setProducts(prodRes.products || []);
      if (selected) {
        const refreshed = (ordRes.orders || []).find((o) => o.id === selected.id);
        if (refreshed) setSelected(refreshed);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const confirmOrder = async (orderId) => {
    setBusy(true);
    try {
      const updated = await api.post(`/api/orders/${orderId}/confirm`);
      setSelected(updated);
      showToast(`Order ${updated.order_number} confirmed and stock reserved.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const rejectOrder = async (orderId, reason) => {
    setBusy(true);
    try {
      const updated = await api.post(`/api/orders/${orderId}/reject`, { reason });
      setSelected(updated);
      showToast(`Order ${updated.order_number} rejected.`, 'info');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const clarifyOrder = async (orderId, question) => {
    setBusy(true);
    try {
      const updated = await api.post(`/api/orders/${orderId}/clarify`, { question });
      setSelected(updated);
      showToast('Clarification question sent to customer.', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const moveStatus = async (orderId, nextStatus) => {
    setBusy(true);
    try {
      const updated = await api.patch(`/api/orders/${orderId}/status`, { status: nextStatus });
      setSelected(updated);
      showToast(`Order moved to ${nextStatus.replace(/_/g, ' ')}.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const generateBill = async (order, asUdhaar) => {
    setBusy(true);
    try {
      const bill = await api.post(`/api/bills/from-order/${order.id}`, {
        record_as_udhaar: asUdhaar,
        paid_now_rupees: asUdhaar ? 0 : order.total,
      });
      showToast(`Bill ${bill.invoice_number} generated (${bill.status}).`, 'success');
      await api.downloadFile(`/api/bills/${bill.id}/pdf`, `${bill.invoice_number}.pdf`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const shareWhatsApp = async (order) => {
    try {
      const msg = `Hello ${order.customer_name}, update on your order ${order.order_number}: Status is ${order.status.replace(/_/g, ' ').toUpperCase()}. Total: ${money(order.total)}.`;
      const res = await api.post('/api/whatsapp/prepare', {
        customer_id: order.customer_id || undefined,
        phone: order.customer_phone || undefined,
        message: msg,
      });
      window.open(res.click_to_chat_url, '_blank', 'noopener,noreferrer');
      showToast(res.notice, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const saveEditedItems = async (e) => {
    e.preventDefault();
    if (!editingItems || !selected) return;
    setBusy(true);
    try {
      const updated = await api.put(`/api/orders/${selected.id}/items`, {
        items: editingItems.map((it) => ({
          product_name: it.product_name || it.requested_product,
          quantity: Number(it.quantity),
          unit: it.unit,
          confidence: 1.0,
        })),
      });
      setSelected(updated);
      setEditingItems(null);
      showToast('Order items updated and recalculated.', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const visibleOrders = orders.filter((o) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return o.order_number.toLowerCase().includes(q) || (o.customer_name || '').toLowerCase().includes(q) || (o.original_message || '').toLowerCase().includes(q);
  });

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><ClipboardList size={14} /> Customer Requests & Order Fulfillment</div>
          <h1>Orders & Requests</h1>
          <p>Review AI-extracted requests, confirm stock atomically, progress statuses, and generate bills.</p>
        </div>
        <button className="button button-primary" onClick={() => setShowNewModal(true)}>
          <Plus size={16} /> New Counter / Voice Request
        </button>
      </div>

      <div className="inventory-top">
        <div className="inventory-summary">
          <select className="field" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="request_submitted">Request Submitted</option>
            <option value="awaiting_owner_confirmation">Awaiting Confirmation</option>
            <option value="confirmed">Confirmed</option>
            <option value="preparing">Preparing</option>
            <option value="ready">Ready</option>
            <option value="dispatched">Dispatched</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <label className="search-field">
          <Search size={17} />
          <input placeholder="Search order #, customer or message..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      <div className="portal-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Message / Items</th>
                <th>Total</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((o) => (
                <tr key={o.id}>
                  <td><span className="order-id">{o.order_number}</span></td>
                  <td><strong>{o.customer_name}</strong></td>
                  <td>
                    <div style={{ maxWidth: 320 }}>
                      {o.items?.length ? o.items.map((it) => `${it.quantity} ${it.unit} ${it.product_name || it.requested_product}`).join(', ') : o.original_message}
                    </div>
                  </td>
                  <td><strong>{money(o.total)}</strong></td>
                  <td><StatusPill value={o.status} /></td>
                  <td>
                    <button className="button button-small button-outline" onClick={() => { setSelected(o); setEditingItems(null); }}>
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visibleOrders.length && <div className="empty-state">No orders match this filter.</div>}
        </div>
      </div>

      <Modal open={showNewModal} title="Create Order / Product Request" onClose={() => setShowNewModal(false)} width={720}>
        <RequestInput
          showCustomerField
          customers={customers}
          onSubmitted={(ord) => {
            setShowNewModal(false);
            setSelected(ord);
            load();
          }}
        />
      </Modal>

      <Modal open={Boolean(selected)} title={`Order ${selected?.order_number || ''}`} onClose={() => setSelected(null)} width={780}>
        {selected && (
          <div className="ds-stack">
            <div className="customer-strip">
              <div><span>Customer</span><strong>{selected.customer_name} {selected.customer_phone ? `(${selected.customer_phone})` : ''}</strong></div>
              <div><span>Original Message</span><strong>{selected.original_message || 'Direct order'}</strong></div>
            </div>

            <OrderTimeline status={selected.status} />

            {editingItems ? (
              <form onSubmit={saveEditedItems} className="ds-stack">
                {editingItems.map((it, idx) => (
                  <div key={idx} className="ds-extract-row">
                    <input
                      className="field"
                      list="owner-catalog-names"
                      value={it.product_name || it.requested_product}
                      onChange={(e) => {
                        const next = [...editingItems];
                        next[idx] = { ...next[idx], product_name: e.target.value };
                        setEditingItems(next);
                      }}
                    />
                    <input
                      className="field"
                      type="number"
                      step="any"
                      min="0.01"
                      value={it.quantity}
                      onChange={(e) => {
                        const next = [...editingItems];
                        next[idx] = { ...next[idx], quantity: e.target.value };
                        setEditingItems(next);
                      }}
                    />
                    <input
                      className="field"
                      value={it.unit}
                      onChange={(e) => {
                        const next = [...editingItems];
                        next[idx] = { ...next[idx], unit: e.target.value };
                        setEditingItems(next);
                      }}
                    />
                    <button
                      type="button"
                      className="ds-icon-btn"
                      onClick={() => setEditingItems(editingItems.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                <datalist id="owner-catalog-names">
                  {products.map((p) => <option key={p.id} value={p.name} />)}
                </datalist>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="button button-small button-outline"
                    onClick={() => setEditingItems([...editingItems, { product_name: '', quantity: 1, unit: 'kg' }])}
                  >
                    <Plus size={14} /> Add Line
                  </button>
                  <button type="submit" className="button button-small button-primary" disabled={busy}>Save Items</button>
                  <button type="button" className="button button-small button-quiet" onClick={() => setEditingItems(null)}>Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <QuotationTable items={selected.items} warnings={selected.warnings} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <strong style={{ fontSize: 18 }}>Total: {money(selected.total)}</strong>
                  {(selected.status === 'request_submitted' || selected.status === 'awaiting_owner_confirmation') && (
                    <button
                      type="button"
                      className="button button-small button-outline"
                      onClick={() => setEditingItems(selected.items.map((it) => ({ ...it })))}
                    >
                      Edit Items / Fix Mismatches
                    </button>
                  )}
                </div>
              </>
            )}

            {(selected.status === 'request_submitted' || selected.status === 'awaiting_owner_confirmation') && (
              <ApprovalButtons
                busy={busy}
                onConfirm={() => confirmOrder(selected.id)}
                onClarify={(q) => clarifyOrder(selected.id, q)}
                onReject={(r) => rejectOrder(selected.id, r)}
              />
            )}

            {NEXT_STATUSES[selected.status] && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="section-kicker">Update status:</span>
                {NEXT_STATUSES[selected.status].map((st) => (
                  <button
                    key={st}
                    className={`button button-small ${st === 'cancelled' ? 'button-quiet' : 'button-outline'}`}
                    disabled={busy}
                    onClick={() => moveStatus(selected.id, st)}
                  >
                    Mark {st}
                  </button>
                ))}
              </div>
            )}

            {!['request_submitted', 'awaiting_owner_confirmation', 'rejected', 'cancelled'].includes(selected.status) && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                <button className="button button-small button-primary" disabled={busy} onClick={() => generateBill(selected, false)}>
                  <Receipt size={14} /> Paid Bill PDF
                </button>
                {selected.customer_id && (
                  <button className="button button-small button-gold" disabled={busy} onClick={() => generateBill(selected, true)}>
                    <FileText size={14} /> Bill on Udhaar PDF
                  </button>
                )}
                <button className="button button-small button-outline" onClick={() => shareWhatsApp(selected)}>
                  <MessageCircle size={14} /> WhatsApp Update
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
