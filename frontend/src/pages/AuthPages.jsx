import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, KeyRound, Store, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';

export function LoginPage({ role }) {
  const isOwner = role === 'owner';
  const navigate = useNavigate();
  const { login } = useAuth();
  const { showToast } = useToast();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login({ identifier, password, expected_role: role });
      showToast(`Signed in as ${isOwner ? 'Shop Owner' : 'Customer'}.`, 'success');
      navigate(isOwner ? '/owner/dashboard' : '/customer/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-shell">
      <Link className="back-link" to="/"><ArrowLeft size={16} /> Back to home</Link>
      <section className="login-card">
        <span className="login-icon">{isOwner ? <Store /> : <UserRound />}</span>
        <span className="eyebrow">Dukaan Saathi</span>
        <h1>{isOwner ? 'Owner Sign In' : 'Customer Sign In'}</h1>
        <p>{isOwner ? 'Manage your shop, inventory, orders, Udhaar, and AI insights.' : 'Browse your shop, submit requests, track orders, and check your Udhaar.'}</p>

        <form onSubmit={onSubmit} className="login-form">
          <label>
            Email or Phone
            <input
              className="field"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter your email or phone"
              required
            />
          </label>
          <label>
            Password
            <input
              className="field"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </label>
          {error && <p className="form-notice" role="alert" style={{ color: '#8e3830', background: '#faece9' }}>{error}</p>}
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? 'Signing in...' : 'Sign in'} <ArrowRight size={15} />
          </button>
        </form>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
          <Link className="login-backend-link" to="/forgot-password">Forgot password?</Link>
          <Link className="login-backend-link" to={isOwner ? '/register/owner' : '/register/customer'}>
            {isOwner ? 'Register new shop' : 'Create customer account'}
          </Link>
        </div>

        <div className="demo-login">
          <span className="demo-label">Wrong portal?</span>
          <p style={{ marginBottom: 8 }}>
            {isOwner
              ? 'Customers must sign in through the separate Customer Portal.'
              : 'Shop owners must sign in through the separate Owner Portal.'}
          </p>
          <Link className="button button-outline" to={isOwner ? '/login/customer' : '/login/owner'}>
            Switch to {isOwner ? 'Customer Login' : 'Owner Login'}
          </Link>
        </div>
      </section>
    </main>
  );
}

export function OwnerRegisterPage() {
  const navigate = useNavigate();
  const { registerOwner } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: '',
    shop_name: '',
    email: '',
    phone: '',
    password: '',
    address: '',
    category: 'Kirana / General Store',
    preferred_language: 'en',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await registerOwner(form);
      showToast('Shop registered! Share your Shop Code from Settings with customers.', 'success');
      navigate('/owner/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-shell">
      <Link className="back-link" to="/"><ArrowLeft size={16} /> Back to home</Link>
      <section className="login-card" style={{ maxWidth: 540 }}>
        <span className="login-icon"><Store /></span>
        <span className="eyebrow">Dukaan Saathi · Owner Onboarding</span>
        <h1>Register Your Shop</h1>
        <p>Create an isolated workspace for your store. You will receive a unique Shop Code for your customers.</p>

        <form onSubmit={onSubmit} className="login-form">
          <div className="form-grid">
            <label>
              Owner Name *
              <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </label>
            <label>
              Shop Name *
              <input className="field" value={form.shop_name} onChange={(e) => setForm({ ...form, shop_name: e.target.value })} required />
            </label>
            <label>
              Email
              <input className="field" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="owner@shop.in" />
            </label>
            <label>
              Phone Number
              <input className="field" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="9876543210" />
            </label>
            <label>
              Business Category
              <input className="field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required />
            </label>
            <label>
              Preferred Language
              <select className="field" value={form.preferred_language} onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="kn">Kannada</option>
                <option value="ta">Tamil</option>
                <option value="te">Telugu</option>
                <option value="mr">Marathi</option>
                <option value="ml">Malayalam</option>
                <option value="tcy">Tulu</option>
              </select>
            </label>
          </div>
          <label>
            Shop Address
            <input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Street, Area, City" />
          </label>
          <label>
            Password (min 6 chars) *
            <input className="field" type="password" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </label>
          {error && <p className="form-notice" role="alert" style={{ color: '#8e3830', background: '#faece9' }}>{error}</p>}
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? 'Creating workspace...' : 'Create Owner Account'} <ArrowRight size={15} />
          </button>
        </form>
        <p className="helper-text">Already registered? <Link to="/login/owner">Sign in to Owner Portal</Link></p>
      </section>
    </main>
  );
}

