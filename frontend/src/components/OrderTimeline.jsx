import React from 'react';
import { BadgeCheck, Boxes, CheckCircle2, Clock3, Package, Send, Truck, XCircle } from 'lucide-react';

const STEPS = [
  { key: 'request_submitted', label: 'Request Submitted', icon: Send },
  { key: 'awaiting_owner_confirmation', label: 'Awaiting Confirmation', icon: Clock3 },
  { key: 'confirmed', label: 'Confirmed', icon: BadgeCheck },
  { key: 'preparing', label: 'Preparing', icon: Package },
  { key: 'ready', label: 'Ready / Dispatched', icon: Truck },
  { key: 'completed', label: 'Completed', icon: CheckCircle2 },
];

const ORDER_INDEX = {
  request_submitted: 0,
  awaiting_owner_confirmation: 1,
  confirmed: 2,
  preparing: 3,
  ready: 4,
  dispatched: 4,
  completed: 5,
};

export default function OrderTimeline({ status }) {
  if (status === 'rejected' || status === 'cancelled') {
    return (
      <div className="timeline-preview" style={{ color: '#8e4038', background: '#faeeeb' }}>
        <span style={{ fontWeight: 700 }}>
          <XCircle size={15} /> Order {status === 'rejected' ? 'Rejected' : 'Cancelled'}
        </span>
      </div>
    );
  }

  const currentIdx = ORDER_INDEX[status] ?? 0;

  return (
    <div className="timeline-preview">
      {STEPS.map((step, idx) => {
        const Icon = step.icon;
        const isDone = idx < currentIdx || (status === 'completed' && idx === 5);
        const isCurrent = idx === currentIdx && status !== 'completed';
        return (
          <span key={step.key} className={isDone ? 'done' : isCurrent ? 'current' : ''}>
            <Icon size={14} />
            {step.label}
          </span>
        );
      })}
    </div>
  );
}
