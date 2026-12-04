import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  ClipboardList,
  FileText,
  History,
  Mic,
  Package,
  ShieldCheck,
  Store,
  TrendingUp,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <main className="public-shell">
      <header className="public-nav">
        <Link className="public-brand" to="/">
          <span className="brand-mark"><Store size={21} /></span>
          <span>Dukaan Saathi</span>
        </Link>
        <div className="public-nav-actions">
          {user ? (
            <Link className="button button-primary" to={user.role === 'owner' ? '/owner/dashboard' : '/customer/dashboard'}>
              Open {user.role === 'owner' ? 'Owner' : 'Customer'} Dashboard <ArrowRight size={15} />
            </Link>
          ) : (
            <>
              <Link className="button button-outline" to="/login/owner">Owner Login</Link>
              <Link className="button button-primary" to="/login/customer">Customer Login</Link>
            </>
          )}
        </div>
      </header>

      <section className="public-hero" id="home">
        <div className="public-hero-copy">
          <span className="eyebrow">A better day at your dukaan</span>
          <h1>Your Smart<br />Business Partner.</h1>
          <p>
            Dukaan Saathi connects small shop owners and their customers on one intelligent platform —
            combining inventory-backed orders, PDF quotations & billing, transparent Udhaar tracking,
            multilingual voice commands, and AI demand forecasting.
          </p>
          <div className="public-hero-actions">
            <Link className="button button-gold" to="/login/owner">
              <Store size={17} /> Owner Login
            </Link>
            <Link className="button button-light" to="/register/owner">
              Register Your Shop
            </Link>
            <Link className="button button-outline" style={{ color: '#fffdf6', borderColor: 'rgba(255,255,255,0.4)' }} to="/login/customer">
              <UserRound size={17} /> Customer Login
            </Link>
            <Link className="button button-outline" style={{ color: '#e4d5a9', borderColor: 'rgba(228,213,169,0.4)' }} to="/register/customer">
              Join a Shop
            </Link>
          </div>
          <span className="demo-banner">
            <ShieldCheck size={14} /> Role-isolated Owner & Customer portals · Real database persistence · Backend-verified totals
          </span>
        </div>
        <div className="public-hero-art" aria-hidden="true">
          <div className="public-art-card">
            <Store size={44} />
            <span>Shop smart.<br />Grow steadily.</span>
            <BadgeCheck size={20} />
          </div>
          <span className="public-orbit orbit-one" />
          <span className="public-orbit orbit-two" />
        </div>
      </section>

      <section className="public-features">
        <div className="section-heading">
          <span className="eyebrow">One companion, many ways to help</span>
          <h2>Everything your shop needs to keep moving.</h2>
        </div>
        <div className="feature-grid">
          <article>
            <Package />
            <h3>Stock & Suppliers</h3>
            <p>Track products, low-stock alerts, cost & selling prices, supplier links, and purchase orders.</p>
          </article>
          <article>
            <ClipboardList />
            <h3>Orders & Quotations</h3>
            <p>Convert natural-language requests into inventory-checked quotations, bills, and downloadable PDFs.</p>
          </article>
          <article>
            <Wallet />
            <h3>Verified Udhaar</h3>
            <p>Maintain auditable credit & payment ledgers with transparent customer balances and WhatsApp reminders.</p>
          </article>
          <article>
            <Bot />
            <h3>AI & Voice Copilot</h3>
            <p>Speak or type in English, Hindi, Kannada, and regional languages with 7-day & festival forecasting.</p>
          </article>
        </div>
      </section>

      <section className="public-features" style={{ marginTop: 40 }}>
        <div className="feature-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
          <article>
            <Store />
            <h3>For Shop Owners</h3>
            <p>
              Manage inventory, confirm orders atomically, track Udhaar & overdue payments, generate GST-ready bills,
              create supplier POs, and ask AI about today's sales or restocking needs.
            </p>
          </article>
          <article>
            <UserRound />
            <h3>For Customers</h3>
            <p>
              Join your neighborhood shop with a shop code, browse live stock, order via text or voice, track order
              timelines, download quotation/invoice PDFs, and check your verified Udhaar balance.
            </p>
          </article>
          <article>
            <Mic />
            <h3>Voice-First & Multilingual</h3>
            <p>
              Supports English, Hindi, Kannada, Tamil, Telugu, Marathi, Malayalam, and Tulu text input with
              mandatory review & confirmation before financial or stock changes.
            </p>
          </article>
          <article>
            <TrendingUp />
            <h3>AI Demand Forecasting</h3>
            <p>
              Predict 7-day demand using actual sales history and Indian festival calendars like Diwali, Ugadi, Eid,
              Onam, Ganesh Chaturthi, and Pongal.
            </p>
          </article>
        </div>
      </section>

      <section className="how-section">
        <div>
          <span className="eyebrow">A simple flow</span>
          <h2>From request to ready.</h2>
        </div>
        <div className="how-steps">
          <span>01 <b>Customer sends a text or voice request</b></span>
          <ArrowRight />
          <span>02 <b>AI extracts items & shop checks stock</b></span>
          <ArrowRight />
          <span>03 <b>Owner confirms, bills & updates Udhaar</b></span>
        </div>
      </section>

      <footer className="public-footer">
        <span>Dukaan Saathi · Your Smart Business Partner.</span>
        <span>
          <Link to="/login/owner" style={{ color: 'inherit', marginRight: 14 }}>Owner Portal</Link>
          <Link to="/login/customer" style={{ color: 'inherit' }}>Customer Portal</Link>
        </span>
      </footer>
    </main>
  );
}
