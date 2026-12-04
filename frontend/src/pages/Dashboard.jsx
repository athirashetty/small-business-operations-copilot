import { ArrowRight, BadgeCheck, ClipboardList, Clock3, FileText, History, Package, Plus, Store, XCircle } from 'lucide-react';
import { orders } from './OrderHistory.jsx';

const quickActions = [
  { title: 'New Request', note: 'Record a customer order', page: 'New Request', icon: ClipboardList },
  { title: 'Inventory', note: 'Check products and stock', page: 'Inventory', icon: Package },
  { title: 'Review Quotation', note: 'Open the draft quote', page: 'Quotations', icon: FileText },
  { title: 'Order History', note: 'Browse sample orders', page: 'Order History', icon: History },
];

export default function Dashboard({ onNavigate }) {
  const count = (status) => orders.filter((order) => order.status === status).length;
  const stats = [
    { label: 'Total Requests', value: orders.length, icon: ClipboardList, tone: 'sage' },
    { label: 'Approved', value: count('Approved'), icon: BadgeCheck, tone: 'green' },
    { label: 'Pending Review', value: count('Pending'), icon: Clock3, tone: 'gold' },
    { label: 'Rejected', value: count('Rejected'), icon: XCircle, tone: 'stone' },
  ];

  return (
    <>
      <section className="welcome-row">
        <div><div className="eyebrow">Your shop at a glance</div><h1>Welcome back, Shopkeeper</h1><p>A clear view of the day, with a little help for what comes next.</p></div>
        <span className="demo-chip">Sample data</span>
      </section>

      <section className="dashboard-hero">
        <div className="hero-copy">
          <div className="hero-overline"><span className="hero-mark"><Store size={17} /></span> DUKAAN SAATHI</div>
          <h2>Your trusted partner<br />for a thriving dukaan.</h2>
          <p>Keep customer requests, stock and orders organized in one thoughtful workspace.</p>
          <button className="button button-gold" onClick={() => onNavigate('New Request')}><Plus size={17} /> Create New Request <ArrowRight size={15} /></button>
        </div>
        <div className="hero-art" aria-hidden="true"><div className="hero-art-circle"><Store size={58} strokeWidth={1.2} /></div><span className="hero-art-leaf">✳</span><span className="hero-art-caption">GROW<br />STEADILY</span></div>
      </section>

      <section className="stat-grid" aria-label="Request summary">
        {stats.map(({ label, value, icon: Icon, tone }) => <article key={label} className={`stat-card stat-${tone}`}><span className="stat-icon"><Icon size={19} strokeWidth={1.8} /></span><span className="stat-label">{label}</span><strong className="stat-number">{value}</strong></article>)}
      </section>

      <div className="dashboard-grid">
        <section className="panel activity-panel">
          <div className="panel-head"><div><span className="section-kicker">Latest orders</span><h2>Recent Activity</h2></div><button className="text-link" onClick={() => onNavigate('Order History')}>View all <ArrowRight size={15} /></button></div>
          <div className="activity-list">
            {orders.slice(0, 4).map((order) => <div className="activity-row" key={order.id}><span className="activity-icon"><FileText size={17} /></span><div className="activity-copy"><strong>{order.customer}</strong><span>{order.items}</span></div><div className="activity-meta"><span className={`status-pill status-${order.status.toLowerCase()}`}>{order.status}</span><small>{order.date}</small></div></div>)}
          </div>
          <p className="sample-note">Activity shown uses the existing sample orders.</p>
        </section>
        <section className="panel quick-panel">
          <div className="panel-head"><div><span className="section-kicker">At your fingertips</span><h2>Quick Actions</h2></div></div>
          <div className="quick-list">{quickActions.map(({ title, note, page, icon: Icon }) => <button key={page} className="quick-action" onClick={() => onNavigate(page)}><span className="quick-icon"><Icon size={17} /></span><span className="quick-copy"><strong>{title}</strong><small>{note}</small></span><ArrowRight size={15} className="quick-arrow" /></button>)}</div>
        </section>
      </div>
    </>
  );
}
