import React from 'react';

export default function StatusPill({ value }) {
  const text = String(value || '').replace(/_/g, ' ');
  const lower = text.toLowerCase();
  let cls = 'status-pill';
  if (lower.includes('pending') || lower.includes('await') || lower.includes('request') || lower.includes('draft') || lower.includes('partial')) {
    cls += ' status-pending';
  } else if (lower.includes('reject') || lower.includes('cancel') || lower.includes('unpaid') || lower.includes('out') || lower.includes('low')) {
    cls += ' status-rejected';
  } else if (lower.includes('complet') || lower.includes('paid') || lower.includes('approv') || lower.includes('confirm') || lower.includes('receiv') || lower.includes('accept')) {
    cls += ' status-completed';
  }
  return <span className={cls} style={{ textTransform: 'capitalize' }}>{text}</span>;
}
