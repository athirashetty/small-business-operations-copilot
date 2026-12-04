import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Boxes,
  ClipboardList,
  Clock3,
  IndianRupee,
  Package,
  Plus,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import StatusPill from '../../components/StatusPill.jsx';
import { api } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function OwnerDashboardPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await api.get('/api/dashboard/owner');
      setData(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <div className="portal-card">Loading shop dashboard...</div>;
  if (!data) return <div className="portal-card">Unable to load dashboard.</div>;

  const m = data.metrics;
  const stats = [
    { label: "Today's Revenue", value: money(m.today_revenue), icon: IndianRupee, tone: 'green' },
    { label: 'Total Sales', value: money(m.total_revenue), icon: BadgeCheck, tone: 'sage' },
    { label: 'Pending Orders', value: m.pending_orders, icon: Clock3, tone: 'gold' },
    { label: 'Outstanding Udhaar', value: money(m.outstanding_udhaar), icon: Wallet, tone: 'stone' },
  ];

  const secondary = [
    { label: 'Total Orders', value: m.total_orders, icon: ClipboardList },
    { label: 'Completed Orders', value: m.completed_orders, icon: BadgeCheck },
    { label: 'Total Customers', value: m.total_customers, icon: Users },
    { label: 'Low-Stock Items', value: m.low_stock_count, icon: AlertTriangle },
    { label: 'Inventory Value', value: money(m.inventory_value), icon: Boxes },
    { label: 'Pending Bills', value: money(m.pending_payments), icon: Wallet },
  ];

  return (
    <>
      <section className="welcome-row">
        <div>
          <div className="eyebrow">Your shop at a glance · Code: {data.shop.shop_code}</div>
          <h1>{data.shop.name}</h1>
          <p>Live business figures calculated directly from your shop database.</p>
        </div>
        <button className="button button-primary" onClick={() => navigate('/owner/requests')}>
          <Plus size={16} /> New Order / Request
        </button>
      </section>

      <section className="dashboard-hero">
        <div className="hero-copy">
          <div className="hero-overline"><span className="hero-mark"><Store size={17} /></span> DUKAAN SAATHI</div>
          <h2>Your Smart<br />Business Partner.</h2>
          <p>
            Weekly revenue: <strong>{money(m.this_week_revenue)}</strong> (previous week: {money(m.prev_week_revenue)}).
            Ask Dukaan Saathi AI or use voice commands to manage daily operations faster.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="button button-gold" onClick={() => navigate('/owner/assistant')}>
              Open AI Copilot <ArrowRight size={15} />
            </button>
            <button className="button button-light" onClick={() => navigate('/owner/forecasting')}>
              7-Day Forecast
            </button>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-art-circle"><Store size={58} strokeWidth={1.2} /></div>
          <span className="hero-art-leaf">✳</span>
          <span className="hero-art-caption">GROW<br />STEADILY</span>
        </div>
      </section>

      <section className="stat-grid">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <article key={label} className={`stat-card stat-${tone}`}>
            <span className="stat-icon"><Icon size={19} /></span>
            <span className="stat-label">{label}</span>
            <strong className="stat-number" style={{ fontSize: 24 }}>{value}</strong>
          </article>
        ))}
      </section>

      <section className="mini-stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        {secondary.map(({ label, value, icon: Icon }) => (
          <div className="mini-stat" key={label}>
            <span><Icon size={17} /></span>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </section>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div><span className="section-kicker">Last 7 days</span><h2>Daily Revenue Trend</h2></div>
            <button className="text-link" onClick={() => navigate('/owner/reports')}>Full reports <ArrowRight size={15} /></button>
          </div>
          <div style={{ width: '100%', height: 230 }}>
            <ResponsiveContainer>
              <BarChart data={m.daily_sales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5eae3" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => money(val)} />
                <Bar dataKey="revenue" fill="#163b2d" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel quick-panel">
          <div className="panel-head">
            <div><span className="section-kicker">At your fingertips</span><h2>Quick Actions</h2></div>
          </div>
          <div className="quick-list">
            {[
              ['Products & Inventory', 'Manage catalog & stock levels', '/owner/inventory', Package],
              ['Orders & Requests', 'Confirm incoming requests', '/owner/requests', ClipboardList],
              ['Quotations & Billing', 'Create quotes & PDF bills', '/owner/quotations', BadgeCheck],
              ['Udhaar & Payments', 'Record credit or payments', '/owner/payments', Wallet],
              ['Business Health', 'AI health score & insights', '/owner/health', Store],
            ].map(([title, note, path, Icon]) => (
              <button key={path} className="quick-action" onClick={() => navigate(path)}>
                <span className="quick-icon"><Icon size={17} /></span>
                <span className="quick-copy"><strong>{title}</strong><small>{note}</small></span>
                <ArrowRight size={15} className="quick-arrow" />
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="dashboard-grid" style={{ marginTop: 18 }}>
        <section className="panel">
          <div className="panel-head">
            <div><span className="section-kicker">Latest activity</span><h2>Recent Orders</h2></div>
            <button className="text-link" onClick={() => navigate('/owner/requests')}>View all <ArrowRight size={14} /></button>
          </div>
          {data.recent_orders.length ? (
            <div className="activity-list">
              {data.recent_orders.map((o) => (
                <div className="activity-row" key={o.id}>
                  <span className="activity-icon"><ClipboardList size={16} /></span>
                  <div className="activity-copy">
                    <strong>{o.order_number} · {o.customer_name}</strong>
                    <span>{money(o.total)}</span>
                  </div>
                  <div className="activity-meta">
                    <StatusPill value={o.status} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">No orders yet. Create one or invite customers using your Shop Code: <strong>{data.shop.shop_code}</strong>.</div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div><span className="section-kicker">Stock alerts</span><h2>Low-Stock Products</h2></div>
            <button className="text-link" onClick={() => navigate('/owner/purchase-orders')}>Reorder <ArrowRight size={14} /></button>
          </div>
          {m.low_stock_products.length ? (
            <div className="activity-list">
              {m.low_stock_products.slice(0, 5).map((p) => (
                <div className="activity-row" key={p.id}>
                  <span className="activity-icon" style={{ background: '#f5ecd8', color: '#8a6f2e' }}><AlertTriangle size={16} /></span>
                  <div className="activity-copy">
                    <strong>{p.name}</strong>
                    <span>Threshold: {p.threshold} {p.unit}</span>
                  </div>
                  <div className="activity-meta">
                    <StatusPill value={`${p.stock} ${p.unit} left`} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">All products are comfortably stocked.</div>
          )}
        </section>
      </div>
    </>
  );
}
