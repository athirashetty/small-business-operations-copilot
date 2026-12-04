import React from 'react';
import { AlertTriangle, CheckCircle2, PackageCheck, XCircle } from 'lucide-react';

const money = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function QuotationTable({ items = [], warnings = [] }) {
  return (
    <div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Quantity</th>
              <th>Rate</th>
              <th>Line Total</th>
              <th>Stock Check</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => {
              const status = item.stock_status || 'available';
              const isOk = status === 'available' || status === 'reserved';
              return (
                <tr key={item.id || `${item.requested_product}-${idx}`}>
                  <td>
                    <div className="product-cell">
                      <span className={`product-thumb ${idx % 3 === 1 ? 'orange' : idx % 3 === 2 ? 'yellow' : ''}`}>
                        <PackageCheck size={16} />
                      </span>
                      <div>
                        <strong>{item.product_name || item.requested_product}</strong>
                        {item.product_name && item.requested_product && item.product_name !== item.requested_product && (
                          <div style={{ fontSize: 10, color: 'var(--muted)' }}>Requested: "{item.requested_product}"</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td><strong>{item.quantity}</strong> {item.unit}</td>
                  <td>{item.unit_price_paise != null ? money(item.unit_price_paise / 100) : '—'}</td>
                  <td><strong>{item.line_total_paise != null ? money(item.line_total_paise / 100) : '—'}</strong></td>
                  <td>
                    <span className={`tag ${isOk ? 'tag-green' : 'tag-orange'}`}>
                      {isOk ? <CheckCircle2 size={12} /> : status === 'unmatched' ? <XCircle size={12} /> : <AlertTriangle size={12} />}
                      {status.replace(/_/g, ' ')}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!items.length && <div className="empty-state">No line items in this quotation yet.</div>}
      </div>

      {warnings.length > 0 && (
        <div className="warning-box" style={{ flexDirection: 'column', gap: 4 }}>
          {warnings.map((w, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <AlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
