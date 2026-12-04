import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, BadgeCheck, ClipboardList, FileText, History, Package, Shield, Store, UserRound } from 'lucide-react';
import OwnerPortal from './portals/OwnerPortal.jsx';
import CustomerPortal from './portals/CustomerPortal.jsx';

function Landing({ navigate }) {
  return <main className="public-shell">
    <header className="public-nav"><a className="public-brand" href="#home" onClick={(event) => event.preventDefault()}><span className="brand-mark"><Store size={21} /></span><span>Dukaan Saathi</span></a><div className="public-nav-actions"><button className="button button-outline" onClick={() => navigate('/login/owner')}>Owner login</button><button className="button button-primary" onClick={() => navigate('/login/customer')}>Customer login</button></div></header>
    <section className="public-hero" id="home"><div className="public-hero-copy"><span className="eyebrow">A better day at your dukaan</span><h1>Your Smart<br />Business Partner.</h1><p>Manage shop operations, customers, quotations and inventory in one welcoming workspace.</p><div className="public-hero-actions"><button className="button button-gold" onClick={() => navigate('/login/owner')}><Store size={17} /> Owner Login</button><button className="button button-light" onClick={() => navigate('/login/customer')}><UserRound size={17} /> Customer Login</button></div><span className="demo-banner"><Shield size={14} /> Preview mode — account authentication is not connected</span></div><div className="public-hero-art" aria-hidden="true"><div className="public-art-card"><Store size={44} /><span>Shop smart.<br />Grow steadily.</span><BadgeCheck size={20} /></div><span className="public-orbit orbit-one" /><span className="public-orbit orbit-two" /></div></section>
    <section className="public-features"><div className="section-heading"><span className="eyebrow">One companion, many ways to help</span><h2>Everything your shop needs to keep moving.</h2></div><div className="feature-grid"><article><Package /><h3>Stock, clearly</h3><p>Keep product details, prices and availability together.</p></article><article><ClipboardList /><h3>Orders, organized</h3><p>See requests move from a customer message to a confirmed order.</p></article><article><FileText /><h3>Quotations, simply</h3><p>Prepare clear estimates for customers to review.</p></article><article><History /><h3>Business, understood</h3><p>Bring orders, payments and daily activity into one view.</p></article></div></section>
    <section className="how-section"><div><span className="eyebrow">A simple flow</span><h2>From request to ready.</h2></div><div className="how-steps"><span>01 <b>Customer sends a request</b></span><ArrowRight /><span>02 <b>Shop checks the details</b></span><ArrowRight /><span>03 <b>Customer confirms</b></span></div></section>
    <footer className="public-footer"><span>Dukaan Saathi · Your Smart Business Partner.</span><span>Demo workspace — sample information only</span></footer>
  </main>;
}

function PortalLogin({ role, navigate, startDemo }) {
  const [message, setMessage] = useState('');
  const isOwner = role === 'owner';
  const title = isOwner ? 'Owner sign in' : 'Customer sign in';
  const submit = (event) => { event.preventDefault(); setMessage('Authentication is not connected yet. No sign-in request was sent. Use the clearly marked demo preview to explore this portal.'); };
  return <main className="login-shell"><button className="back-link" onClick={() => navigate('/')}>← Back to home</button><section className="login-card"><span className="login-icon">{isOwner ? <Store /> : <UserRound />}</span><span className="eyebrow">Dukaan Saathi</span><h1>{title}</h1><p>{isOwner ? 'Sign in to manage your shop.' : 'Sign in to see your requests and orders.'}</p><form onSubmit={submit} className="login-form"><label>Email or phone<input className="field" type="text" autoComplete="username" placeholder="Enter your email or phone" required /></label><label>Password<input className="field" type="password" autoComplete="current-password" placeholder="Enter your password" required /></label><button className="button button-primary" type="submit">Sign in <ArrowRight size={15} /></button></form><button className="login-backend-link" onClick={() => setMessage('Forgot password is unavailable until the authentication backend is connected.')}>Forgot password?</button>{message && <p className="form-notice" role="status">{message}</p>}<div className="demo-login"><span className="demo-label">Frontend preview only</span><p>This opens a sample portal in this browser session. It does not authenticate an account or save changes to a server.</p><button className="button button-outline" onClick={() => startDemo(role)}>Preview {isOwner ? 'owner' : 'customer'} portal</button></div></section></main>;
}

export default function App() {
  const [route, setRoute] = useState(window.location.pathname || '/');
  const [role, setRole] = useState(() => sessionStorage.getItem('dukaan-saathi-demo-role') || '');
  const [requests, setRequests] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('dukaan-saathi-demo-requests') || '[]'); } catch { return []; }
  });
  useEffect(() => {
    try { sessionStorage.setItem('dukaan-saathi-demo-requests', JSON.stringify(requests)); } catch { /* Keep the preview usable if storage is unavailable. */ }
  }, [requests]);
  useEffect(() => {
    const onPopState = () => setRoute(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const navigate = (path) => { window.history.pushState({}, '', path); setRoute(path); window.scrollTo(0, 0); };
  const startDemo = (nextRole) => { sessionStorage.setItem('dukaan-saathi-demo-role', nextRole); setRole(nextRole); navigate(`/${nextRole}/dashboard`); };
  const logout = () => { sessionStorage.removeItem('dukaan-saathi-demo-role'); setRole(''); navigate('/'); };

  if (route === '/' || route === '/index.html') return <Landing navigate={navigate} />;
  if (route === '/login/owner') return <PortalLogin role="owner" navigate={navigate} startDemo={startDemo} />;
  if (route === '/login/customer') return <PortalLogin role="customer" navigate={navigate} startDemo={startDemo} />;
  if (route.startsWith('/owner/')) {
    if (role !== 'owner') return <AccessNotice navigate={navigate} role={role} expected="owner" />;
    return <OwnerPortal route={route} navigate={navigate} logout={logout} requests={requests} setRequests={setRequests} />;
  }
  if (route.startsWith('/customer/')) {
    if (role !== 'customer') return <AccessNotice navigate={navigate} role={role} expected="customer" />;
    return <CustomerPortal route={route} navigate={navigate} logout={logout} requests={requests} setRequests={setRequests} />;
  }
  return <Landing navigate={navigate} />;
}

function AccessNotice({ navigate, role, expected }) {
  return <main className="login-shell"><section className="login-card"><span className="login-icon"><Shield /></span><span className="eyebrow">Portal access</span><h1>Choose the right portal</h1><p>{role ? `This browser is previewing the ${role} portal.` : 'Open a portal preview or return to the home page.'} Owner and customer demo sessions are kept separate.</p><div className="login-actions"><button className="button button-outline" onClick={() => navigate(`/login/${expected}`)}>Continue to {expected} login</button><button className="button button-primary" onClick={() => navigate('/')}>Back to home</button></div></section></main>;
}
