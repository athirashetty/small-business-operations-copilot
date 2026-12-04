import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Bot,
  Boxes,
  Check,
  ChevronRight,
  Download,
  FileText,
  MessageCircle,
  Package,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Store,
  Trash2,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import OrderTimeline from '../../components/OrderTimeline.jsx';
import RequestInput, { SPEECH_LANGUAGES } from '../../components/RequestInput.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api } from '../../services/api.js';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function CustomerDashboardPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/api/dashboard/customer').then(setData).catch((e) => showToast(e.message, 'error'));
  }, []);

  if (!data) return <div className="portal-card">Loading your dashboard...</div>;

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow">Customer Workspace · {data.shop.name}</div>
          <h1>Welcome, {data.customer.name}</h1>
          <p>Browse live shop products, submit text or voice requests, and track your orders & Udhaar.</p>
        </div>
        <button className="button button-primary" onClick={() => navigate('/customer/shop')}>
          <Plus size={16} /> Start a Request
        </button>
      </div>

      <section className="customer-hero">
        <div>
          <span className="hero-overline"><Store size={15} /> {data.shop.name.toUpperCase()}</span>
          <h2>Your neighbourhood shop,<br />right on your screen.</h2>
          <p>{data.shop.address || data.shop.category} {data.shop.phone ? `· Tel: ${data.shop.phone}` : ''}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="button button-gold" onClick={() => navigate('/customer/shop')}>
              Browse Products <ArrowRight size={15} />
            </button>
            <button className="button button-light" onClick={() => navigate('/customer/contact')}>
              Contact Shop
            </button>
          </div>
        </div>
        <div className="customer-hero-art"><Store size={55} /></div>
      </section>

      <div className="mini-stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <div className="mini-stat"><span><ShoppingBag size={18} /></span><small>Total Orders</small><strong>{data.metrics.total_orders}</strong></div>
        <div className="mini-stat"><span><Send size={18} /></span><small>Pending Requests</small><strong>{data.metrics.pending_requests}</strong></div>
        <div className="mini-stat"><span><FileText size={18} /></span><small>Pending Quotations</small><strong>{data.metrics.pending_quotations}</strong></div>
        <div className="mini-stat"><span><Wallet size={18} /></span><small>Verified Udhaar Balance</small><strong>{money(data.metrics.udhaar_balance)}</strong></div>
      </div>

      <div className="customer-two-col">
        <section className="portal-card">
          <div className="portal-card-head">
            <div><span className="section-kicker">Your activity</span><h2>Recent Orders</h2></div>
            <button className="text-link" onClick={() => navigate('/customer/orders')}>View all <ChevronRight size={14} /></button>
          </div>
          {data.recent_orders.length ? data.recent_orders.map((o) => (
            <div className="simple-row" key={o.id}>
              <span className="activity-icon"><Boxes size={16} /></span>
              <div><strong>{o.order_number}</strong><small>{money(o.total)}</small></div>
              <StatusPill value={o.status} />
            </div>
          )) : <div className="portal-empty"><ShoppingBag size={24} /><strong>No orders yet</strong><span>Browse products to place your first order.</span></div>}
        </section>

        <section className="portal-card">
          <span className="section-kicker">Quick links</span>
          <h2>What would you like to do?</h2>
          <button className="quick-action" onClick={() => navigate('/customer/shop')}>
            <span className="quick-icon"><Search size={17} /></span>
            <span className="quick-copy"><strong>Order via Catalogue or Voice</strong><small>Browse live inventory or type/speak naturally</small></span>
            <ChevronRight size={15} />
          </button>
          <button className="quick-action" onClick={() => navigate('/customer/quotations')}>
            <span className="quick-icon"><FileText size={17} /></span>
            <span className="quick-copy"><strong>Quotations & Bills</strong><small>Review estimates & download PDFs</small></span>
            <ChevronRight size={15} />
          </button>
          <button className="quick-action" onClick={() => navigate('/customer/payments')}>
            <span className="quick-icon"><Wallet size={17} /></span>
            <span className="quick-copy"><strong>Udhaar Ledger</strong><small>View verified credit & payment entries</small></span>
            <ChevronRight size={15} />
          </button>
        </section>
      </div>
    </>
  );
}

