import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Share2,
  Download,
  Home,
  BookOpen,
  ArrowRight,
  Printer,
  FileSpreadsheet,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { DonutChart } from '../components/common/DonutChart';
import { Skeleton } from '../components/common/Skeleton';
import { ErrorState } from '../components/common/ErrorState';
import { CheckingSession } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export const CheckingSummary: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [session, setSession] = useState<CheckingSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function load() {
      if (!sessionId) return;
      setLoading(true);
      setError(false);
      try {
        const res = await firebaseSync.getCheckingSessionById(sessionId, user?.id);
        setSession(res.session);
      } catch (err) {
        console.error('Failed to load session summary', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [sessionId, user?.id]);

  const handleExportCSV = () => {
    if (!session) return;
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      'Roll Number,Student Name,Status,Remarks\n' +
      session.records
        .map(
          (r) =>
            `"${r.rollNumber}","${r.studentName}","${r.status}","${r.remarks || ''}"`
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Notebookly_${session.className.replace(/\s+/g, '_')}_${session.date}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('CSV export downloaded!', 'success');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 pb-20">
      <TopBar title="Checking Summary" />

      <div className="p-4 sm:p-6 lg:p-8 max-w-2xl mx-auto w-full space-y-6">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
            <Skeleton className="h-32 w-full rounded-2xl" />
          </div>
        ) : error || !session ? (
          <ErrorState onRetry={() => window.location.reload()} />
        ) : (
          <>
            {/* Header Success Box matching mockup */}
            <div className="text-center py-2">
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3 shadow-md shadow-emerald-500/20">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">
                Session Completed!
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {session.className} • {session.subject} • {session.date}
              </p>
            </div>

            {/* Donut Chart Card matching design mockup */}
            <Card padding="lg" className="flex flex-col items-center justify-center text-center">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-6">
                Submission Breakdown
              </h3>

              <DonutChart
                total={session.totalStudents}
                centerLabel={`${session.totalStudents}`}
                centerSublabel="Total Students"
                size={200}
                strokeWidth={26}
                segments={[
                  { label: 'Complete', value: session.completeCount, color: '#16a34a' },
                  { label: 'Incomplete', value: session.incompleteCount, color: '#f97316' },
                  { label: 'Not Submitted', value: session.notSubmittedCount, color: '#ef4444' },
                  { label: 'Absent', value: session.absentCount, color: '#64748b' },
                ]}
              />

              {/* 4 Stat Boxes matching mockup */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full mt-8">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900 text-center">
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Complete</p>
                  <p className="text-xl font-black text-emerald-800 dark:text-emerald-300 mt-0.5">
                    {session.completeCount}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900 text-center">
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400">Incomplete</p>
                  <p className="text-xl font-black text-amber-800 dark:text-amber-300 mt-0.5">
                    {session.incompleteCount}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900 text-center">
                  <p className="text-[11px] font-bold text-rose-700 dark:text-rose-400">Missing</p>
                  <p className="text-xl font-black text-rose-800 dark:text-rose-300 mt-0.5">
                    {session.notSubmittedCount}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                  <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Absent</p>
                  <p className="text-xl font-black text-slate-800 dark:text-slate-200 mt-0.5">
                    {session.absentCount}
                  </p>
                </div>
              </div>
            </Card>

            {/* Quick Export & Actions */}
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={handleExportCSV}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Export CSV</span>
              </button>

              <button
                onClick={handlePrint}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-blue-600" />
                <span>Print Report</span>
              </button>
            </div>

            {/* Return Actions */}
            <div className="space-y-2.5 pt-2">
              <Button
                variant="primary"
                size="lg"
                onClick={() => navigate('/dashboard')}
                className="w-full"
                leftIcon={<Home className="w-4 h-4" />}
              >
                Return to Dashboard
              </Button>

              <Button
                variant="outline"
                size="lg"
                onClick={() => navigate(`/classes/${session.classId}`)}
                className="w-full"
                leftIcon={<BookOpen className="w-4 h-4" />}
              >
                View Class Details
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
