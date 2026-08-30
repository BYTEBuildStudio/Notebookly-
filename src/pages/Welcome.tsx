import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckSquare, Zap, BarChart2, ShieldCheck, ArrowRight } from 'lucide-react';
import { Button } from '../components/common/Button';

export const Welcome: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/60 via-slate-50 to-white dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col justify-between p-6 sm:p-10 max-w-md mx-auto">
      {/* Header Brand */}
      <div className="pt-6 sm:pt-10 flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/30 mb-4 animate-in zoom-in-75 duration-300">
          <CheckSquare className="w-9 h-9" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-1.5">
          Notebookly
        </h1>
        <p className="text-sm font-semibold text-blue-600 dark:text-blue-400 mt-1">
          Simplifying the way teachers manage their classrooms.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-xs leading-relaxed">
          Your teaching, organized beautifully. Manage classes, students, and notebook checking effortlessly.
        </p>
      </div>

      {/* Feature Highlights matching the design mockup */}
      <div className="my-8 space-y-3.5">
        <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">Fast Checking</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Check notebooks in seconds with single-tap or rapid list mode.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <BarChart2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">Smart Reports</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Understand student submission trends and class performance over time.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">Secure & Private</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Your classroom records stay safe, backed up, and synced automatically.
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="space-y-3 pb-4">
        <Button
          onClick={() => navigate('/create-account')}
          variant="primary"
          size="lg"
          className="w-full"
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Get Started
        </Button>
        <Button
          onClick={() => navigate('/sign-in')}
          variant="outline"
          size="lg"
          className="w-full"
        >
          Sign In
        </Button>
        <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 pt-2">
          By continuing, you agree to our Terms & Privacy Policy.
        </p>
        <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 pt-1 font-medium">
          Built with purpose by <span className="text-blue-600 dark:text-blue-400 font-semibold">ByteBuild</span>.
        </p>
      </div>
    </div>
  );
};
