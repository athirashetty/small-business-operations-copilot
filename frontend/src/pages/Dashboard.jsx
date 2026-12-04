import { ArrowRight, AlertTriangle, ClipboardList, FileText, Package, Plus, Sparkles, TrendingUp } from 'lucide-react';

const quickActions = [
  { title: 'New request', note: 'Add a customer order', page: 'New Request', icon: ClipboardList },
  { title: 'Check stock', note: 'Browse your shelves', page: 'Inventory', icon: Package },
  { title: 'Review quote', note: 'One draft to decide', page: 'Quotations', icon: FileText },
  { title: 'Order history', note: 'See recent orders', page: 'Order History', icon: TrendingUp },
];

export default function Dashboard({ onNavigate }) {
  return (
    <>
      <section className="dashboard-hero">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={15} /> Your dukaan, in good hands</div>
          <h1>Chhoti dukaan.<br />Bade sapne.</h1>
          <p>Your friendly business sidekick is ready. Keep customer requests, stock and orders moving—all in one place.</p>
          <button className="button button-primary" onClick={() => onNavigate('New Request')}><Plus size={18} /> Create a request <ArrowRight size={16} /></button>
        </div>
        <div className="hero-sticker" aria-hidden="true"><span>Good day<br />to grow!</span></div>
      </section>

      <section className="stat-grid" aria-label="Shop summary" style={{ marginTop: 24 }}>
        <article className="stat-card"><span className="stat-icon"><ClipboardList size={19} /></span><div className="stat-label">Requests today</div><div className="stat-number">04</div></article>
        <article className="stat-card"><span className="stat-icon"><FileText size={19} /></span><div className="stat-label">Awaiting your review</div><div className="stat-number">01</div></article>
        <article className="stat-card"><span className="stat-icon"><AlertTriangle size={19} /></span><div className="stat-label">Need a restock</div><div className="stat-number">02</div></article>
      </section>

      <div className="dashboard-grid">
        <section className="panel" style={{ padding: 21 }}>
          <div className="panel-head"><div><div className="section-kicker">Make it happen</div><h2>Quick actions</h2></div><span className="tag">4 shortcuts</span></div>
          <div className="quick-grid">
            {quickActions.map(({ title, note, page, icon: Icon }) => <button key={page} className="quick-action" onClick={() => onNavigate(page)}><span><Icon size={19} /><strong>{title}</strong><small>{note}</small></span><ArrowRight size={17} /></button>)}
          </div>
        </section>
        <section className="panel" style={{ padding: 21 }}>
          <div className="panel-head"><div><div className="section-kicker">Don't run out</div><h2>Low-stock watch</h2></div><button className="button icon-button" onClick={() => onNavigate('Inventory')} aria-label="Open inventory"><ArrowRight size={18} /></button></div>
          <div className="alert-row"><span className="alert-symbol">!</span><div><strong>Milk</strong><small>Only 3 litres left</small></div><span className="tag tag-orange">Restock</span></div>
          <div className="alert-row"><span className="alert-symbol">!</span><div><strong>Sugar</strong><small>Only 5 kg left</small></div><span className="tag tag-yellow">Low</span></div>
        </section>
      </div>

      <section className="panel" style={{ padding: 21, marginTop: 20 }}>
        <div className="panel-head"><div><div className="section-kicker">Fresh from the counter</div><h2>Recent activity</h2></div><button className="button" onClick={() => onNavigate('Order History')}>See order history <ArrowRight size={16} /></button></div>
        <div className="activity-row"><span className="activity-symbol"><FileText size={17} /></span><div><strong>Rahul's quotation is ready to review</strong><small>Rice, cooking oil and sugar · Just now</small></div><span className="tag tag-yellow">Needs review</span></div>
        <div className="activity-row"><span className="activity-symbol"><Package size={17} /></span><div><strong>Stock is getting low on two items</strong><small>Milk and sugar · Check inventory</small></div><span className="tag tag-orange">Heads up</span></div>
      </section>
    </>
  );
}
