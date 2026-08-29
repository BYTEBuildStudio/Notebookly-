import React from 'react';
import { BookOpen, Users, History, BarChart3, Search } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  type?: 'classes' | 'students' | 'history' | 'reports' | 'search';
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  type = 'classes',
  title,
  description,
  actionLabel,
  onAction,
}) => {
  const configs = {
    classes: {
      icon: <BookOpen className="w-8 h-8 text-blue-500" />,
      defaultTitle: 'No classes yet',
      defaultDescription: 'Create your first class to get started organizing your students and checks.',
      defaultAction: 'Add Class',
      bgColor: 'bg-blue-50 dark:bg-blue-950/40 border-blue-100 dark:border-blue-900/50',
    },
    students: {
      icon: <Users className="w-8 h-8 text-indigo-500" />,
      defaultTitle: 'No students yet',
      defaultDescription: 'Add students to this class to start notebook checking sessions.',
      defaultAction: 'Add Students',
      bgColor: 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-100 dark:border-indigo-900/50',
    },
    history: {
      icon: <History className="w-8 h-8 text-emerald-500" />,
      defaultTitle: 'No history yet',
      defaultDescription: 'Your completed and saved checking sessions will appear here.',
      defaultAction: 'Start Checking',
      bgColor: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-100 dark:border-emerald-900/50',
    },
    reports: {
      icon: <BarChart3 className="w-8 h-8 text-amber-500" />,
      defaultTitle: 'No reports yet',
      defaultDescription: 'Complete checking sessions to generate comprehensive performance reports.',
      defaultAction: 'Start Checking',
      bgColor: 'bg-amber-50 dark:bg-amber-950/40 border-amber-100 dark:border-amber-900/50',
    },
    search: {
      icon: <Search className="w-8 h-8 text-slate-400" />,
      defaultTitle: 'No results found',
      defaultDescription: 'Try adjusting your search terms or clearing the active filters.',
      defaultAction: 'Clear Search',
      bgColor: 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800',
    },
  };

  const current = configs[type];

  return (
    <div className="flex flex-col items-center justify-center text-center p-8 sm:p-12 my-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40">
      <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 border ${current.bgColor}`}>
        {current.icon}
      </div>
      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5">
        {title || current.defaultTitle}
      </h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mb-6 leading-relaxed">
        {description || current.defaultDescription}
      </p>
      {(actionLabel || current.defaultAction) && onAction && (
        <Button onClick={onAction} variant="primary" size="md">
          {actionLabel || current.defaultAction}
        </Button>
      )}
    </div>
  );
};
