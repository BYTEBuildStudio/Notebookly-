import React, { useState, useEffect } from 'react';
import { WifiOff, RefreshCw, AlertCircle, ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNetwork } from '../contexts/NetworkContext';

export const Offline: React.FC = () => {
  const navigate = useNavigate();
  const { isOnline, triggerSync } = useNetwork();
  const [checking, setChecking] = useState(false);
  const [reconnected, setReconnected] = useState(false);

  useEffect(() => {
    if (isOnline) {
      setReconnected(true);
      const timer = setTimeout(() => {
        navigate(-1);
      }, 1500);
      return () => clearTimeout(timer);
    } else {
      setReconnected(false);
    }
  }, [isOnline, navigate]);

  const handleRetry = async () => {
    setChecking(true);
    try {
      await triggerSync();
      if (navigator.onLine) {
        setReconnected(true);
        setTimeout(() => {
          window.location.reload();
        }, 600);
      }
    } finally {
      setTimeout(() => {
        setChecking(false);
      }, 800);
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col items-center justify-center p-4 md:p-8 text-center animate-fadeIn">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl shadow-slate-200/50 dark:shadow-none flex flex-col items-center">
        {/* Status Icon */}
        <div className="relative mb-6">
          <div className={`w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 ${
            reconnected 
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400' 
              : 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400'
          }`}>
            {reconnected ? (
              <CheckCircle2 className="w-10 h-10 animate-bounce" />
            ) : (
              <WifiOff className="w-10 h-10" />
            )}
          </div>
          {!reconnected && (
            <span className="absolute top-0 right-0 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-red-500 border-2 border-white dark:border-slate-900"></span>
            </span>
          )}
        </div>

        {/* Live Badge */}
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold mb-4 border ${
          reconnected
            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
            : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
        }`}>
          <span className={`w-2 h-2 rounded-full ${reconnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          <span>{reconnected ? 'Connection Restored!' : 'No Active Connection'}</span>
        </div>

        {/* Heading & Subtext */}
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
          {reconnected ? 'Back Online' : 'You are offline'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm mb-6">
          {reconnected
            ? 'Your internet connection has been re-established. Synchronizing and reloading your workspace...'
            : 'Notebookly cannot reach the server right now. All local changes remain safely preserved on your device.'}
        </p>

        {/* Primary Action Button */}
        <button
          id="retry-connection-btn"
          onClick={handleRetry}
          disabled={checking || reconnected}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-75 text-white font-semibold py-3.5 px-6 rounded-xl flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg shadow-blue-500/20 active:scale-[0.99] text-sm"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Checking network...' : reconnected ? 'Reloading...' : 'Retry Connection'}</span>
        </button>

        {/* Secondary Back Action */}
        <button
          onClick={() => navigate('/dashboard')}
          className="mt-3 w-full py-2.5 px-4 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Dashboard</span>
        </button>

        {/* Offline Safety Note */}
        <div className="w-full mt-6 pt-5 border-t border-slate-100 dark:border-slate-800/80 text-left">
          <div className="flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
            <span>
              <strong>Offline-Ready:</strong> You can continue checking notebooks, reviewing rosters, and marking student statuses offline. They will automatically sync when you reconnect.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
