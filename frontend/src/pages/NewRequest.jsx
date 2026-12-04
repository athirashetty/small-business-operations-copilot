
import { useState } from 'react';
import { ArrowLeft, Send, User, Phone, MessageSquare } from 'lucide-react';

export default function NewRequest({ onBack }) {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [request, setRequest] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!customerName.trim() || !request.trim()) {
      alert('Please enter customer name and request details.');
      return;
    }

    alert('Request submitted successfully! AI extraction will be connected soon.');

    setCustomerName('');
    setPhone('');
    setRequest('');
  };

  return (
    <div style={styles.page}>
      <div style={styles.header}>
        <button style={styles.backButton} onClick={onBack}>
          <ArrowLeft size={18} /> Back
        </button>
        <h1>New Customer Request</h1>
        <p>Enter the customer's order details below.</p>
      </div>

      <form onSubmit={handleSubmit} style={styles.form}>
        <label>Customer Name *</label>
        <div style={styles.inputBox}>
          <User size={18} />
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Enter customer name"
          />
        </div>

        <label>Phone Number (Optional)</label>
        <div style={styles.inputBox}>
          <Phone size={18} />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Enter phone number"
          />
        </div>

        <label>Customer Request *</label>
        <div style={styles.textareaBox}>
          <MessageSquare size={18} />
          <textarea
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="Example: I need 2 kg rice, 1 litre oil and 3 packets of sugar."
            rows={5}
          />
        </div>

        <button type="submit" style={styles.submit}>
          <Send size={18} /> Submit Request
        </button>
      </form>
    </div>
  );
}

const styles = {
  page: {
    maxWidth: '850px',
    margin: '0 auto',
    padding: '35px 24px',
    color: '#263c31',
  },
  header: { marginBottom: '28px' },
  backButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    border: 'none',
    background: 'transparent',
    color: '#42634e',
    cursor: 'pointer',
    marginBottom: '20px',
  },
  form: {
    background: 'white',
    padding: '30px',
    borderRadius: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '13px',
    boxShadow: '0 5px 25px rgba(0,0,0,0.05)',
  },
  inputBox: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    border: '1px solid #dce5de',
    padding: '13px',
    borderRadius: '9px',
    marginBottom: '12px',
  },
  textareaBox: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    border: '1px solid #dce5de',
    padding: '13px',
    borderRadius: '9px',
  },
  submit: {
    marginTop: '15px',
    padding: '14px',
    border: 'none',
    borderRadius: '9px',
    background: '#286344',
    color: 'white',
    fontWeight: '600',
    fontSize: '15px',
    cursor: 'pointer',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    gap: '9px',
  },
};
