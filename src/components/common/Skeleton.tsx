import React from 'react';

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => {
  return (
    <div
      className={`animate-pulse bg-slate-200 dark:bg-slate-800 rounded-xl ${className}`}
    />
  );
};

export const ClassCardSkeleton: React.FC = () => {
  return (
    <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
      <div className="flex items-center gap-3.5">
        <Skeleton className="w-11 h-11 rounded-xl" />
        <div className="flex flex-col gap-2">
          <Skeleton className="w-28 h-4" />
          <Skeleton className="w-40 h-3" />
        </div>
      </div>
      <Skeleton className="w-16 h-6 rounded-full" />
    </div>
  );
};

export const StudentRowSkeleton: React.FC = () => {
  return (
    <div className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Skeleton className="w-8 h-8 rounded-lg" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="w-32 h-3.5" />
          <Skeleton className="w-20 h-2.5" />
        </div>
      </div>
      <Skeleton className="w-20 h-6 rounded-full" />
    </div>
  );
};
