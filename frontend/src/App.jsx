import React, { useState } from 'react';
import { ArrowUpRight, ClipboardList, FileText, History, Package, Sparkles, Store } from 'lucide-react';
import Dashboard from './pages/Dashboard.jsx';
import NewRequest from './pages/NewRequest.jsx';
import Inventory from './pages/Inventory.jsx';
import ReviewQuotation from './pages/ReviewQuotation.jsx';
import OrderHistory from './pages/OrderHistory.jsx';

const pages = [
  { title: 'Dashboard', icon: Store },
  { title: 'New Request', icon: ClipboardList },
  { title: 'Inventory', icon: Package },
  { title: 'Quotations', icon: FileText },
  { title: 'Order History', icon: History },
];

export default function App() {
  const [activePage, setActivePage] = useState('Dashboard');
  const navigate = (page) => setActivePage(page);
  const pageClass = `content content-${activePage.toLowerCase().replaceAll(' ', '-')}`;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Store size={23} strokeWidth={2.7} /></div>
          <div className="brand-copy">
            <div className="brand-name">Dukaan Saathi</div>
            <div className="brand-caption">Your shop sidekick</div>
          </div>
        </div>
        <div className="nav-label">Workspace</div>
        <nav className="nav-list" aria-label="Main navigation">
          {pages.map(({ title, icon: Icon }) => (
            <button key={title} className={`nav-item ${activePage === title ? 'active' : ''}`} onClick={() => navigate(title)} aria-current={activePage === title ? 'page' : undefined} title={title}>
              <span className="nav-icon"><Icon size={19} strokeWidth={2.4} /></span>
              <span className="nav-text">{title}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-note"><strong><Sparkles size={14} /> Made for your dukaan</strong>Smart help for the little things that keep a big business moving.</div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">Workspace <ArrowUpRight size={13} /> <strong>{activePage}</strong></div>
          <div className="topbar-right"><div className="live-pill"><span className="live-dot" /> Demo workspace</div><div className="avatar" aria-label="Shopkeeper">S</div></div>
        </header>
        <main className={pageClass}>
          {activePage === 'Dashboard' && <Dashboard onNavigate={navigate} />}
          {activePage === 'New Request' && <NewRequest onBack={() => navigate('Dashboard')} />}
          {activePage === 'Inventory' && <Inventory onBack={() => navigate('Dashboard')} />}
          {activePage === 'Quotations' && <ReviewQuotation onBack={() => navigate('Dashboard')} />}
          {activePage === 'Order History' && <OrderHistory onBack={() => navigate('Dashboard')} />}
        </main>
      </div>
    </div>
  );
}
