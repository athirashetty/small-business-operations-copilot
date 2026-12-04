import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  History,
  IndianRupee,
  Mic,
  Package,
  Plus,
  Settings,
  ShoppingCart,
  Store,
  Users,
  Volume2,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import StatusPill from '../../components/StatusPill.jsx';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function OwnerDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await api.get('/api/dashboard/owner');
      setData(res);
    } catch (err) {
      showToast(err.message || 'Unable to load dashboard', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <div className="portal-card">Loading shop dashboard...</div>;
  if (!data) return <div className="portal-card">Unable to load dashboard.</div>;

  const m = data.metrics || {};
  const ownerDisplayName = user?.name || 'Shop Owner';
  const weeklyDeltaPct =
    m.prev_week_revenue > 0
      ? Math.round(((m.this_week_revenue - m.prev_week_revenue) / m.prev_week_revenue) * 100)
      : null;

  const primaryCards = [
    {
      label: "Today's Revenue",
      value: money(m.today_revenue),
      badge: weeklyDeltaPct !== null ? `${weeklyDeltaPct >= 0 ? '↑ +' : '↓ '}${weeklyDeltaPct}% vs last wk` : 'Live today',
      badgeTone: weeklyDeltaPct !== null && weeklyDeltaPct < 0 ? 'danger' : 'success',
      icon: IndianRupee,
      tone: 'green',
    },
    {
      label: 'Total Sales',
      value: money(m.total_revenue),
      badge: `${m.completed_orders || 0} completed`,
      badgeTone: 'success',
      icon: CheckCircle2,
      tone: 'sage',
    },
    {
      label: 'Pending Review',
      value: m.pending_orders ?? 0,
      badge: `${m.total_orders || 0} total orders`,
      badgeTone: 'warning',
      icon: Clock3,
      tone: 'gold',
    },
    {
      label: 'Outstanding Udhaar',
      value: money(m.outstanding_udhaar),
      badge: `${m.low_stock_count || 0} low-stock alerts`,
      badgeTone: (m.outstanding_udhaar || 0) > 0 ? 'warning' : 'success',
      icon: Wallet,
      tone: 'stone',
    },
  ];

  const secondaryMetrics = [
    { label: 'Total Orders', value: m.total_orders ?? 0, icon: ClipboardList },
    { label: 'Completed Orders', value: m.completed_orders ?? 0, icon: BadgeCheck },
    { label: 'Total Customers', value: m.total_customers ?? 0, icon: Users },
    { label: 'Low-Stock Items', value: m.low_stock_count ?? 0, icon: AlertTriangle },
    { label: 'Inventory Value', value: money(m.inventory_value), icon: Boxes },
    { label: 'Pending Bills', value: money(m.pending_payments), icon: FileText },
  ];

  return (
    <>
      <section className="welcome-row">
        <div>
          <div className="eyebrow">Shop Code: {data.shop?.shop_code} · {data.shop?.name}</div>
          <h1>Namaste, {ownerDisplayName}!</h1>
          <p>Let&apos;s turn customer requests into accurate quotations, bills, and smooth inventory operations.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="button button-outline"
            onClick={() => navigate('/owner/assistant')}
            title="Voice & AI Business Assistant"
          >
            <Volume2 size={16} /> Voice Copilot
          </button>
          <button className="button button-primary" onClick={() => navigate('/owner/requests')}>
            <Plus size={16} /> New Request
          </button>
        </div>
      </section>

      <section className="dashboard-hero">
        <div className="hero-copy">
          <div className="hero-overline">
            <span className="hero-mark"><Store size={17} /></span> DUKAAN SAATHI · YOUR SMART BUSINESS PARTNER
          </div>
          <h2>Smart help for your business</h2>
          <p>
            Enter a customer request or voice command to check stock, prepare verified quotations, and track Udhaar.
            This week&apos;s revenue: <strong>{money(m.this_week_revenue)}</strong> (last week: {money(m.prev_week_revenue)}).
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="button button-gold" onClick={() => navigate('/owner/requests')}>
              <Plus size={16} /> New Request <ArrowRight size={15} />
            </button>
            <button className="button button-light" onClick={() => navigate('/owner/assistant')}>
              <Mic size={15} /> Ask AI / Voice Command
            </button>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-art-circle">
            <ShoppingCart size={54} strokeWidth={1.4} />
          </div>
          <span className="hero-art-leaf">✳</span>
          <span className="hero-art-caption">YOUR SHOP.<br />OUR SUPPORT.</span>
        </div>
      </section>

      <section className="stat-grid">
        {primaryCards.map(({ label, value, badge, badgeTone, icon: Icon, tone }) => (
          <article key={label} className={`stat-card stat-${tone}`}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="stat-icon"><Icon size={19} /></span>
              <span className={`tag tag-${badgeTone === 'danger' ? 'red' : badgeTone === 'warning' ? 'gold' : 'green'}`}>
                {badge}
              </span>
            </div>
            <span className="stat-label">{label}</span>
            <strong className="stat-number" style={{ fontSize: 24 }}>{value}</strong>
          </article>
        ))}
      </section>

      <section className="mini-stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        {secondaryMetrics.map(({ label, value, icon: Icon }) => (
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
            <div>
              <span className="section-kicker">Live shop feed</span>
              <h2>Recent Activity</h2>
            </div>
            <button className="text-link" onClick={() => navigate('/owner/requests')}>
              View All <ArrowRight size={15} />
            </button>
          </div>
          {data.recent_orders?.length ? (
            <div className="activity-list">
              {data.recent_orders.map((o) => {
                const isCancelled = o.status === 'cancelled';
                const isPending = o.status === 'request_submitted' || o.status === 'awaiting_owner_confirmation';
                return (
                  <div className="activity-row" key={o.id}>
                    <span
                      className="activity-icon"
                      style={
                        isCancelled
                          ? { background: '#fde8e8', color: '#9b1c1c' }
                          : isPending
                          ? { background: '#f5ecd8', color: '#8a6f2e' }
                          : undefined
                      }
                    >
                      {isCancelled ? <XCircle size={16} /> : isPending ? <Clock3 size={16} /> : <CheckCircle2 size={16} />}
                    </span>
                    <div className="activity-copy">
                      <strong>{o.order_number} · {o.customer_name}</strong>
                      <span>{money(o.total)} · {o.item_count ? `${o.item_count} items` : 'Order entry'}</span>
                    </div>
                    <div className="activity-meta">
                      <StatusPill value={o.status} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state">
              No recent activity yet. Share Shop Code <strong>{data.shop?.shop_code}</strong> with customers or create a new request.
            </div>
          )}
        </section>

        <section className="panel quick-panel">
          <div className="panel-head">
            <div>
              <span className="section-kicker">Shortcuts</span>
              <h2>Quick Actions</h2>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            {[
              ['View Inventory', 'Stock & thresholds', '/owner/inventory', Package],
              ['Check Prices', 'Quotations & billing', '/owner/quotations', BarChart3],
              ['Order History', 'Track & fulfill orders', '/owner/requests', History],
              ['Settings', 'Shop & preferences', '/owner/settings', Settings],
            ].map(([title, note, path, Icon]) => (
              <button
                key={path}
                className="quick-action"
                style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 16, gap: 8 }}
                onClick={() => navigate(path)}
              >
                <span className="quick-icon"><Icon size={18} /></span>
                <span className="quick-copy">
                  <strong>{title}</strong>
                  <small>{note}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="dashboard-grid" style={{ marginTop: 18 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="section-kicker">Last 7 days</span>
              <h2>Sales &amp; Revenue Overview</h2>
            </div>
            <button className="text-link" onClick={() => navigate('/owner/reports')}>
              Full reports <ArrowRight size={15} />
            </button>
          </div>
          <div style={{ width: '100%', height: 230 }}>
            <ResponsiveContainer>
              <BarChart data={m.daily_sales || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5eae3" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => money(val)} />
                <Bar dataKey="revenue" fill="#163b2d" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="section-kicker">Stock alerts &amp; business health</span>
              <h2>Low-Stock Products</h2>
            </div>
            <button className="text-link" onClick={() => navigate('/owner/health')}>
              Business Health <ArrowRight size={14} />
            </button>
          </div>
          {m.low_stock_products?.length ? (
            <div className="activity-list">
              {m.low_stock_products.slice(0, 5).map((p) => (
                <div className="activity-row" key={p.id}>
                  <span className="activity-icon" style={{ background: '#f5ecd8', color: '#8a6f2e' }}>
                    <AlertTriangle size={16} />
                  </span>
                  <div className="activity-copy">
                    <strong>{p.name}</strong>
                    <span>Reorder threshold: {p.threshold} {p.unit}</span>
                  </div>
                  <div className="activity-meta">
                    <StatusPill value={`${p.stock} ${p.unit} left`} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">All products are above their low-stock thresholds.</div>
          )}
        </section>
      </div>
    </>
  );
}
