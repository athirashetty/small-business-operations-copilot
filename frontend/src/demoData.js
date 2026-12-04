export const demoProducts = [
  { id: 'P001', name: 'Rice', category: 'Grains', quantity: 45, unit: 'kg', price: 60, lowStockAt: 8 },
  { id: 'P002', name: 'Cooking Oil', category: 'Essentials', quantity: 8, unit: 'litres', price: 150, lowStockAt: 5 },
  { id: 'P003', name: 'Sugar', category: 'Essentials', quantity: 5, unit: 'kg', price: 45, lowStockAt: 8 },
  { id: 'P004', name: 'Wheat Flour', category: 'Grains', quantity: 30, unit: 'kg', price: 40, lowStockAt: 8 },
  { id: 'P005', name: 'Milk', category: 'Dairy', quantity: 3, unit: 'litres', price: 30, lowStockAt: 5 },
  { id: 'P006', name: 'Biscuits', category: 'Snacks', quantity: 25, unit: 'packets', price: 10, lowStockAt: 6 },
];

export const demoOrders = [
  { id: 'ORD001', customer: 'Rahul', items: 'Rice, Cooking Oil', total: 270, date: '04 Dec 2026', status: 'Approved' },
  { id: 'ORD002', customer: 'Priya', items: 'Sugar, Milk', total: 120, date: '04 Dec 2026', status: 'Pending', due: 120 },
  { id: 'ORD003', customer: 'Ananya', items: 'Wheat Flour, Biscuits', total: 150, date: '03 Dec 2026', status: 'Completed' },
  { id: 'ORD004', customer: 'Kiran', items: 'Rice, Sugar', total: 165, date: '03 Dec 2026', status: 'Rejected' },
];

export const demoCustomers = [
  { id: 'C001', name: 'Rahul', phone: 'Demo contact', orders: 3, balance: 270 },
  { id: 'C002', name: 'Priya', phone: 'Demo contact', orders: 2, balance: 120 },
  { id: 'C003', name: 'Ananya', phone: 'Demo contact', orders: 5, balance: 0 },
  { id: 'C004', name: 'Kiran', phone: 'Demo contact', orders: 1, balance: 165 },
];

export const demoPayments = [
  { id: 'PAY001', customer: 'Rahul', amount: 270, type: 'Outstanding', date: '04 Dec 2026' },
  { id: 'PAY002', customer: 'Priya', amount: 120, type: 'Outstanding', date: '04 Dec 2026' },
  { id: 'PAY003', customer: 'Ananya', amount: 150, type: 'Paid', date: '03 Dec 2026' },
];

export const demoQuotations = [
  { id: 'QUO001', customer: 'Rahul', items: 'Rice, Cooking Oil, Sugar', total: 360, status: 'Sent', date: '04 Dec 2026' },
  { id: 'QUO002', customer: 'Priya', items: 'Sugar, Milk', total: 120, status: 'Draft', date: '04 Dec 2026' },
];

export const demoSales = [
  { label: 'Mon', value: 620 }, { label: 'Tue', value: 480 }, { label: 'Wed', value: 790 },
  { label: 'Thu', value: 540 }, { label: 'Fri', value: 930 }, { label: 'Sat', value: 710 }, { label: 'Sun', value: 860 },
];
