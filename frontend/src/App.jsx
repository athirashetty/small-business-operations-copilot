
import React, { useState } from 'react';
import {
  PlusCircle,
  Package,
  FileText,
  History,
  Store,
  ArrowUpRight
} from 'lucide-react';

import NewRequest from './pages/NewRequest.jsx';
import Inventory from './pages/Inventory.jsx';
import ReviewQuotation from './pages/ReviewQuotation.jsx';
import OrderHistory from './pages/OrderHistory.jsx';

const cards = [
  {
    icon: PlusCircle,
    title: 'New Request',
    description: 'Create a customer order',
    number: '01'
  },
  {
    icon: Package,
    title: 'Inventory',
    description: 'Check available products',
    number: '02'
  },
  {
    icon: FileText,
    title: 'Quotations',
    description: 'Review draft quotations',
    number: '03'
  },
  {
    icon: History,
    title: 'Order History',
    description: 'View previous orders',
    number: '04'
  }
];

function App() {
  const [activePage, setActivePage] = useState('Dashboard');

  
    const pageComponents = {
  'New Request': <NewRequest onBack={() => setActivePage('Dashboard')} />,
  'Inventory': <Inventory onBack={() => setActivePage('Dashboard')} />,
  'Quotations': <ReviewQuotation onBack={() => setActivePage('Dashboard')} />,
  'Order History': <OrderHistory onBack={() => setActivePage('Dashboard')} />
};
  if (activePage !== 'Dashboard') {
    return (
      <div>
        
        {pageComponents[activePage]}
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: '#f5f7f4',
      fontFamily: 'Arial, sans-serif',
      padding: '35px',
      color: '#183b2a'
    }}>
      <header style={{
        background: '#14532d',
        color: 'white',
        padding: '30px 35px',
        borderRadius: '18px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Store size={30} />
          <h1 style={{ margin: 0 }}>Dukaan Saathi</h1>
        </div>
        <p>Your smart business assistant</p>
      </header>

      <main style={{ marginTop: '35px' }}>
        <h2>Welcome, Shopkeeper!</h2>
        <p style={{ color: '#64756a' }}>
          Manage customer requests, quotations and inventory in one place.
        </p>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: '22px',
          marginTop: '28px'
        }}>
          {cards.map(({ icon: Icon, title, description, number }) => (
            <div
              key={title}
              onClick={() => setActivePage(title)}
              style={{
                background: 'white',
                padding: '26px',
                borderRadius: '16px',
                border: '1px solid #e5ebe5',
                boxShadow: '0 5px 18px rgba(20, 60, 35, 0.05)',
                cursor: 'pointer'
              }}
            >
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <div style={{
                  background: '#e8f3eb',
                  padding: '12px',
                  borderRadius: '12px',
                  color: '#16804a'
                }}>
                  <Icon size={25} />
                </div>
                <span style={{ color: '#9aaba0', fontSize: '13px' }}>
                  {number}
                </span>
              </div>

              <h3 style={{ marginTop: '22px' }}>{title}</h3>
              <p style={{ color: '#718076' }}>{description}</p>

              <div style={{ color: '#16804a', marginTop: '18px' }}>
                <ArrowUpRight size={19} />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default App;
