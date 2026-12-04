import { useState } from 'react';
import { ArrowLeft, Boxes, Package, Search } from 'lucide-react';

const products = [
  { id: 1, name: 'Rice', category: 'Grains', quantity: 45, unit: 'kg', price: 60 },
  { id: 2, name: 'Cooking Oil', category: 'Essentials', quantity: 8, unit: 'litres', price: 150 },
  { id: 3, name: 'Sugar', category: 'Essentials', quantity: 5, unit: 'kg', price: 45 },
  { id: 4, name: 'Wheat Flour', category: 'Grains', quantity: 30, unit: 'kg', price: 40 },
  { id: 5, name: 'Milk', category: 'Dairy', quantity: 3, unit: 'litres', price: 30 },
  { id: 6, name: 'Biscuits', category: 'Snacks', quantity: 25, unit: 'packets', price: 10 },
];

export default function Inventory({ onBack }) {
  const [search, setSearch] = useState('');
  const filteredProducts = products.filter((product) => product.name.toLowerCase().includes(search.toLowerCase()));
  const lowStock = products.filter((product) => product.quantity <= 5).length;

  return (
    <>
      <button className="back-link" onClick={onBack}><ArrowLeft size={17} /> Back to dashboard</button>
      <div className="page-heading"><div><div className="eyebrow"><Boxes size={15} /> Know what's on your shelves</div><h1>Inventory</h1><p>A quick look at what's in stock and what needs a top-up.</p></div><span className="tag tag-yellow"><Package size={14} /> Demo stock</span></div>
      <div className="inventory-top"><div className="inventory-summary"><span className="tag">{products.length} products</span><span className="tag tag-orange">{lowStock} running low</span></div><label className="search-field"><Search size={18} /><input aria-label="Search products" placeholder="Search your products..." value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
      <section className="panel table-panel" style={{ padding: 22 }}>
        <div className="panel-head"><div><div className="section-kicker">The shelves, sorted</div><h2>Product list</h2></div><span className="tag tag-green">{filteredProducts.length} shown</span></div>
        <div className="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>On hand</th><th>Price / unit</th><th>Status</th></tr></thead><tbody>
          {filteredProducts.map((product, index) => <tr key={product.id}><td><div className="product-cell"><span className={`product-thumb ${index % 3 === 1 ? 'orange' : index % 3 === 2 ? 'yellow' : ''}`}><Package size={18} /></span><strong>{product.name}</strong></div></td><td>{product.category}</td><td><strong>{product.quantity}</strong> {product.unit}</td><td><strong>₹{product.price}</strong> / {product.unit.replace(/s$/, '')}</td><td><span className={`tag ${product.quantity <= 5 ? 'tag-orange' : 'tag-green'}`}>{product.quantity <= 5 ? 'Low stock' : 'Available'}</span></td></tr>)}
        </tbody></table>{filteredProducts.length === 0 && <div className="empty-state">No products found. Try a different search.</div>}</div>
      </section>
      <p style={{ marginTop: 17, color: '#756e79', fontSize: 12 }}>Demo inventory. Actual stock information will come from the backend.</p>
    </>
  );
}
