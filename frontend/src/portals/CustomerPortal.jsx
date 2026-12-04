import React from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bot,
  Boxes,
  FileText,
  Home,
  LogOut,
  MessageCircle,
  Send,
  ShoppingBag,
  Store,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  CustomerAssistantPage,
  CustomerContactPage,
  CustomerDashboardPage,
  CustomerNotificationsPage,
  CustomerOrdersPage,
  CustomerPaymentsPage,
  CustomerProfilePage,
  CustomerQuotationsBillsPage,
  CustomerRequestsPage,
  CustomerShopPage,
} from '../pages/customer/CustomerPages.jsx';

const CUSTOMER_NAV = [
  ['Dashboard', 'dashboard', Home],
  ['Shop / Products', 'shop', ShoppingBag],
  ['My Requests', 'requests', Send],
  ['My Orders', 'orders', Boxes],
  ['Quotations & Bills', 'quotations', FileText],
  ['Payments & Udhaar', 'payments', Wallet],
  ['AI Customer Assistant', 'assistant', Bot],
  ['Notifications', 'notifications', Bell],
  ['My Profile', 'profile', UserRound],
  ['Contact Shop', 'contact', MessageCircle],
];

export default function CustomerPortal() {
  const { user, shop, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const slug = location.pathname.split('/')[2] || 'dashboard';
  const pageTitle = CUSTOMER_NAV.find((item) => item[1] === slug)?.[0] || 'Dashboard';

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const initials = (user?.name || 'CU')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark"><Store size={21} /></span>
          <span className="brand-copy">
            <span className="brand-name">Dukaan Saathi</span>
            <span className="brand-caption">Customer space</span>
          </span>
        </div>

        <div className="nav-label">Your shop</div>
        <nav className="nav-list ds-nav-scroll">
          {CUSTOMER_NAV.map(([label, path, Icon]) => (
            <NavLink
              key={path}
              to={`/customer/${path}`}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              title={label}
            >
              <span className="nav-icon"><Icon size={17} /></span>
              <span className="nav-text">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-note">
          <Store size={15} />
          <span>{shop?.name}<br />Connected shop</span>
        </div>

        <button className="nav-item logout-item" onClick={handleLogout}>
          <span className="nav-icon"><LogOut size={17} /></span>
          <span className="nav-text">Logout</span>
        </button>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="topbar-context">
            <span className="topbar-overline">Customer portal</span>
            <span className="breadcrumb"><Store size={14} /> {pageTitle}</span>
          </div>
          <div className="topbar-right">
            <span className="tag">{shop?.name}</span>
            <button className="button button-small button-outline ds-mobile-logout" onClick={handleLogout}>
              <LogOut size={13} /> Logout
            </button>
            <span className="avatar" title={user?.name}>{initials}</span>
          </div>
        </header>

        <div className="content">
          <Routes>
            <Route path="dashboard" element={<CustomerDashboardPage />} />
            <Route path="shop" element={<CustomerShopPage />} />
            <Route path="requests" element={<CustomerRequestsPage />} />
            <Route path="orders" element={<CustomerOrdersPage />} />
            <Route path="quotations" element={<CustomerQuotationsBillsPage />} />
            <Route path="payments" element={<CustomerPaymentsPage />} />
            <Route path="assistant" element={<CustomerAssistantPage />} />
            <Route path="notifications" element={<CustomerNotificationsPage />} />
            <Route path="profile" element={<CustomerProfilePage />} />
            <Route path="contact" element={<CustomerContactPage />} />
            <Route path="*" element={<Navigate to="/customer/dashboard" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}
