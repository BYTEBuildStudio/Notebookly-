import React from 'react';
import { WifiOff, RefreshCw, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNetwork } from '../../contexts/NetworkContext';

export const OfflineBanner: React.FC = () => {
  const { isOnline, syncStatus, triggerSync } = useNetwork();

  if (isOnline && syncStatus !== 'failed') return null;

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        <span className="truncate">
          {!isOnline
            ? 'You are offline. Changes are saved locally and will sync when reconnected.'
            : 'Sync failed. Check connection and tap retry.'}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Link
          to="/offline"
          className="text-[11px] underline text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white hidden sm:inline-flex items-center gap-0.5"
        >
          View status
        </Link>
        <button
          onClick={triggerSync}
          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] flex items-center gap-1 transition-colors"
        >
          <RefreshCw className="w-3 h-3" />
          Retry
        </button>
      </div>
    </div>
  );
};

