import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Zap, BarChart2, ShieldCheck, ArrowRight, Sparkles, AlertCircle } from 'lucide-react';
import { Button } from '../components/common/Button';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getFriendlyAuthErrorMessage } from '../utils/authErrors';

export const Welcome: React.FC = () => {
  const navigate = useNavigate();
  const { signInWithGoogle, enterDemoMode, isAuthenticated, authError, clearAuthError } = useAuth();
  const { showToast } = useToast();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (authError) {
      setError(authError);
    }
  }, [authError]);

  const handleGoogle = async () => {
    setError('');
    clearAuthError();
    setGoogleLoading(true);
    try {
      const mode = await signInWithGoogle();
      if (mode === 'popup') {
        showToast('Signed in with Google', 'success');
        navigate('/dashboard');
      }
    } catch (err: any) {
      console.warn('Google Sign-in status:', err);
      const friendly = getFriendlyAuthErrorMessage(err);
      setError(friendly);
      showToast(friendly, 'error');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleExploreDemo = () => {
    enterDemoMode();
    showToast('Entered offline demo preview mode (synthetic data)', 'info');
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/70 via-slate-50 to-white dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col justify-between p-6 sm:p-10 max-w-md mx-auto">
      {/* Header Brand */}
      <div className="pt-4 sm:pt-8 flex flex-col items-center text-center">
        <div className="w-18 h-18 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-md p-3.5 flex items-center justify-center mb-4 transition-transform hover:scale-105">
          <img
            src="/icon.svg"
            alt="Notebookly Logo"
            className="w-full h-full object-contain"
          />
        </div>
        <h1 className="text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-1.5">
          Notebookly
        </h1>
        <p className="text-sm font-semibold text-blue-600 dark:text-blue-400 mt-1">
          Simplifying the way teachers manage their classrooms.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 max-w-xs leading-relaxed">
          Your teaching, organized beautifully. Manage classes, student submissions, and notebook checking effortlessly.
        </p>
      </div>

      {/* Feature Highlights */}
      <div className="my-6 space-y-3">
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
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">Secure & Offline-Ready</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Syncs to cloud when online and works smoothly offline anytime.
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="space-y-3 pb-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 flex items-start gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">{error}</div>
          </div>
        )}
        {/* Primary Get Started Button -> routes to LOGIN by default */}
        <Button
          onClick={() => navigate('/sign-in')}
          variant="primary"
          size="lg"
          className="w-full text-sm font-bold shadow-md shadow-blue-600/20"
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Get Started
        </Button>

        {/* Google Authentication */}
        <button
          type="button"
          onClick={handleGoogle}
          disabled={googleLoading}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 border border-slate-300 dark:border-slate-700 rounded-2xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-2xs disabled:opacity-60 cursor-pointer"
        >
          {googleLoading ? (
            <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          ) : (
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
          )}
          <span>{googleLoading ? 'Connecting with Google...' : 'Continue with Google'}</span>
        </button>

        {/* Offline Synthetic Demo Mode */}
        <button
          type="button"
          onClick={handleExploreDemo}
          disabled={googleLoading}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200/60 dark:border-blue-800/60 transition-colors disabled:opacity-60 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Explore Demo Mode (Offline Synthetic Preview)</span>
        </button>

        {/* Create Account Link */}
        <p className="text-xs text-center text-slate-500 dark:text-slate-400 pt-1">
          Don't have an account?{' '}
          <Link
            to="/create-account"
            className="font-bold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Create Account
          </Link>
        </p>

        <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 pt-1">
          By continuing, you agree to our Terms & Privacy Policy.
        </p>
        <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 font-medium">
          Built with care by <span className="text-blue-600 dark:text-blue-400 font-semibold">ByteBuild</span>.
        </p>
      </div>
    </div>
  );
};
