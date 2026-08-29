import React from 'react';
import { CheckingStatus } from '../../types';

interface BadgeProps {
  status?: CheckingStatus | 'active' | 'pending' | 'archived' | string;
  label?: string;
  size?: 'sm' | 'md';
  variant?: 'solid' | 'subtle' | 'outline';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  status,
  label,
  size = 'md',
  className = '',
}) => {
  const normStatus = (status || label || '').toUpperCase();

  let text = label || status || '';
  let colorClasses = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';

  if (normStatus === 'COMPLETE' || normStatus === 'ACTIVE') {
    text = label || (normStatus === 'ACTIVE' ? 'Active' : 'Complete');
    colorClasses = 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80';
  } else if (normStatus === 'INCOMPLETE' || normStatus === 'PENDING') {
    text = label || (normStatus === 'PENDING' ? 'Pending' : 'Incomplete');
    colorClasses = 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80';
  } else if (normStatus === 'NOT_SUBMITTED' || normStatus === 'NOT SUBMITTED') {
    text = label || 'Not Submitted';
    colorClasses = 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80';
  } else if (normStatus === 'ABSENT') {
    text = label || 'Absent';
    colorClasses = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700';
  }

  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-[11px] font-semibold' : 'px-2.5 py-1 text-xs font-semibold';

  return (
    <span
      className={`inline-flex items-center rounded-full tracking-tight shrink-0 whitespace-nowrap select-none ${sizeClasses} ${colorClasses} ${className}`}
    >
      {text}
    </span>
  );
};
