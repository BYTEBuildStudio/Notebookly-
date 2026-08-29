import React, { useState } from 'react';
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
import { api } from '../services/api';

export const Settings: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const { isOnline, syncStatus, triggerSync } = useNetwork();
  const { showToast } = useToast();

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);

  const handleExportFullDB = async () => {
    try {
      const [classesRes, studentsRes, historyRes] = await Promise.all([
        api.getClasses(),
        api.getStudents(),
        api.getCheckingSessions(),
      ]);

      const backup = {
        exportedAt: new Date().toISOString(),
        version: '1.0.0',
        classes: classesRes.classes,
        students: studentsRes.students,
        checkingSessions: historyRes.sessions,
      };

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
      const link = document.createElement('a');
      link.setAttribute('href', dataStr);
      link.setAttribute('download', `Notebookly_Backup_${Date.now()}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      showToast('Database backup downloaded!', 'success');
    } catch (err: any) {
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
                  Audio & Haptic Feedback
                </p>
                <p className="text-[11px] text-slate-500">
                  Subtle sound cues when changing student submission status
                </p>
              </div>
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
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
                checked={hapticsEnabled}
                onChange={(e) => setHapticsEnabled(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
              />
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
        </Card>
      </div>
    </div>
  );
};
