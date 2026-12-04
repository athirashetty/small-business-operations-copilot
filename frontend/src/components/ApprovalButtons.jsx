import React, { useState } from 'react';
import { CheckCircle, HelpCircle, XCircle } from 'lucide-react';

export default function ApprovalButtons({
  onConfirm,
  onReject,
  onClarify,
  confirmLabel = 'Confirm Order',
  rejectLabel = 'Reject Order',
  disabled = false,
  busy = false,
}) {
  const [mode, setMode] = useState(null); // 'reject' | 'clarify' | null
  const [text, setText] = useState('');

  const handleAction = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (mode === 'reject') await onReject?.(text.trim());
    if (mode === 'clarify') await onClarify?.(text.trim());
    setText('');
    setMode(null);
  };

  return (
    <div className="approval-actions">
      <button
        type="button"
        className="button button-primary"
        disabled={disabled || busy}
        onClick={onConfirm}
      >
        <CheckCircle size={17} /> {busy ? 'Processing...' : confirmLabel}
      </button>

      {onClarify && (
        <button
          type="button"
          className="button button-outline"
          disabled={disabled || busy}
          onClick={() => setMode(mode === 'clarify' ? null : 'clarify')}
        >
          <HelpCircle size={17} /> Ask Clarification
        </button>
      )}

      {onReject && (
        <button
          type="button"
          className="button button-danger"
          disabled={disabled || busy}
          onClick={() => setMode(mode === 'reject' ? null : 'reject')}
        >
          <XCircle size={17} /> {rejectLabel}
        </button>
      )}

      {mode && (
        <form onSubmit={handleAction} style={{ marginTop: 8, display: 'grid', gap: 8 }}>
          <input
            className="field"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={mode === 'reject' ? 'Reason for rejection...' : 'Clarification question for customer...'}
            required
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="button button-small button-primary" disabled={busy}>
              Submit
            </button>
            <button type="button" className="button button-small button-quiet" onClick={() => setMode(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
