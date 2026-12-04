
import { useState } from 'react';
import { ArrowLeft, Search, Package, Plus } from 'lucide-react';

export default function Inventory({ onBack }) {
  const [search, setSearch] = useState('');

  const products = [
    { id: 1, name: 'Rice', category: 'Grains', quantity: 45, unit: 'kg', price: 60 },
    { id: 2, name: 'Cooking Oil', category: 'Essentials', quantity: 8, unit: 'litres', price: 150 },
    { id: 3, name: 'Sugar', category: 'Essentials', quantity: 5, unit: 'kg', price: 45 },
    { id: 4, name: 'Wheat Flour', category: 'Grains', quantity: 30, unit: 'kg', price: 40 },
    { id: 5, name: 'Milk', category: 'Dairy', quantity: 3, unit: 'litres', price: 30 },
    { id: 6, name: 'Biscuits', category: 'Snacks', quantity: 25, unit: 'packets', price: 10 },
  ];

  const filteredProducts = products.filter((product) =>
    product.name.toLowerCase().includes(search.toLowerCase())
  );

  const lowStock = products.filter((product) => product.quantity <= 5).length;

  return (
    <div style={styles.page}>
      <button style={styles.back} onClick={onBack}>
        <ArrowLeft size={18} /> Back
      </button>

      <div style={styles.heading}>
        <div>
          <h1>Inventory Management</h1>
          <p>Monitor your shop products and available stock.</p>
        </div>
        <Package size={32} color="#286344" />
      </div>

      <div style={styles.summary}>
        <div style={styles.summaryCard}>
          <span>Total Products</span>
          <h2>{products.length}</h2>
        </div>
        <div style={styles.summaryCard}>
          <span>Low Stock Items</span>
          <h2 style={{ color: '#c27a20' }}>{lowStock}</h2>
        </div>
      </div>

      <div style={styles.card}>
        <div style={styles.search}>
          <Search size={18} color="#718078" />
          <input
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={styles.searchInput}
          />
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Quantity</th>
                <th>Price (₹)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.id}>
                  <td><strong>{product.name}</strong></td>
                  <td>{product.category}</td>
                  <td>{product.quantity} {product.unit}</td>
                  <td>₹{product.price}</td>
                  <td>
                    <span style={{
                      ...styles.status,
                      background: product.quantity <= 5 ? '#fff0dc' : '#e6f5eb',
                      color: product.quantity <= 5 ? '#a66313' : '#26734d',
                    }}>
                      {product.quantity <= 5 ? 'Low Stock' : 'Available'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredProducts.length === 0 && (
            <p style={{ textAlign: 'center', padding: '25px' }}>
              No products found.
            </p>
          )}
        </div>
      </div>

      <p style={styles.note}>
        Demo inventory. Actual stock information will come from the backend.
      </p>
    </div>
  );
}

const styles = {
  page: {
    maxWidth: '1100px',
    margin: '0 auto',
    padding: '35px 24px',
    color: '#263c31',
  },
  back: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    border: 'none',
    background: 'transparent',
    color: '#42634e',
    cursor: 'pointer',
    marginBottom: '20px',
  },
  heading: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '25px',
  },
  summary: {
    display: 'flex',
    gap: '18px',
    marginBottom: '22px',
    flexWrap: 'wrap',
  },
  summaryCard: {
    flex: '1',
    minWidth: '180px',
    background: 'white',
    padding: '22px',
    borderRadius: '13px',
    boxShadow: '0 5px 20px rgba(0,0,0,0.04)',
  },
  card: {
    background: 'white',
    padding: '22px',
    borderRadius: '15px',
    boxShadow: '0 5px 25px rgba(0,0,0,0.05)',
  },
  search: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    border: '1px solid #dce5de',
    borderRadius: '9px',
    padding: '11px',
    marginBottom: '20px',
    maxWidth: '350px',
  },
  searchInput: { border: 'none', outline: 'none', width: '100%', fontSize: '14px' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  status: { padding: '6px 10px', borderRadius: '20px', fontSize: '12px', fontWeight: '600' },
  note: { color: '#849189', fontSize: '13px', marginTop: '18px' },
};