export function CustomerShopPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [mode, setMode] = useState('catalog'); // catalog | nlp
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [basket, setBasket] = useState([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/api/customer/products').then((res) => setProducts(res.products || [])).catch((e) => showToast(e.message, 'error'));
  }, []);

  const categories = ['All', ...new Set(products.map((p) => p.category))];
  const visible = useMemo(
    () => products.filter((p) => (category === 'All' || p.category === category) && p.name.toLowerCase().includes(search.toLowerCase())),
    [products, category, search]
  );

  const addToBasket = (p) => {
    setBasket((prev) => {
      const existing = prev.find((i) => i.id === p.id);
      return existing ? prev.map((i) => (i.id === p.id ? { ...i, quantity: i.quantity + 1 } : i)) : [...prev, { ...p, quantity: 1 }];
    });
  };

  const submitBasket = async () => {
    if (!basket.length) return;
    setBusy(true);
    try {
      const summaryText = basket.map((i) => `${i.quantity} ${i.unit} ${i.name}`).join(', ') + (notes.trim() ? ` (${notes.trim()})` : '');
      const order = await api.post('/api/requests', {
        original_message: summaryText,
        language: 'en',
        input_mode: 'typed',
        items: basket.map((i) => ({ product_name: i.name, quantity: Number(i.quantity), unit: i.unit, confidence: 1.0 })),
        notes: notes.trim() || null,
      });
      showToast(`Order ${order.order_number} submitted to the shop!`, 'success');
      setBasket([]);
      setNotes('');
      navigate('/customer/orders');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow">Shop Catalogue & Natural-Language Ordering</div>
          <h1>Shop / Products</h1>
          <p>Add items directly from the shop's live stock or speak/type a natural-language request.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={`button ${mode === 'catalog' ? 'button-primary' : 'button-outline'}`} onClick={() => setMode('catalog')}>
            <ShoppingBag size={15} /> Catalogue Basket
          </button>
          <button className={`button ${mode === 'nlp' ? 'button-primary' : 'button-outline'}`} onClick={() => setMode('nlp')}>
            <Send size={15} /> Natural Language / Voice
          </button>
        </div>
      </div>

      {mode === 'nlp' ? (
        <div className="portal-card">
          <RequestInput onSubmitted={() => navigate('/customer/orders')} />
        </div>
      ) : (
        <>
          <div className="catalog-tools">
            <label className="search-field">
              <Search size={17} />
              <input placeholder="Search shop products..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <select className="field category-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>

          <div className="catalog-layout">
            <div className="catalog-grid">
              {visible.map((p) => (
                <article className="catalog-card" key={p.id}>
                  <span className="catalog-icon"><Package size={22} /></span>
                  <span className="tag">{p.category}</span>
                  <h3>{p.name}</h3>
                  <p>{money(p.unit_price)} / {p.unit}</p>
                  <small>{p.in_stock ? `Available: ${p.stock} ${p.unit}` : 'Currently out of stock'}</small>
                  <button className="button button-outline" disabled={!p.in_stock} onClick={() => addToBasket(p)}>
                    <Plus size={15} /> Add to basket
                  </button>
                </article>
              ))}
              {!visible.length && <div className="portal-card">No matching products in this shop yet.</div>}
            </div>

            <aside className="portal-card draft-card">
              <span className="section-kicker">Your basket</span>
              <h2>Order Draft</h2>
              {basket.length ? basket.map((i) => (
                <div className="basket-row" key={i.id}>
                  <span>{i.quantity} × {i.name}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong>{money(i.unit_price * i.quantity)}</strong>
                    <button type="button" className="ds-icon-btn" onClick={() => setBasket(basket.filter((x) => x.id !== i.id))}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              )) : <p className="muted">Add products from the left to build your order.</p>}

              <label className="field-label">Special instructions</label>
              <textarea className="field textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Deliver after 6 pm" />
              <button className="button button-primary full-button" disabled={!basket.length || busy} onClick={submitBasket}>
                <Send size={15} /> {busy ? 'Submitting...' : 'Submit Order Request'}
              </button>
            </aside>
          </div>
        </>
      )}
    </>
  );
}

