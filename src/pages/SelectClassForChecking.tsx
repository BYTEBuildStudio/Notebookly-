import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, CheckSquare, ListOrdered, ArrowRight, ChevronRight } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Skeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';

export const SelectClassForChecking: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [checkingMode, setCheckingMode] = useState<'card' | 'quick'>('card');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(false);
      try {
        const res = await firebaseSync.getClasses(user?.id);
        setClasses(res.classes);
        if (res.classes.length > 0) {
          setSelectedClassId(res.classes[0].id);
        }
      } catch (err) {
        console.error('Failed to load classes', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user?.id]);

  const handleStart = () => {
    if (!selectedClassId) return;
    if (checkingMode === 'quick') {
      navigate(`/check/quick/${selectedClassId}`);
    } else {
      navigate(`/check/session/${selectedClassId}`);
    }
  };

  return (
    <div className="flex-1 flex flex-col pb-20">
      <TopBar title="Start Checking" showBack />

      <div className="p-4 sm:p-6 lg:p-8 max-w-2xl mx-auto w-full space-y-6">
        <div>
          <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-slate-100">
            Select a Class
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Choose the class and mode you want to start notebook checking for.
          </p>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <ErrorState onRetry={() => window.location.reload()} />
        ) : classes.length === 0 ? (
          <EmptyState
            type="classes"
            title="No classes available"
            description="Create your first classroom before starting a notebook checking session."
            actionLabel="Add Class"
            onAction={() => navigate('/classes/add')}
          />
        ) : (
          <>
            {/* Class Cards */}
            <div className="space-y-3">
              {classes.map((c) => {
                const isSelected = selectedClassId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedClassId(c.id)}
                    className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm ${
                          isSelected
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {c.name}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {c.subject} • {c.studentCount ?? 0} Students
                        </p>
                      </div>
                    </div>

                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        isSelected
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mode selection */}
            <div className="pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3 px-1">
                Checking Mode
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCheckingMode('card')}
                  className={`p-4 rounded-2xl border-2 flex flex-col items-center text-center transition-all cursor-pointer ${
                    checkingMode === 'card'
                      ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <CheckSquare className="w-6 h-6 mb-2 text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-bold">Card-by-Card</span>
                  <span className="text-[10px] text-slate-500 mt-0.5">Focus mode</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCheckingMode('quick')}
                  className={`p-4 rounded-2xl border-2 flex flex-col items-center text-center transition-all cursor-pointer ${
                    checkingMode === 'quick'
                      ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <ListOrdered className="w-6 h-6 mb-2 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-bold">Quick List</span>
                  <span className="text-[10px] text-slate-500 mt-0.5">Fast one-tap</span>
                </button>
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              onClick={handleStart}
              disabled={!selectedClassId}
              className="w-full mt-4"
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Begin Checking Session
            </Button>
          </>
        )}
      </div>
    </div>
  );
};
