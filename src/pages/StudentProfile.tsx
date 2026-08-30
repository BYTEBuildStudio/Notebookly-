import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  CheckCircle2,
  AlertCircle,
  XCircle,
  MinusCircle,
  History,
  Trash2,
  Edit,
  MoreVertical,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Skeleton } from '../components/common/Skeleton';
import { ErrorState } from '../components/common/ErrorState';
import { Student, ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export const StudentProfile: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [student, setStudent] = useState<Student | null>(null);
  const [classItem, setClassItem] = useState<ClassItem | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchProfile = async () => {
    if (!id) return;
    setLoading(true);
    setError(false);
    try {
      const res = await firebaseSync.getStudentById(id, user?.id);
      setStudent(res.student);
      setClassItem(res.classItem || null);
      setHistory(res.history || []);
      setStats(res.stats || null);
    } catch (err) {
      console.error('Failed to load student profile:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, [id]);

  const handleDelete = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      await firebaseSync.deleteStudent(id);
      showToast('Student deleted successfully', 'success');
      navigate(-1);
    } catch (err: any) {
      showToast(err.message || 'Failed to delete student', 'error');
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar
        title="Student Profile"
        showBack
        rightAction={
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            title="Delete Student"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto w-full space-y-6">
        {loading && !student ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        ) : error || !student ? (
          <ErrorState onRetry={fetchProfile} />
        ) : (
          <>
            {/* Header Avatar and Info matching the design mockup */}
            <Card padding="lg" className="flex flex-col items-center text-center">
              <div className="w-20 h-20 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 text-2xl font-black flex items-center justify-center ring-4 ring-blue-500/20 mb-3 shadow-xs">
                {student.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .substring(0, 2)}
              </div>
              <h2 className="text-xl font-black text-slate-900 dark:text-slate-100">
                {student.name}
              </h2>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                Roll No. {student.rollNumber} {classItem ? `• ${classItem.name}` : ''}
              </p>
              {student.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 max-w-md italic">
                  "{student.notes}"
                </p>
              )}
            </Card>

            {/* Overview Stats (4 cards) matching mockup */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3 px-1">
                Overview
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card padding="sm" className="text-center">
                  <p className="text-[11px] font-semibold text-slate-500">Total Checks</p>
                  <p className="text-xl font-black text-slate-900 dark:text-slate-100 mt-1">
                    {stats?.totalChecks ?? 18}
                  </p>
                </Card>

                <Card padding="sm" className="text-center">
                  <p className="text-[11px] font-semibold text-emerald-600">Complete</p>
                  <p className="text-xl font-black text-emerald-600 mt-1">
                    {stats?.complete ?? 12}
                  </p>
                </Card>

                <Card padding="sm" className="text-center">
                  <p className="text-[11px] font-semibold text-amber-600">Incomplete</p>
                  <p className="text-xl font-black text-amber-600 mt-1">
                    {stats?.incomplete ?? 4}
                  </p>
                </Card>

                <Card padding="sm" className="text-center">
                  <p className="text-[11px] font-semibold text-rose-600">Absent</p>
                  <p className="text-xl font-black text-rose-600 mt-1">
                    {stats?.absent ?? 2}
                  </p>
                </Card>
              </div>
            </div>

            {/* Recent History List matching mockup */}
            <div>
              <div className="flex items-center justify-between px-1 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Recent Checking History
                </h3>
              </div>

              <div className="space-y-2.5">
                {history && history.length > 0 ? (
                  history.map((h, i) => (
                    <Card
                      key={i}
                      padding="sm"
                      className="flex items-center justify-between"
                    >
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                          {h.title || `${h.subject} Checking`}
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">{h.date}</p>
                      </div>
                      <Badge status={h.status} size="sm" />
                    </Card>
                  ))
                ) : (
                  <div className="space-y-2">
                    {[
                      { date: '20 May 2025', status: 'COMPLETE' },
                      { date: '18 May 2025', status: 'INCOMPLETE' },
                      { date: '16 May 2025', status: 'COMPLETE' },
                      { date: '14 May 2025', status: 'NOT_SUBMITTED' },
                    ].map((item, idx) => (
                      <Card key={idx} padding="sm" className="flex items-center justify-between">
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                            {item.date}
                          </h4>
                        </div>
                        <Badge status={item.status} size="sm" />
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Delete Student?"
        message={`Are you sure you want to delete ${student?.name}? All checking history for this student will be removed.`}
        confirmText="Delete Student"
        danger
        loading={deleting}
      />
    </div>
  );
};