export function CustomerRequestsPage() {
  const [requests, setRequests] = useState([]);
  const { showToast } = useToast();

  useEffect(() => {
    api.get('/api/requests').then((res) => setRequests(res.requests || [])).catch((e) => showToast(e.message, 'error'));
  }, []);

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow">Submitted Messages</div>
          <h1>My Requests</h1>
          <p>History of text and voice requests you sent to the shop.</p>
        </div>
      </div>
      <div className="portal-card">
        {requests.length ? requests.map((r) => (
          <article className="request-row" key={r.id}>
            <div className="request-avatar"><Send size={17} /></div>
            <div className="request-main">
              <strong>Request #{r.id} · {r.input_mode} ({r.language})</strong>
              <p>{r.original_message}</p>
              <small>{r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : ''}</small>
            </div>
            <StatusPill value={r.status} />
          </article>
        )) : <div className="empty-state">No requests submitted yet.</div>}
      </div>
    </>
  );
}

export function CustomerOrdersPage() {
  const [orders, setOrders] = useState([]);
  const { showToast } = useToast();

  useEffect(() => {
    api.get('/api/orders').then((res) => setOrders(res.orders || [])).catch((e) => showToast(e.message, 'error'));
  }, []);

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow">Live Order Tracking</div>
          <h1>My Orders</h1>
          <p>Follow real-time progress from submission to completion.</p>
        </div>
      </div>
      <div className="portal-card">
        {orders.length ? orders.map((o) => (
          <div className="order-card" key={o.id}>
            <div className="order-card-top">
              <div>
                <span className="section-kicker">{o.order_number}</span>
                <h2>{o.items.length ? o.items.map((it) => `${it.quantity} ${it.unit} ${it.product_name || it.requested_product}`).join(', ') : o.original_message}</h2>
              </div>
              <StatusPill value={o.status} />
            </div>
            <div className="order-card-bottom">
              <span>{o.created_at ? new Date(o.created_at).toLocaleString('en-IN') : ''}</span>
              <strong>{money(o.total)}</strong>
            </div>
            {o.warnings?.length > 0 && (
              <div className="warning-box" style={{ marginTop: 10 }}>
                <AlertTriangle size={15} />
                <span>{o.warnings.join(' · ')}</span>
              </div>
            )}
            <OrderTimeline status={o.status} />
          </div>
        )) : <div className="empty-state">You have no orders yet.</div>}
      </div>
    </>
  );
}

