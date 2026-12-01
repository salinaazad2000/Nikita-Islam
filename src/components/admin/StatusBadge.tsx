import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  // Order statuses
  Pending: 'bg-amber-50 text-amber-800 border-amber-200/80',
  Confirmed: 'bg-purple-50 text-[#6B21A8] border-purple-200/80',
  Processing: 'bg-indigo-50 text-indigo-800 border-indigo-200/80',
  Packed: 'bg-sky-50 text-sky-800 border-sky-200/80',
  Shipped: 'bg-violet-50 text-violet-800 border-violet-200/80',
  Delivered: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  Cancelled: 'bg-rose-50 text-rose-800 border-rose-200/80',
  Refunded: 'bg-slate-100 text-slate-700 border-slate-200/80',

  // Payment statuses
  Paid: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  Failed: 'bg-rose-50 text-rose-800 border-rose-200/80',
  'Partially Refunded': 'bg-amber-50 text-amber-800 border-amber-200/80',

  // Stock & Product statuses
  Healthy: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  'In Stock': 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  'Low Stock': 'bg-amber-50 text-amber-800 border-amber-200/80',
  'Out of Stock': 'bg-rose-50 text-rose-800 border-rose-200/80',
  published: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  draft: 'bg-amber-50 text-amber-800 border-amber-200/80',
  archived: 'bg-slate-100 text-slate-600 border-slate-200/80',

  // Accounts & Logs
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200/80',
  blocked: 'bg-rose-50 text-rose-800 border-rose-200/80',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  failed: 'bg-rose-50 text-rose-800 border-rose-200/80',
};

export const StatusBadge: React.FC<{ value: string; className?: string }> = ({
  value,
  className = '',
}) => {
  const style = STATUS_STYLES[value] ?? 'bg-[#F6F0FA] text-[#3B0D44] border-[#E8DCF2]';
  const label = value.charAt(0).toUpperCase() + value.slice(1);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold tracking-wide border rounded whitespace-nowrap ${style} ${className}`}
    >
      {label}
    </span>
  );
};
