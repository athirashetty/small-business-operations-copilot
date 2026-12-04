import React from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bot,
  Boxes,
  ClipboardList,
  FileText,
  HeartPulse,
  Home,
  LogOut,
  PackageCheck,
  Settings,
  Store,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import OwnerDashboardPage from '../pages/owner/OwnerDashboardPage.jsx';
import OwnerInventoryPage from '../pages/owner/OwnerInventoryPage.jsx';
import OwnerOrdersPage from '../pages/owner/OwnerOrdersPage.jsx';
import OwnerCustomersPage from '../pages/owner/OwnerCustomersPage.jsx';
import OwnerQuotationsBillsPage from '../pages/owner/OwnerQuotationsBillsPage.jsx';
import OwnerUdhaarPage from '../pages/owner/OwnerUdhaarPage.jsx';
import { OwnerPurchaseOrdersPage, OwnerSuppliersPage } from '../pages/owner/OwnerSuppliersPage.jsx';
import {
  OwnerAssistantPage,
  OwnerForecastingPage,
  OwnerHealthPage,
  OwnerNotificationsPage,
  OwnerReportsPage,
  OwnerSettingsPage,
} from '../pages/owner/OwnerAIPages.jsx';

const OWNER_NAV = [
  ['Dashboard', 'dashboard', Home],
  ['Products & Inventory', 'inventory', Boxes],
  ['Orders & Requests', 'requests', ClipboardList],
  ['Customers', 'customers', Users],
  ['Quotations & Billing', 'quotations', FileText],
  ['Udhaar & Payments', 'payments', Wallet],
  ['Suppliers', 'suppliers', Truck],
  ['Purchase Orders', 'purchase-orders', PackageCheck],
  ['AI Business Assistant', 'assistant', Bot],
  ['Demand Forecasting', 'forecasting', TrendingUp],
  ['Business Health', 'health', HeartPulse],
  ['Reports & Analytics', 'reports', BarChart3],
  ['Notifications', 'notifications', Bell],
  ['Settings', 'settings', Settings],
];

export default function OwnerPortal() {
  const { user, shop, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const slug = location.pathname.split('/')[2] || 'dashboard';
  const pageTitle = OWNER_NAV.find((item) => item[1] === slug)?.[0] || 'Dashboard';

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const initials = (user?.name || 'DS')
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
            <span className="brand-caption">Owner workspace</span>
          </span>
        </div>

        <div className="nav-label">Manage your shop</div>
        <nav className="nav-list ds-nav-scroll">
          {OWNER_NAV.map(([label, path, Icon]) => (
            <NavLink
              key={path}
              to={`/owner/${path}`}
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
          <span>{shop?.name}<br />Code: {shop?.shop_code}</span>
        </div>

        <button className="nav-item logout-item" onClick={handleLogout}>
          <span className="nav-icon"><LogOut size={17} /></span>
          <span className="nav-text">Logout</span>
        </button>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="topbar-context">
            <span className="topbar-overline">Owner portal</span>
            <span className="breadcrumb"><Store size={14} /> {pageTitle}</span>
          </div>
          <div className="topbar-right">
            <span className="tag tag-green">{shop?.shop_code}</span>
            <button className="button button-small button-outline ds-mobile-logout" onClick={handleLogout}>
              <LogOut size={13} /> Logout
            </button>
            <span className="avatar" title={user?.name}>{initials}</span>
          </div>
        </header>

        <div className="content">
          <Routes>
            <Route path="dashboard" element={<OwnerDashboardPage />} />
            <Route path="inventory" element={<OwnerInventoryPage />} />
            <Route path="requests" element={<OwnerOrdersPage />} />
            <Route path="customers" element={<OwnerCustomersPage />} />
            <Route path="quotations" element={<OwnerQuotationsBillsPage />} />
            <Route path="payments" element={<OwnerUdhaarPage />} />
            <Route path="suppliers" element={<OwnerSuppliersPage />} />
            <Route path="purchase-orders" element={<OwnerPurchaseOrdersPage />} />
            <Route path="assistant" element={<OwnerAssistantPage />} />
            <Route path="forecasting" element={<OwnerForecastingPage />} />
            <Route path="health" element={<OwnerHealthPage />} />
            <Route path="reports" element={<OwnerReportsPage />} />
            <Route path="notifications" element={<OwnerNotificationsPage />} />
            <Route path="settings" element={<OwnerSettingsPage />} />
            <Route path="*" element={<Navigate to="/owner/dashboard" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}
