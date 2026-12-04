import React, { useEffect, useState } from 'react';
import { ArrowRightCircle, Check, Download, FileText, MessageCircle, Plus, Receipt, Send, Trash2, X } from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import { api } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function OwnerQuotationsBillsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('quotations'); // quotations | bills
  const [quotes, setQuotes] = useState([]);
  const [bills, setBills] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [showCreate, setShowCreate] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [taxRate, setTaxRate] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [validDays, setValidDays] = useState('7');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([{ product_id: '', product_name: '', quantity: 1, unit: 'kg', unit_price: '' }]);

  const load = async () => {
    try {
      const [qRes, bRes, cRes, pRes] = await Promise.all([
        api.get('/api/quotations'),
        api.get('/api/bills'),
        api.get('/api/customers'),
        api.get('/api/products'),
      ]);
      setQuotes(qRes.quotations || []);
      setBills(bRes.bills || []);
      setCustomers(cRes.customers || []);
      setProducts(pRes.products || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectProductForLine = (idx, pid) => {
    const prod = products.find((p) => String(p.id) === String(pid));
    setLines((prev) =>
      prev.map((ln, i) =>
        i === idx
          ? prod
            ? { ...ln, product_id: prod.id, product_name: prod.name, unit: prod.unit, unit_price: String(prod.unit_price) }
            : { ...ln, product_id: '' }
          : ln
      )
    );
  };

  const createQuotation = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/quotations', {
        customer_id: customerId ? Number(customerId) : null,
        tax_rate_percent: Number(taxRate || 0),
        discount_rupees: Number(discount || 0),
        valid_days: Number(validDays || 7),
        notes: notes.trim() || null,
        items: lines.map((ln) => ({
          product_id: ln.product_id ? Number(ln.product_id) : null,
          product_name: ln.product_name.trim(),
          quantity: Number(ln.quantity),
          unit: ln.unit.trim(),
          unit_price: ln.unit_price !== '' ? Number(ln.unit_price) : null,
        })),
      });
      showToast('Quotation created with backend-verified totals.', 'success');
      setShowCreate(false);
      setLines([{ product_id: '', product_name: '', quantity: 1, unit: 'kg', unit_price: '' }]);
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const sendQuote = async (q) => {
    try {
      await api.post(`/api/quotations/${q.id}/send`);
      showToast(`Quotation ${q.quote_number} sent to customer.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const acceptQuote = async (q) => {
    try {
      await api.post(`/api/quotations/${q.id}/accept`);
      showToast(`Quotation ${q.quote_number} accepted.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const rejectQuote = async (q) => {
    try {
      await api.post(`/api/quotations/${q.id}/reject`);
      showToast(`Quotation ${q.quote_number} rejected.`, 'info');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const convertToOrder = async (q) => {
    try {
      const order = await api.post(`/api/quotations/${q.id}/convert-to-order`);
      showToast(`Converted to Order ${order.order_number}. Confirm it in Orders & Requests.`, 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const shareWhatsApp = async (doc, isBill = false) => {
    try {
      const msg = isBill
        ? `Hello ${doc.customer_name}, your invoice ${doc.invoice_number} for ${money(doc.total)} is ready (Status: ${doc.status}).`
        : `Hello ${doc.customer_name}, your quotation ${doc.quote_number} for ${money(doc.total)} is ready for review.`;
      const res = await api.post('/api/whatsapp/prepare', {
        customer_id: doc.customer_id || undefined,
        phone: doc.customer_phone || undefined,
        message: msg,
      });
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
          <div className="eyebrow"><FileText size={14} /> Estimates, Taxes, Discounts & Invoices</div>
          <h1>Quotations & Billing</h1>
          <p>All totals are verified by the backend. Download official PDFs or share via WhatsApp.</p>
        </div>
        <button className="button button-primary" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> Create Quotation
        </button>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <button className={`button ${tab === 'quotations' ? 'button-primary' : 'button-outline'}`} onClick={() => setTab('quotations')}>
          <FileText size={15} /> Quotations ({quotes.length})
        </button>
        <button className={`button ${tab === 'bills' ? 'button-primary' : 'button-outline'}`} onClick={() => setTab('bills')}>
          <Receipt size={15} /> Bills / Invoices ({bills.length})
        </button>
      </div>

      {tab === 'quotations' ? (
        <div className="portal-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Quote #</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {quotes.map((q) => (
                  <tr key={q.id}>
                    <td><span className="order-id">{q.quote_number}</span></td>
                    <td><strong>{q.customer_name}</strong></td>
                    <td>{q.items.map((it) => `${it.quantity} ${it.unit} ${it.product_name}`).join(', ')}</td>
                    <td><strong>{money(q.total)}</strong></td>
                    <td><StatusPill value={q.status} /></td>
                    <td>
                      <div className="row-actions" style={{ flexWrap: 'wrap' }}>
                        {q.status === 'draft' && (
                          <button className="button button-small button-primary" onClick={() => sendQuote(q)}><Send size={12} /> Send</button>
                        )}
                        {(q.status === 'draft' || q.status === 'sent') && (
                          <>
                            <button className="button button-small button-outline" onClick={() => acceptQuote(q)}><Check size={12} /> Accept</button>
                            <button className="button button-small button-quiet" onClick={() => rejectQuote(q)}><X size={12} /></button>
                          </>
                        )}
                        {!q.order_id && q.status !== 'rejected' && q.status !== 'expired' && (
                          <button className="button button-small button-gold" onClick={() => convertToOrder(q)}>
                            <ArrowRightCircle size={12} /> To Order
                          </button>
                        )}
                        <button className="button button-small button-outline" onClick={() => api.downloadFile(`/api/quotations/${q.id}/pdf`, `${q.quote_number}.pdf`)}>
                          <Download size={12} /> PDF
                        </button>
                        <button className="button button-small button-outline" onClick={() => shareWhatsApp(q, false)}>
                          <MessageCircle size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!quotes.length && <div className="empty-state">No quotations yet. Click Create Quotation to prepare an estimate.</div>}
          </div>
        </div>
      ) : (
        <div className="portal-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Invoice #</th><th>Customer</th><th>Total</th><th>Paid</th><th>Due</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id}>
                    <td><span className="order-id">{b.invoice_number}</span></td>
                    <td><strong>{b.customer_name}</strong></td>
                    <td><strong>{money(b.total)}</strong></td>
                    <td>{money(b.paid)}</td>
                    <td>{money(b.balance_due)}</td>
                    <td><StatusPill value={b.status} /></td>
                    <td>
                      <div className="row-actions">
                        <button className="button button-small button-outline" onClick={() => api.downloadFile(`/api/bills/${b.id}/pdf`, `${b.invoice_number}.pdf`)}>
                          <Download size={12} /> PDF
                        </button>
                        <button className="button button-small button-outline" onClick={() => shareWhatsApp(b, true)}>
                          <MessageCircle size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!bills.length && <div className="empty-state">No invoices generated yet. Confirm an order in Orders & Requests to generate a bill.</div>}
          </div>
        </div>
      )}

      <Modal open={showCreate} title="Create Quotation" onClose={() => setShowCreate(false)} width={760}>
        <form onSubmit={createQuotation} className="ds-stack">
          <div className="form-grid">
            <label>
              Customer
              <select className="field" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">-- Walk-in Customer --</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>
              Valid for (days)
              <input className="field" type="number" min="1" max="365" value={validDays} onChange={(e) => setValidDays(e.target.value)} />
            </label>
            <label>
              Tax (%)
              <input className="field" type="number" step="0.1" min="0" max="100" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
            </label>
            <label>
              Discount (₹)
              <input className="field" type="number" step="0.01" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </label>
          </div>

          <div className="ds-stack" style={{ gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="field-label" style={{ margin: 0 }}>Items</span>
              <button
                type="button"
                className="button button-small button-outline"
                onClick={() => setLines([...lines, { product_id: '', product_name: '', quantity: 1, unit: 'kg', unit_price: '' }])}
              >
                <Plus size={13} /> Add Line
              </button>
            </div>
            {lines.map((ln, idx) => (
              <div key={idx} className="ds-quote-line">
                <select className="field" value={ln.product_id} onChange={(e) => selectProductForLine(idx, e.target.value)}>
                  <option value="">Custom item...</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} (₹{p.unit_price}/{p.unit})</option>)}
                </select>
                <input
                  className="field"
                  value={ln.product_name}
                  onChange={(e) => setLines(lines.map((x, i) => (i === idx ? { ...x, product_name: e.target.value } : x)))}
                  placeholder="Item name"
                  required
                />
                <input
                  className="field"
                  type="number"
                  step="any"
                  min="0.01"
                  value={ln.quantity}
                  onChange={(e) => setLines(lines.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                  required
                />
                <input
                  className="field"
                  value={ln.unit}
                  onChange={(e) => setLines(lines.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))}
                  required
                />
                <input
                  className="field"
                  type="number"
                  step="0.01"
                  min="0"
                  value={ln.unit_price}
                  onChange={(e) => setLines(lines.map((x, i) => (i === idx ? { ...x, unit_price: e.target.value } : x)))}
                  placeholder="Rate ₹"
                  required
                />
                <button type="button" className="ds-icon-btn" onClick={() => lines.length > 1 && setLines(lines.filter((_, i) => i !== idx))}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <label>
            Notes
            <input className="field" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery terms or notes" />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="button button-outline" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="button button-primary">Create Quotation</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
