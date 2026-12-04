import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Calendar,
  Check,
  Copy,
  Download,
  HeartPulse,
  Mic,
  MicOff,
  Send,
  Settings as SettingsIcon,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import StatusPill from '../../components/StatusPill.jsx';
import { SPEECH_LANGUAGES } from '../../components/RequestInput.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api } from '../../services/api.js';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const SUGGESTED_QUESTIONS = [
  'What were my total sales today?',
  'Which product sold the most this week?',
  'Which customers have pending payments?',
  'What should I restock?',
  'Which products are not selling?',
];

export function OwnerAssistantPage() {
  const { showToast } = useToast();
  const [aiStatus, setAiStatus] = useState(null);
  const [language, setLanguage] = useState('en');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Namaste! Ask me anything about your sales, stock, or Udhaar — or speak/type a shop command like "Add 500 rupees credit for Ramesh" or "Add 10 kg rice to inventory".',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    api.get('/api/ai/status').then(setAiStatus).catch(() => {});
  }, []);

  const langMeta = SPEECH_LANGUAGES.find((l) => l.code === language) || SPEECH_LANGUAGES[0];

  const startVoice = () => {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor || !langMeta.voiceSupported) {
      showToast('Voice recognition unavailable for this browser/language. Use text input.', 'info');
      return;
    }
    const rec = new Ctor();
    rec.lang = langMeta.locale;
    rec.onstart = () => setListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const sendCommandOrQuestion = async (textToSend) => {
    const text = (textToSend ?? input).trim();
    if (!text) return;
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setBusy(true);
    setPendingAction(null);
    try {
      const res = await api.post('/api/ai/voice-command', { command: text, language });
      if (res.mode === 'query_answer') {
        setMessages((prev) => [...prev, { role: 'assistant', text: res.answer, meta: res.used_gemini ? 'Gemini + Verified DB' : 'Verified DB Analytics' }]);
      } else {
        setPendingAction(res);
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: `Prepared action for confirmation: ${res.summary}` },
        ]);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmAction = async () => {
    if (!pendingAction?.proposed_action) return;
    setBusy(true);
    try {
      const res = await api.post('/api/ai/voice-command/confirm', pendingAction.proposed_action);
      showToast(res.message, 'success');
      setMessages((prev) => [...prev, { role: 'assistant', text: `Confirmed & executed: ${res.message}` }]);
      if (res.whatsapp?.click_to_chat_url) {
        window.open(res.whatsapp.click_to_chat_url, '_blank', 'noopener,noreferrer');
      }
      setPendingAction(null);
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
          <div className="eyebrow"><Bot size={14} /> Voice-First & Natural-Language Copilot</div>
          <h1>AI Business Assistant</h1>
          <p>
            {aiStatus?.gemini_configured
              ? 'Gemini AI connected on backend with verified shop database grounding.'
              : 'Running in verified local analytics + deterministic fallback mode (add GEMINI_API_KEY on backend to enable Gemini narration).'}
          </p>
        </div>
        <select className="field" style={{ width: 'auto' }} value={language} onChange={(e) => setLanguage(e.target.value)}>
          {SPEECH_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {SUGGESTED_QUESTIONS.map((q) => (
          <button key={q} className="button button-small button-outline" onClick={() => sendCommandOrQuestion(q)}>
            {q}
          </button>
        ))}
      </div>

      <div className="portal-card">
        <div className="ds-chat-log">
          {messages.map((m, idx) => (
            <div key={idx} className={`ds-chat-bubble ${m.role === 'user' ? 'user' : 'bot'}`}>
              <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
              {m.meta && <small className="helper-text">{m.meta}</small>}
            </div>
          ))}
        </div>

        {pendingAction && (
          <div className="portal-card" style={{ background: '#f5f0df', borderColor: '#e0d3aa', marginTop: 12 }}>
            <span className="section-kicker">Owner Confirmation Required</span>
            <h3 style={{ margin: '6px 0' }}>{pendingAction.summary}</h3>
            {pendingAction.clarification_questions?.length > 0 && (
              <div className="warning-box" style={{ marginBottom: 10 }}>
                <AlertTriangle size={16} />
                <div>
                  {pendingAction.clarification_questions.map((q, i) => <div key={i}>{q}</div>)}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="button button-primary"
                disabled={busy || pendingAction.clarification_needed}
                onClick={confirmAction}
              >
                <Check size={15} /> Confirm & Execute
              </button>
              <button className="button button-outline" onClick={() => setPendingAction(null)}>Cancel</button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendCommandOrQuestion();
          }}
          style={{ display: 'flex', gap: 10, marginTop: 14 }}
        >
          <button type="button" className="button button-outline" onClick={startVoice} disabled={!langMeta.voiceSupported || listening}>
            {listening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
          <input
            className="field"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a business question or dictate a command..."
          />
          <button type="submit" className="button button-primary" disabled={busy}>
            <Send size={15} /> {busy ? '...' : 'Send'}
          </button>
        </form>
      </div>
    </>
  );
}

export function OwnerForecastingPage() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/api/ai/forecast').then(setData).catch((e) => showToast(e.message, 'error'));
  }, []);

  if (!data) return <div className="portal-card">Loading 7-day demand forecast...</div>;

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><TrendingUp size={14} /> 7-Day & Festival Demand Prediction</div>
          <h1>Demand Forecasting</h1>
          <p>{data.disclaimer}</p>
        </div>
        <span className="tag">{data.sales_records_analyzed} sales records analyzed</span>
      </div>

      {data.upcoming_festivals?.length > 0 && (
        <div className="portal-card">
          <div className="portal-card-head">
            <div><span className="section-kicker"><Calendar size={12} /> Seasonal Calendar</span><h2>Upcoming Festivals (Next 30 Days)</h2></div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {data.upcoming_festivals.map((f) => (
              <span key={f.name} className="tag tag-orange">{f.name} · {f.date} ({f.days_away}d away)</span>
            ))}
          </div>
        </div>
      )}

      <div className="portal-card">
        <div className="portal-card-head">
          <div><span className="section-kicker">Stock vs Expected 7-Day Demand</span><h2>Forecast Chart</h2></div>
        </div>
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={data.forecasts.slice(0, 10)}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5eae3" />
              <XAxis dataKey="product_name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="current_stock" name="Current Stock" fill="#789678" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expected_7d_demand" name="Expected 7d Demand" fill="#163b2d" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="portal-card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Product</th><th>Stock</th><th>7d Expected</th><th>Restock Qty</th><th>Confidence</th><th>Explanation</th></tr></thead>
            <tbody>
              {data.forecasts.map((f) => (
                <tr key={f.product_id}>
                  <td><strong>{f.product_name}</strong></td>
                  <td>{f.current_stock} {f.unit}</td>
                  <td><strong>{f.expected_7d_demand} {f.unit}</strong></td>
                  <td><strong style={{ color: f.suggested_restock_qty > 0 ? '#9b3e33' : '#2b6a43' }}>{f.suggested_restock_qty} {f.unit}</strong></td>
                  <td>{Math.round(f.confidence * 100)}%</td>
                  <td style={{ maxWidth: 320 }}>{f.explanation}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.forecasts.length && <div className="empty-state">Add products to generate demand forecasts.</div>}
        </div>
      </div>
    </>
  );
}

export function OwnerHealthPage() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/api/ai/business-health').then(setData).catch((e) => showToast(e.message, 'error'));
  }, []);

  if (!data) return <div className="portal-card">Analyzing business health...</div>;

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><HeartPulse size={14} /> Executive Shop Diagnostics</div>
          <h1>Business Health</h1>
          <p>Computed from verified orders, stock thresholds, and Udhaar balances.</p>
        </div>
        <span className="tag tag-green" style={{ fontSize: 14, padding: '8px 14px' }}>
          Score: {data.health_score}/100 · {data.health_band}
        </span>
      </div>

      <div className="mini-stat-grid">
        {data.factors.map((f) => (
          <div className="portal-card" key={f.area} style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{f.area}</strong>
              <StatusPill value={f.status} />
            </div>
            <p className="muted" style={{ marginTop: 8 }}>{f.detail}</p>
          </div>
        ))}
      </div>

      <div className="dashboard-grid" style={{ marginTop: 16 }}>
        <div className="portal-card">
          <h2>Recommended Actions</h2>
          <ul style={{ paddingLeft: 18, lineHeight: 1.8 }}>
            {data.recommendations.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        </div>
        <div className="portal-card">
          <h2>Best Sellers & Slow Movers</h2>
          <p className="muted"><strong>Top Selling:</strong> {data.best_selling.length ? data.best_selling.map((p) => `${p.product_name} (${money(p.revenue)})`).join(', ') : 'No sales yet'}</p>
          <p className="muted" style={{ marginTop: 10 }}><strong>Slow Moving:</strong> {data.slow_moving.length ? data.slow_moving.map((p) => p.product_name).join(', ') : 'None'}</p>
        </div>
      </div>
    </>
  );
}

