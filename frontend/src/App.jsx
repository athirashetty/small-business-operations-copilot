import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import LandingPage from './pages/LandingPage.jsx';
import {
  CustomerRegisterPage,
  ForgotPasswordPage,
  LoginPage,
  OwnerRegisterPage,
} from './pages/AuthPages.jsx';
import OwnerPortal from './portals/OwnerPortal.jsx';
import CustomerPortal from './portals/CustomerPortal.jsx';

function ProtectedPortal({ expectedRole, children }) {
  const { loading, user } = useAuth();
  if (loading) {
    return (
      <main className="login-shell">
        <div className="login-card" style={{ textAlign: 'center' }}>Loading session...</div>
      </main>
    );
  }
  if (!user) {
    return <Navigate to={`/login/${expectedRole}`} replace />;
  }
  if (user.role !== expectedRole) {
    return <Navigate to={user.role === 'owner' ? '/owner/dashboard' : '/customer/dashboard'} replace />;
  }
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login/owner" element={<LoginPage role="owner" />} />
            <Route path="/login/customer" element={<LoginPage role="customer" />} />
            <Route path="/register/owner" element={<OwnerRegisterPage />} />
            <Route path="/register/customer" element={<CustomerRegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route
              path="/owner/*"
              element={
                <ProtectedPortal expectedRole="owner">
                  <OwnerPortal />
                </ProtectedPortal>
              }
            />
            <Route
              path="/customer/*"
              element={
                <ProtectedPortal expectedRole="customer">
                  <CustomerPortal />
                </ProtectedPortal>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
