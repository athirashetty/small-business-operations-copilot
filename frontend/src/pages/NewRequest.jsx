import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, MessageSquare, Phone, Send, User, WandSparkles } from 'lucide-react';

const examples = [
  '2 kilo atta, 1 litre sunflower oil aur ek packet chai patti',
  'Half kilo sugar, 2 milk packets and a dozen eggs',
];

export default function NewRequest({ onBack, onSubmit }) {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [request, setRequest] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(false);
    if (!customerName.trim() || !request.trim()) {
      alert('Please enter customer name and request details.');
      return;
    }
    onSubmit?.({ customer: customerName.trim(), phone: phone.trim(), message: request.trim() });
    setSubmitted(true);
    setCustomerName('');
    setPhone('');
    setRequest('');
  };

  return (
    <>
      <button className="back-link" onClick={onBack}><ArrowLeft size={17} /> Back to dashboard</button>
      <div className="page-heading"><div><div className="eyebrow"><WandSparkles size={15} /> Start with what they need</div><h1>New request</h1><p>Tell us who's shopping and what goes on their list.</p></div><span className="tag tag-yellow">01 / 03</span></div>
      <div className="form-layout">
        <form className="panel form-card" onSubmit={handleSubmit}>
          <div className="panel-head"><div><div className="section-kicker">Customer details</div><h2>Who's at the counter?</h2></div><span className="tag">New order</span></div>
          <div className="form-grid">
            <div><label className="field-label" htmlFor="customer-name">Customer name <span aria-hidden="true">*</span></label><div style={{ position: 'relative' }}><User size={17} style={{ position: 'absolute', left: 13, top: 14 }} /><input id="customer-name" className="field" style={{ paddingLeft: 40 }} value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="e.g. Meera Sharma" required /></div></div>
            <div><label className="field-label" htmlFor="customer-phone">Phone number <span style={{ color: '#777' }}>(optional)</span></label><div style={{ position: 'relative' }}><Phone size={17} style={{ position: 'absolute', left: 13, top: 14 }} /><input id="customer-phone" className="field" style={{ paddingLeft: 40 }} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Add a contact number" /></div></div>
            <div className="form-span"><label className="field-label" htmlFor="customer-request">What do they need? <span aria-hidden="true">*</span></label><textarea id="customer-request" className="field textarea" value={request} onChange={(e) => setRequest(e.target.value)} placeholder="Write it just like the customer said it. Hindi, English or a mix—whatever works." required /><small style={{ display: 'block', marginTop: 7, color: '#756e79' }}>Add quantities and sizes when you know them. We’ll organize the list for you.</small></div>
            <div className="form-span" style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="button button-primary" type="submit"><Send size={17} /> Submit request <ArrowRight size={16} /></button></div>
          </div>
          {submitted && <p className="success-message" role="status"><Check size={17} /> Added to this browser’s preview session. No backend request or AI extraction was run.</p>}
        </form>
        <aside className="panel example-card"><div className="section-kicker">A little inspiration</div><h2 style={{ margin: '8px 0 12px', fontSize: 23 }}>Say it your way.</h2><p>Requests can be casual. Include the product, quantity and size if you have them.</p>{examples.map((example) => <button key={example} onClick={() => setRequest(example)} style={{ width: '100%', marginTop: 10, padding: 13, border: '2px solid var(--ink)', borderRadius: 10, background: '#fffdf7', textAlign: 'left', lineHeight: 1.5, cursor: 'pointer' }}><MessageSquare size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />{example}</button>)}</aside>
      </div>
    </>
  );
}