export function OwnerReportsPage() {
  const { showToast } = useToast();
  const [days, setDays] = useState('30');
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get(`/api/reports/summary?days=${days}`).then(setData).catch((e) => showToast(e.message, 'error'));
  }, [days]);

  if (!data) return <div className="portal-card">Loading reports...</div>;

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><BarChart3 size={14} /> Financial, Sales & Inventory Analytics</div>
          <h1>Reports & Analytics</h1>
          <p>Real transaction reports with CSV & PDF export.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <select className="field" style={{ width: 'auto' }} value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last 1 year</option>
          </select>
          <button className="button button-outline" onClick={() => api.downloadFile(`/api/reports/export/csv?days=${days}`, 'dukaan-saathi-report.csv')}>
            <Download size={15} /> CSV
          </button>
          <button className="button button-primary" onClick={() => api.downloadFile(`/api/reports/export/pdf?days=${days}`, 'dukaan-saathi-report.pdf')}>
            <Download size={15} /> PDF
          </button>
        </div>
      </div>

      <div className="mini-stat-grid">
        <div className="mini-stat"><span><Activity size={17} /></span><small>Total Revenue</small><strong>{money(data.total_revenue)}</strong></div>
        <div className="mini-stat"><span><BarChart3 size={17} /></span><small>{data.known_profit != null ? 'Gross Profit (costed)' : 'Revenue (cost missing)'}</small><strong>{money(data.known_profit != null ? data.known_profit : data.total_revenue)}</strong></div>
        <div className="mini-stat"><span><TrendingUp size={17} /></span><small>Supplier Purchases</small><strong>{money(data.supplier_spend)}</strong></div>
      </div>

      <div className="portal-card">
        <h2>Daily Revenue (Last 7 Days)</h2>
        <div style={{ width: '100%', height: 240 }}>
          <ResponsiveContainer>
            <BarChart data={data.daily_sales}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5eae3" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val) => money(val)} />
              <Bar dataKey="revenue" fill="#163b2d" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="portal-card">
        <h2>Product Performance</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Product</th><th>Qty Sold</th><th>Revenue</th><th>Profit (if cost recorded)</th></tr></thead>
            <tbody>
              {data.product_performance.map((p) => (
                <tr key={p.product_id}>
                  <td><strong>{p.product_name}</strong></td>
                  <td>{p.quantity_sold}</td>
                  <td><strong>{money(p.revenue)}</strong></td>
                  <td>{p.profit != null ? money(p.profit) : 'Cost not set'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.product_performance.length && <div className="empty-state">No confirmed product sales in this period yet.</div>}
        </div>
      </div>
    </>
  );
}

export function OwnerNotificationsPage() {
  const { showToast } = useToast();
  const [notifs, setNotifs] = useState([]);

  const load = async () => {
    try {
      const res = await api.get('/api/notifications');
      setNotifs(res.notifications || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const scanAlerts = async () => {
    const res = await api.post('/api/notifications/generate-alerts');
    showToast(`Generated ${res.alerts_generated} smart alert(s).`, 'success');
    load();
  };

  const markRead = async (id) => {
    await api.post(`/api/notifications/${id}/read`);
    load();
  };

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><Bell size={14} /> Smart Alerts & Activity</div>
          <h1>Notifications</h1>
          <p>Low-stock alerts, incoming customer requests, and Udhaar dispute notices.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="button button-gold" onClick={scanAlerts}><Sparkles size={15} /> Scan Smart Alerts</button>
          <button className="button button-outline" onClick={() => api.post('/api/notifications/mark-all-read').then(load)}>Mark All Read</button>
        </div>
      </div>

      <div className="portal-card">
        {notifs.length ? notifs.map((n) => (
          <div className="request-row" key={n.id} style={{ opacity: n.is_read ? 0.65 : 1 }}>
            <div className="request-avatar"><Bell size={17} /></div>
            <div className="request-main">
              <strong>{n.title}</strong>
              <p>{n.message}</p>
              <small>{n.created_at ? new Date(n.created_at).toLocaleString('en-IN') : ''}</small>
            </div>
            {!n.is_read && <button className="button button-small button-outline" onClick={() => markRead(n.id)}>Mark Read</button>}
          </div>
        )) : <div className="empty-state">No notifications yet. Click Scan Smart Alerts to check inventory & orders.</div>}
      </div>
    </>
  );
}

export function OwnerSettingsPage() {
  const { shop, setShop } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: shop?.name || '',
    address: shop?.address || '',
    category: shop?.category || '',
    phone: shop?.phone || '',
    negative_stock_allowed: Boolean(shop?.negative_stock_allowed),
    whatsapp_opt_in: shop?.whatsapp_opt_in ?? true,
  });

  const save = async (e) => {
    e.preventDefault();
    try {
      const updated = await api.patch('/api/auth/shop', form);
      setShop(updated);
      showToast('Shop settings saved.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const copyCode = () => {
    if (!shop?.shop_code) return;
    navigator.clipboard?.writeText(shop.shop_code);
    showToast(`Copied Shop Code: ${shop.shop_code}`, 'success');
  };

  return (
    <>
      <div className="portal-heading">
        <div>
          <div className="eyebrow"><SettingsIcon size={14} /> Shop Profile & Invite Code</div>
          <h1>Settings</h1>
          <p>Share your Shop Code with customers so they can register and join your store.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="portal-card">
          <span className="section-kicker">Customer Invite Code</span>
          <h2 style={{ fontSize: 32, letterSpacing: 1 }}>{shop?.shop_code}</h2>
          <p className="muted">Customers must enter this code on the Customer Registration page to access your shop catalog and submit orders.</p>
          <button className="button button-gold" style={{ marginTop: 14 }} onClick={copyCode}>
            <Copy size={15} /> Copy Shop Code
          </button>
        </div>

        <form onSubmit={save} className="portal-card ds-stack">
          <span className="section-kicker">Shop Details & Policies</span>
          <label>Shop Name<input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Category<input className="field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required /></label>
          <label>Phone<input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Address<input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <input type="checkbox" checked={form.negative_stock_allowed} onChange={(e) => setForm({ ...form, negative_stock_allowed: e.target.checked })} />
            <span>Allow order confirmation even when stock goes negative</span>
          </label>
          <button type="submit" className="button button-primary">Save Settings</button>
        </form>
      </div>
    </>
  );
}
