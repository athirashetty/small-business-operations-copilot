import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Mic, MicOff, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';

export const SPEECH_LANGUAGES = [
  { code: 'en', label: 'English', locale: 'en-IN', voiceSupported: true },
  { code: 'hi', label: 'Hindi (हिन्दी)', locale: 'hi-IN', voiceSupported: true },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)', locale: 'kn-IN', voiceSupported: true },
  { code: 'ta', label: 'Tamil (தமிழ்)', locale: 'ta-IN', voiceSupported: true },
  { code: 'te', label: 'Telugu (తెలుగు)', locale: 'te-IN', voiceSupported: true },
  { code: 'mr', label: 'Marathi (मराठी)', locale: 'mr-IN', voiceSupported: true },
  { code: 'ml', label: 'Malayalam (മലയാളം)', locale: 'ml-IN', voiceSupported: true },
  { code: 'tcy', label: 'Tulu (ತುಳು — text fallback)', locale: null, voiceSupported: false },
];

export default function RequestInput({
  showCustomerField = false,
  customers = [],
  onSubmitted,
  submitLabel = 'Confirm & Submit Request',
}) {
  const { showToast } = useToast();
  const [language, setLanguage] = useState('en');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [message, setMessage] = useState('');
  const [rawTranscript, setRawTranscript] = useState('');
  const [inputMode, setInputMode] = useState('typed');
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState(null); // { items, clarification_questions, needs_clarification, used_gemini }
  const [reviewed, setReviewed] = useState(false);

  const recognitionRef = useRef(null);

  const langMeta = useMemo(
    () => SPEECH_LANGUAGES.find((l) => l.code === language) || SPEECH_LANGUAGES[0],
    [language]
  );

  const SpeechCtor = typeof window !== 'undefined'
    ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
    : null;

  const canUseVoice = Boolean(SpeechCtor) && langMeta.voiceSupported;

  const startVoice = () => {
    if (!SpeechCtor) {
      showToast('Web Speech API is unavailable in this browser. Please type your request.', 'error');
      return;
    }
    if (!langMeta.voiceSupported) {
      showToast(`${langMeta.label} uses text fallback because browser speech recognition is unavailable.`, 'info');
      return;
    }
    if (listening) return;

    const rec = new SpeechCtor();
    rec.lang = langMeta.locale;
    rec.interimResults = true;
    rec.continuous = false;

    rec.onstart = () => setListening(true);
    rec.onresult = (event) => {
      let finals = [];
      let interims = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const t = res?.[0]?.transcript || '';
        if (res.isFinal) finals.push(t);
        else interims.push(t);
      }
      setInterim(interims.join(' ').trim());
      if (finals.length) {
        const spoken = finals.join(' ').trim();
        setRawTranscript((prev) => (prev ? `${prev} ${spoken}` : spoken));
        setMessage((prev) => (prev ? `${prev} ${spoken}` : spoken));
        setInputMode('voice');
        setPreview(null);
        setReviewed(false);
      }
    };
    rec.onerror = (err) => {
      setListening(false);
      setInterim('');
      showToast(`Voice recognition error (${err.error || 'unknown'}). Typed input remains ready.`, 'error');
    };
    rec.onend = () => {
      setListening(false);
      setInterim('');
    };

    recognitionRef.current = rec;
    rec.start();
  };

  const stopVoice = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      setListening(false);
    }
  };

  const handleExtractPreview = async () => {
    if (!message.trim()) {
      showToast('Enter or dictate a request first.', 'error');
      return;
    }
    setExtracting(true);
    try {
      const res = await api.post('/api/ai/extract-request', {
        message: message.trim(),
        language,
      });
      setPreview(res);
      setReviewed(true);
      showToast('Items extracted for your review.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setExtracting(false);
    }
  };

  const updateItem = (idx, key, val) => {
    setPreview((prev) => {
      if (!prev) return prev;
      const next = [...prev.items];
      next[idx] = { ...next[idx], [key]: key === 'quantity' ? Number(val) || 0 : val };
      return { ...prev, items: next };
    });
  };

  const addBlankItem = () => {
    setPreview((prev) => ({
      ...(prev || { clarification_questions: [], needs_clarification: false }),
      items: [...(prev?.items || []), { product_name: '', quantity: 1, unit: 'kg', confidence: 1.0 }],
    }));
    setReviewed(true);
  };

  const removeItem = (idx) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return { ...prev, items: prev.items.filter((_, i) => i !== idx) };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim()) {
      showToast('Please enter a product request message.', 'error');
      return;
    }
    if (showCustomerField && !customerId && !customerName.trim()) {
      showToast('Select a customer or enter a customer name.', 'error');
      return;
    }

    const cleanItems = preview?.items
      ?.filter((it) => it.product_name.trim() && Number(it.quantity) > 0 && it.unit.trim())
      .map((it) => ({
        product_name: it.product_name.trim(),
        quantity: Number(it.quantity),
        unit: it.unit.trim(),
        confidence: Number(it.confidence || 1),
      }));

    setSubmitting(true);
    try {
      const payload = {
        customer_id: customerId ? Number(customerId) : undefined,
        customer_name: !customerId && customerName.trim() ? customerName.trim() : undefined,
        original_message: message.trim(),
        language,
        input_mode: inputMode,
        raw_transcript: rawTranscript || undefined,
        items: cleanItems && cleanItems.length > 0 ? cleanItems : undefined,
        auto_extract: !cleanItems || cleanItems.length === 0,
      };
      const order = await api.post('/api/requests', payload);
      showToast(`Request submitted (${order.order_number}).`, 'success');
      setMessage('');
      setRawTranscript('');
      setPreview(null);
      setReviewed(false);
      setCustomerName('');
      setCustomerId('');
      onSubmitted?.(order);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="ds-stack">
      {showCustomerField && (
        <div className="form-grid">
          <div>
            <label className="field-label">Existing Customer</label>
            <select
              className="field"
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                if (e.target.value) setCustomerName('');
              }}
            >
              <option value="">-- Walk-in / New Customer --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Or New Customer Name</label>
            <input
              className="field"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                if (e.target.value) setCustomerId('');
              }}
              placeholder="e.g. Meera Sharma"
              disabled={Boolean(customerId)}
            />
          </div>
        </div>
      )}

      <div className="ds-voice-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="field"
            style={{ width: 'auto', minWidth: 210 }}
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label="Request language"
          >
            {SPEECH_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>

          {!listening ? (
            <button
              type="button"
              className="button button-outline"
              onClick={startVoice}
              disabled={!canUseVoice}
              title={canUseVoice ? `Speak in ${langMeta.label}` : 'Voice input unavailable; type below'}
            >
              <Mic size={16} /> Voice Input
            </button>
          ) : (
            <button type="button" className="button button-danger" onClick={stopVoice}>
              <MicOff size={16} /> Stop Listening
            </button>
          )}

          <button
            type="button"
            className="button button-gold"
            onClick={handleExtractPreview}
            disabled={extracting || !message.trim()}
          >
            <Sparkles size={16} /> {extracting ? 'Extracting...' : 'Extract & Preview Items'}
          </button>
        </div>

        {!langMeta.voiceSupported && (
          <small className="helper-text">
            Note: Browser voice recognition is not available for Tulu; please type your request directly.
          </small>
        )}
        {interim && <div className="helper-text">Hearing: <em>{interim}</em></div>}
        {rawTranscript && (
          <div className="helper-text">
            Raw voice transcript ({inputMode}): "{rawTranscript}"
          </div>
        )}
      </div>

      <div>
        <label className="field-label">Customer Request Message (Any supported language or Hinglish)</label>
        <textarea
          className="field textarea"
          style={{ minHeight: 110 }}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setReviewed(false);
          }}
          placeholder="e.g. 2 kg rice, 1 litre sunflower oil and 1 pack sugar — or 2 kilo atta bhej do"
          required
        />
      </div>

      {preview && (
        <div className="portal-card" style={{ marginBottom: 0, background: '#f8faf7' }}>
          <div className="portal-card-head" style={{ marginBottom: 10 }}>
            <div>
              <span className="section-kicker">AI Extracted Preview · Review before submitting</span>
              <h3 style={{ margin: '4px 0 0', fontSize: 18 }}>Extracted Items ({preview.items.length})</h3>
            </div>
            <button type="button" className="button button-small button-outline" onClick={addBlankItem}>
              <Plus size={14} /> Add Item
            </button>
          </div>

          {preview.clarification_questions?.length > 0 && (
            <div className="demo-notice" style={{ marginBottom: 12 }}>
              <AlertTriangle size={16} />
              <div>
                {preview.clarification_questions.map((q, idx) => (
                  <div key={idx}>{q}</div>
                ))}
              </div>
            </div>
          )}

          <div className="ds-stack" style={{ gap: 8 }}>
            {preview.items.map((it, idx) => (
              <div key={idx} className="ds-extract-row">
                <input
                  className="field"
                  value={it.product_name}
                  onChange={(e) => updateItem(idx, 'product_name', e.target.value)}
                  placeholder="Product name"
                />
                <input
                  className="field"
                  type="number"
                  step="any"
                  min="0.01"
                  value={it.quantity}
                  onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                  placeholder="Qty"
                />
                <input
                  className="field"
                  value={it.unit}
                  onChange={(e) => updateItem(idx, 'unit', e.target.value)}
                  placeholder="Unit"
                />
                <button type="button" className="ds-icon-btn" onClick={() => removeItem(idx)} aria-label="Remove item">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, fontSize: 12 }}>
            <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
            <span>I have reviewed these extracted items and quantities.</span>
          </label>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button
          type="submit"
          className="button button-primary"
          disabled={submitting || (preview !== null && !reviewed)}
        >
          <Send size={15} /> {submitting ? 'Submitting...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