export function CustomerQuotationsBillsPage() {
  const { showToast } = useToast();
  const [quotes, setQuotes] = useState([]);
  const [bills, setBills] = useState([]);

  const load = async () => {
    try {
      const [qRes, bRes] = await Promise.all([api.get('/api/quotations'), api.get('/api/bills')]);
      setQuotes(qRes.quotations || []);
      setBills(bRes.bills || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const actQuote = async (q, action) => {
    try {
      await api.post(`/api/quotations/${q.id}/${action}`);
      showToast(`Quotation ${q.quote_number} ${action}ed.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow">Estimates & Official Invoices</div>
          <h1>Quotations & Bills</h1>
          <p>Review estimates sent by the shop, accept or reject, and download PDFs.</p>
        </div>
      </div>

      <div className="portal-card">
        <h2>Quotations</h2>
        {quotes.length ? quotes.map((q) => (
          <div className="order-card" key={q.id}>
            <div className="order-card-top">
              <div>
                <span className="section-kicker">{q.quote_number}</span>
                <h3>{q.items.map((it) => `${it.quantity} ${it.unit} ${it.product_name}`).join(', ')}</h3>
              </div>
              <StatusPill value={q.status} />
            </div>
            <div className="order-card-bottom">
              <span>Total Estimate</span>
              <strong>{money(q.total)}</strong>
            </div>
            <div className="row-actions" style={{ marginTop: 10 }}>
              {(q.status === 'sent' || q.status === 'draft') && (
                <>
                  <button className="button button-small button-primary" onClick={() => actQuote(q, 'accept')}><Check size={13} /> Accept</button>
                  <button className="button button-small button-quiet" onClick={() => actQuote(q, 'reject')}><X size={13} /> Decline</button>
                </>
              )}
              <button className="button button-small button-outline" onClick={() => api.downloadFile(`/api/quotations/${q.id}/pdf`, `${q.quote_number}.pdf`)}>
                <Download size={13} /> Download PDF
              </button>
            </div>
          </div>
        )) : <div className="empty-state">No quotations received yet.</div>}
      </div>

      <div className="portal-card">
        <h2>Bills & Invoices</h2>
        {bills.length ? bills.map((b) => (
          <div className="simple-row" key={b.id}>
            <span className="activity-icon"><FileText size={16} /></span>
            <div>
              <strong>{b.invoice_number} · {money(b.total)}</strong>
              <small>Paid: {money(b.paid)} · Balance Due: {money(b.balance_due)}</small>
            </div>
            <StatusPill value={b.status} />
            <button className="button button-small button-outline" onClick={() => api.downloadFile(`/api/bills/${b.id}/pdf`, `${b.invoice_number}.pdf`)}>
              <Download size={13} /> PDF
            </button>
          </div>
        )) : <div className="empty-state">No invoices issued yet.</div>}
      </div>
    </>
  );
}

export function CustomerPaymentsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [disputeTx, setDisputeTx] = useState(null);
  const [reason, setReason] = useState('');

  const load = async () => {
    try {
      const res = await api.get('/api/customer/udhaar');
      setData(res);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitDispute = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/api/customer/udhaar/${disputeTx.id}/dispute`, { reason });
      showToast('Entry flagged for owner review.', 'success');
      setDisputeTx(null);
      setReason('');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!data) return <div className="portal-card">Loading Udhaar ledger...</div>;

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow">Transparent Credit Ledger</div>
          <h1>Payments & Udhaar</h1>
          <p>Your verified shop balance calculated directly from recorded credit and payment transactions.</p>
        </div>
      </div>

      <div className="mini-stat-grid">
        <div className="mini-stat"><span><Wallet size={18} /></span><small>Current Udhaar Balance</small><strong>{money(data.balance)}</strong></div>
        <div className="mini-stat"><span><FileText size={18} /></span><small>Total Credit</small><strong>{money(data.total_credit_paise / 100)}</strong></div>
        <div className="mini-stat"><span><Check size={18} /></span><small>Total Paid</small><strong>{money(data.total_paid_paise / 100)}</strong></div>
      </div>

      <div className="portal-card">
        <h2>Transaction History</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              {data.transactions.map((tx) => (
                <tr key={tx.id}>
                  <td>{tx.created_at ? new Date(tx.created_at).toLocaleDateString('en-IN') : ''}</td>
                  <td><StatusPill value={tx.tx_type} /></td>
                  <td>{tx.description}</td>
                  <td><strong>{money(tx.amount)}</strong></td>
                  <td>
                    {tx.disputed ? (
                      <StatusPill value="Flagged for review" />
                    ) : (
                      <button className="button button-small button-quiet" onClick={() => setDisputeTx(tx)}>
                        Report issue
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.transactions.length && <div className="empty-state">No credit or payment entries recorded yet.</div>}
        </div>
      </div>

      <Modal open={Boolean(disputeTx)} title="Report Incorrect Transaction" onClose={() => setDisputeTx(null)} width={440}>
        <form onSubmit={submitDispute} className="ds-stack">
          <p className="muted">Flagging entry: <strong>{disputeTx?.description}</strong> ({money(disputeTx?.amount)})</p>
          <label>
            What looks incorrect? *
            <textarea className="field textarea" style={{ minHeight: 90 }} value={reason} onChange={(e) => setReason(e.target.value)} required />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setDisputeTx(null)}>Cancel</button>
            <button type="submit" className="button button-primary">Send to Owner</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function CustomerAssistantPage() {
  const { showToast } = useToast();
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Hello! Ask me about product prices, availability, your order statuses, quotations, or your Udhaar balance.' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (textOverride) => {
    const q = (textOverride ?? input).trim();
    if (!q) return;
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setInput('');
    setBusy(true);
    try {
      const res = await api.post('/api/ai/customer-chat', { question: q, language: 'en' });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.answer }]);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><Bot size={14} /> Shop-Scoped Customer Assistant</div>
          <h1>AI Customer Assistant</h1>
          <p>Answers questions using only your shop's catalog and your own account records.</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {['What is my Udhaar balance?', 'Where is my latest order?', 'Is Rice in stock?'].map((q) => (
          <button key={q} className="button button-small button-outline" onClick={() => send(q)}>{q}</button>
        ))}
      </div>

      <div className="portal-card">
        <div className="ds-chat-log">
          {messages.map((m, idx) => (
            <div key={idx} className={`ds-chat-bubble ${m.role === 'user' ? 'user' : 'bot'}`}>{m.text}</div>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <input className="field" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question..." />
          <button type="submit" className="button button-primary" disabled={busy}><Send size={15} /> Send</button>
        </form>
      </div>
    </>
  );
}

export function CustomerNotificationsPage() {
  const [notifs, setNotifs] = useState([]);
  const load = () => api.get('/api/notifications').then((r) => setNotifs(r.notifications || [])).catch(() => {});
  useEffect(() => { load(); }, []);

  return (
    <>
      <div className="portal-heading">
        <div><div className="eyebrow"><Bell size={14} /> Shop Updates</div><h1>Notifications</h1></div>
        <button className="button button-outline" onClick={() => api.post('/api/notifications/mark-all-read').then(load)}>Mark All Read</button>
      </div>
      <div className="portal-card">
        {notifs.length ? notifs.map((n) => (
          <div className="request-row" key={n.id} style={{ opacity: n.is_read ? 0.65 : 1 }}>
            <div className="request-avatar"><Bell size={16} /></div>
            <div className="request-main"><strong>{n.title}</strong><p>{n.message}</p><small>{n.created_at ? new Date(n.created_at).toLocaleString('en-IN') : ''}</small></div>
            {!n.is_read && <button className="button button-small button-outline" onClick={() => api.post(`/api/notifications/${n.id}/read`).then(load)}>Read</button>}
          </div>
        )) : <div className="empty-state">No notifications yet.</div>}
      </div>
    </>
  );
}

export function CustomerProfilePage() {
  const { user, customerProfile, shop, refreshMe } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: customerProfile?.name || user?.name || '',
    phone: customerProfile?.phone || user?.phone || '',
    address: customerProfile?.address || '',
    preferred_language: user?.preferred_language || 'en',
    whatsapp_opt_in: customerProfile?.whatsapp_opt_in ?? true,
  });

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.patch('/api/auth/me', form);
      await refreshMe();
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <>
      <div className="portal-heading">
        <div><div className="eyebrow"><UserRound size={14} /> Account Settings</div><h1>My Profile</h1><p>Connected Shop: <strong>{shop?.name}</strong></p></div>
      </div>
      <form onSubmit={save} className="portal-card ds-stack" style={{ maxWidth: 560 }}>
        <label>Name<input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
        <label>Phone<input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
        <label>Delivery Address<input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
        <label>
          Preferred Language
          <select className="field" value={form.preferred_language} onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}>
            {SPEECH_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <input type="checkbox" checked={form.whatsapp_opt_in} onChange={(e) => setForm({ ...form, whatsapp_opt_in: e.target.checked })} />
          <span>Allow shopkeeper to send WhatsApp order & payment updates</span>
        </label>
        <button type="submit" className="button button-primary">Save Profile</button>
      </form>
    </>
  );
}

export function CustomerContactPage() {
  const { shop, customerProfile } = useAuth();
  const { showToast } = useToast();
  const [msg, setMsg] = useState(`Hello ${shop?.name || ''}, this is ${customerProfile?.name || 'a customer'}. I have a question about my order.`);

  const openWA = async () => {
    try {
      const res = await api.post('/api/whatsapp/prepare', { message: msg });
      window.open(res.click_to_chat_url, '_blank', 'noopener,noreferrer');
      showToast(res.notice, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <>
      <div className="portal-heading">
        <div><div className="eyebrow">Direct Shop Communication</div><h1>Contact Shop</h1></div>
      </div>
      <div className="portal-card contact-card">
        <span className="contact-icon"><MessageCircle size={26} /></span>
        <h2>{shop?.name}</h2>
        <p className="muted">{shop?.address || 'Local neighborhood shop'} {shop?.phone ? `· ${shop.phone}` : ''}</p>
        <textarea className="field textarea" style={{ minHeight: 90, marginBottom: 14, textAlign: 'left' }} value={msg} onChange={(e) => setMsg(e.target.value)} />
        <button className="button button-primary" onClick={openWA}>
          <MessageCircle size={16} /> Open WhatsApp Chat
        </button>
      </div>
    </>
  );
}