export function CustomerRegisterPage() {
  const navigate = useNavigate();
  const { registerCustomer } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    name: '',
    shop_code: '',
    email: '',
    phone: '',
    password: '',
    address: '',
    preferred_language: 'en',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await registerCustomer(form);
      showToast('Customer account created and linked to shop!', 'success');
      navigate('/customer/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-shell">
      <Link className="back-link" to="/"><ArrowLeft size={16} /> Back to home</Link>
      <section className="login-card" style={{ maxWidth: 520 }}>
        <span className="login-icon"><UserRound /></span>
        <span className="eyebrow">Dukaan Saathi · Customer Registration</span>
        <h1>Join Your Shop</h1>
        <p>Enter the Shop Code shared by your shopkeeper (e.g. DS-XXXXXX) to connect securely.</p>

        <form onSubmit={onSubmit} className="login-form">
          <label>
            Shop Invite Code *
            <input
              className="field"
              value={form.shop_code}
              onChange={(e) => setForm({ ...form, shop_code: e.target.value.toUpperCase() })}
              placeholder="DS-XXXXXX"
              required
            />
          </label>
          <div className="form-grid">
            <label>
              Your Name *
              <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </label>
            <label>
              Phone Number
              <input className="field" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="9876543210" />
            </label>
          </div>
          <label>
            Email
            <input className="field" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="customer@example.com" />
          </label>
          <label>
            Delivery Address
            <input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </label>
          <label>
            Password (min 6 chars) *
            <input className="field" type="password" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </label>
          {error && <p className="form-notice" role="alert" style={{ color: '#8e3830', background: '#faece9' }}>{error}</p>}
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? 'Joining shop...' : 'Create Customer Account'} <ArrowRight size={15} />
          </button>
        </form>
        <p className="helper-text">Already have an account? <Link to="/login/customer">Sign in to Customer Portal</Link></p>
      </section>
    </main>
  );
}

export function ForgotPasswordPage() {
  const { showToast } = useToast();
  const [identifier, setIdentifier] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState('request'); // 'request' | 'reset' | 'done'
  const [notice, setNotice] = useState('');

  const requestReset = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/api/auth/forgot-password', { identifier });
      setNotice(res.message);
      if (res.reset_token) setToken(res.reset_token);
      setStep('reset');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const completeReset = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/api/auth/reset-password', { token, new_password: newPassword });
      setNotice(res.message);
      setStep('done');
      showToast('Password updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <main className="login-shell">
      <Link className="back-link" to="/"><ArrowLeft size={16} /> Back to home</Link>
      <section className="login-card">
        <span className="login-icon"><KeyRound /></span>
        <span className="eyebrow">Account Recovery</span>
        <h1>Reset Password</h1>
        {step === 'request' && (
          <form onSubmit={requestReset} className="login-form">
            <label>
              Registered Email or Phone
              <input className="field" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
            </label>
            <button className="button button-primary" type="submit">Request Reset Token</button>
          </form>
        )}
        {step === 'reset' && (
          <form onSubmit={completeReset} className="login-form">
            {notice && <p className="form-notice">{notice}</p>}
            <label>
              Reset Token
              <input className="field" value={token} onChange={(e) => setToken(e.target.value)} required />
            </label>
            <label>
              New Password (min 6 chars)
              <input className="field" type="password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            </label>
            <button className="button button-primary" type="submit">Update Password</button>
          </form>
        )}
        {step === 'done' && (
          <div className="ds-stack">
            <p className="form-notice">{notice}</p>
            <Link className="button button-primary" to="/login/owner">Owner Login</Link>
            <Link className="button button-outline" to="/login/customer">Customer Login</Link>
          </div>
        )}
      </section>
    </main>
  );
}
