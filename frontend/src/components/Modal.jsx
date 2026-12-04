import React from 'react';
import { X } from 'lucide-react';

export default function Modal({ open, title, onClose, children, width = 560 }) {
  if (!open) return null;
  return (
    <div className="ds-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="ds-modal" style={{ maxWidth: width }} onClick={(e) => e.stopPropagation()}>
        <div className="ds-modal-head">
          <h2>{title}</h2>
          <button type="button" className="ds-icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>
        <div className="ds-modal-body">{children}</div>
      </div>
    </div>
  );
}
