import React, { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Laptop,
  Wifi,
  Database,
  Download,
  Trash2,
  Bell,
  Sparkles,
  Info,
  CheckCircle,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { useTheme } from '../contexts/ThemeContext';
import { useNetwork } from '../contexts/NetworkContext';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { firebaseSync } from '../services/firebaseSync';
import { localQueue } from '../services/localQueue';
import { sessionRecovery } from '../services/sessionRecovery';
import {
  firebaseConfig,
  APP_DOMAIN,
  checkFirestoreConnection,
  FirestoreConnectionState,
} from '../lib/firebase';
import { getCheckingPreferences, saveCheckingPreferences } from '../utils/preferences';
import { downloadJson } from '../utils/csvExport';

export const Settings: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const { isOnline, syncStatus, triggerSync } = useNetwork();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [prefs, setPrefs] = useState(() => getCheckingPreferences());
  const [dbState, setDbState] = useState<FirestoreConnectionState>('checking');

  useEffect(() => {
    let active = true;
    checkFirestoreConnection().then((state) => {
      if (active) setDbState(state);
    });
    return () => {
      active = false;
    };
  }, [isOnline, user?.id]);

  const handleToggleFeedback = (enabled: boolean) => {
    setPrefs(saveCheckingPreferences({ feedbackEnabled: enabled }));
  };

  const handleToggleAutoAdvance = (enabled: boolean) => {
    setPrefs(saveCheckingPreferences({ autoAdvance: enabled }));
  };

  const handleExportFullDB = async () => {
    try {
      const backup = await firebaseSync.exportFullDB(user?.id);
      downloadJson(backup, `Notebookly_Backup_${Date.now()}.json`);
      showToast('Database backup downloaded!', 'success');
    } catch {
      showToast('Backup export failed', 'error');
    }
  };

  const handleClearCache = () => {
    if ('caches' in window) {
      caches.keys().then((names) => {
        names.forEach((name) => caches.delete(name));
      });
    }
    showToast('Offline cache cleared successfully', 'success');
  };

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar title="Settings" />

      <div className="p-4 sm:p-6 lg:p-8 max-w-2xl mx-auto w-full space-y-6">
        {/* Appearance Section */}
        <Card padding="md" className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Appearance
          </h3>

          <div className="grid grid-cols-3 gap-2.5">
            <button
              onClick={() => setTheme('light')}
              className={`p-3 rounded-xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${
                theme === 'light'
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 text-blue-600 font-bold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <Sun className="w-5 h-5" />
              <span className="text-xs">Light</span>
            </button>

            <button
              onClick={() => setTheme('dark')}
              className={`p-3 rounded-xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 text-blue-600 font-bold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <Moon className="w-5 h-5" />
              <span className="text-xs">Dark</span>
            </button>

            <button
              onClick={() => setTheme('system')}
              className={`p-3 rounded-xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${
                theme === 'system'
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 text-blue-600 font-bold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <Laptop className="w-5 h-5" />
              <span className="text-xs">System</span>
            </button>
          </div>
        </Card>

        {/* Checking Preferences */}
        <Card padding="md" className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Checking Preferences
          </h3>

          <div className="space-y-2">
            <div className="flex items-center justify-between p-2 rounded-xl">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Haptic Feedback
                </p>
                <p className="text-[11px] text-slate-500">
                  Subtle vibration feedback when changing student submission status
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.feedbackEnabled}
                onChange={(e) => handleToggleFeedback(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between p-2 rounded-xl">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Auto-Advance to Next Student
                </p>
                <p className="text-[11px] text-slate-500">
                  Move automatically to next record upon selecting status
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.autoAdvance}
                onChange={(e) => handleToggleAutoAdvance(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
              />
            </div>
          </div>
        </Card>

        {/* Cloud & Domain Integration */}
        <Card padding="md" className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Cloud & Domain Integration
          </h3>

          <div className="space-y-2">
            <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span className="font-bold text-slate-900 dark:text-slate-100">Firebase Firestore</span>
                </div>
                {!isOnline || dbState === 'offline' ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    Offline
                  </span>
                ) : user?.isDemoMode ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                    Demo Mode
                  </span>
                ) : dbState === 'error' ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                    Connection Error
                  </span>
                ) : user && dbState === 'connected' ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Connected
                  </span>
                ) : dbState === 'checking' ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    Checking...
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    Signed Out
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-blue-200/40 dark:border-blue-900/40">
                <div>
                  <span className="text-slate-400 block text-[10px]">Project ID</span>
                  <span className="font-mono font-medium truncate block">{firebaseConfig.projectId || 'ai-studio'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Database ID</span>
                  <span className="font-mono font-medium truncate block">{firebaseConfig.firestoreDatabaseId || '(default)'}</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold text-slate-900 dark:text-slate-100">Current Host</p>
                  <p className="text-[11px] font-mono text-blue-600 dark:text-blue-400 truncate">
                    {typeof window !== 'undefined' ? window.location.hostname : APP_DOMAIN}
                  </p>
                </div>
                <div className="text-right space-y-0.5 min-w-0">
                  <p className="text-[10px] font-semibold text-slate-400">Configured Domain</p>
                  <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                    {APP_DOMAIN}
                  </p>
                </div>
              </div>
              <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 text-[10px] text-slate-500 dark:text-slate-400">
                Auth Domain: <span className="font-mono">{firebaseConfig.authDomain}</span>
              </div>
            </div>
          </div>
        </Card>

        {/* Offline & Data Backup */}
        <Card padding="md" className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Data & Offline Sync
          </h3>

          <div className="space-y-2">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-2.5">
                <Wifi className="w-4 h-4 text-emerald-600" />
                <div>
                  <p className="font-bold text-slate-900 dark:text-slate-100">
                    Network Status: {isOnline ? 'Online' : 'Offline'}
                  </p>
                  <p className="text-[11px] text-slate-400">Sync state: {syncStatus}</p>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={triggerSync}>
                Force Sync
              </Button>
            </div>

            <button
              onClick={handleExportFullDB}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Download className="w-4 h-4 text-blue-600" />
                <span>Export Full Backup (JSON)</span>
              </div>
              <span className="text-[10px] text-slate-400">Download Data</span>
            </button>

            <button
              onClick={handleClearCache}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Trash2 className="w-4 h-4 text-slate-500" />
                <span>Clear PWA Offline Cache</span>
              </div>
              <span className="text-[10px] text-slate-400">Free Cache</span>
            </button>

            <button
              onClick={() => {
                localQueue.purgeUnscopedLegacyCache();
                sessionRecovery.purgeUnscopedDrafts();
                showToast('Purged legacy unscoped cache keys', 'success');
              }}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Trash2 className="w-4 h-4 text-amber-500" />
                <span>Purge Unscoped Legacy Data</span>
              </div>
              <span className="text-[10px] text-slate-400">Sanitize Storage</span>
            </button>
          </div>
        </Card>

        {/* App Info & About */}
        <Card padding="md" className="space-y-2 text-center text-xs">
          <div className="flex items-center justify-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
            <Info className="w-4 h-4 text-blue-600" />
            <span>Notebookly Version 1.0.0</span>
          </div>
          <p className="text-slate-500 max-w-sm mx-auto leading-relaxed">
            Engineered for teachers to simplify classroom notebook checking and performance tracking.
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium pt-1">
            Built with care by <span className="text-blue-600 dark:text-blue-400 font-semibold">ByteBuild</span>.
          </p>
        </Card>
      </div>
    </div>
  );
};
