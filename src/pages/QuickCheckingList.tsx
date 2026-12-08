import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  XCircle,
  MinusCircle,
  Check,
  RotateCcw,
  Sparkles,
  ArrowLeft,
  Users,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { StudentRowSkeleton } from '../components/common/Skeleton';
import { ErrorState } from '../components/common/ErrorState';
import { Student, CheckingStatus, ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { sessionRecovery } from '../services/sessionRecovery';
import { haptics } from '../services/haptics';

export const QuickCheckingList: React.FC = () => {
  const { classId } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [classItem, setClassItem] = useState<ClassItem | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [records, setRecords] = useState<Record<string, CheckingStatus>>({});
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      if (!classId) return;
      setLoading(true);
      setError(false);
      try {
        const res = await firebaseSync.getClassById(classId, user?.id);
        setClassItem(res.classItem);
        setStudents(res.students);

        const draft = user?.id ? sessionRecovery.getDraft(user.id, classId) : null;

        const initial: Record<string, CheckingStatus> = {};
        res.students.forEach((s) => {
          const draftMatch = draft?.records?.find((r) => r.studentId === s.id);
          initial[s.id] = (draftMatch?.status as CheckingStatus) || s.lastCheckingStatus || 'COMPLETE';
        });
        setRecords(initial);

        if (draft && draft.records && draft.records.length > 0) {
          showToast('Restored your in-progress quick check session', 'info');
        }
      } catch (err) {
        console.error('Failed to load class', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [classId, user?.id]);

  // Auto-save draft on state change scoped to current teacher
  useEffect(() => {
    if (!classId || !classItem || students.length === 0 || !user?.id) return;
    const draftRecords = students.map((s) => ({
      studentId: s.id,
      studentName: s.name,
      rollNumber: s.rollNumber,
      status: records[s.id] || 'COMPLETE',
      remarks: '',
    }));
    sessionRecovery.saveDraft(
      user.id,
      classId,
      classItem.name,
      classItem.subject,
      0,
      draftRecords,
      'quick'
    );
  }, [records, classId, classItem, students, user?.id]);

  const setStatus = (studentId: string, status: CheckingStatus) => {
    haptics.light();
    setRecords((prev) => ({
      ...prev,
      [studentId]: status,
    }));
  };

  const markAll = (status: CheckingStatus) => {
    haptics.medium();
    const updated: Record<string, CheckingStatus> = {};
    students.forEach((s) => {
      updated[s.id] = status;
    });
    setRecords(updated);
  };

  const counts = {
    COMPLETE: Object.values(records).filter((s) => s === 'COMPLETE').length,
    INCOMPLETE: Object.values(records).filter((s) => s === 'INCOMPLETE').length,
    NOT_SUBMITTED: Object.values(records).filter((s) => s === 'NOT_SUBMITTED').length,
    ABSENT: Object.values(records).filter((s) => s === 'ABSENT').length,
  };

  const handleFinish = async () => {
    if (!classItem) return;
    setSubmitting(true);
    try {
      const studentRecordsArray = students.map((s) => ({
        studentId: s.id,
        studentName: s.name,
        rollNumber: s.rollNumber,
        status: records[s.id] || 'COMPLETE',
        remarks: '',
      }));

      const res = await firebaseSync.createCheckingSession(
        {
          classId: classItem.id,
          className: classItem.name,
          subject: classItem.subject,
          date: new Date().toISOString(),
          title: `${classItem.name} • Quick Check`,
          records: studentRecordsArray,
        },
        user?.id
      );

      if (user?.id) {
        sessionRecovery.clearDraft(user.id, classItem.id);
      }
      haptics.success();

      showToast('Checking session saved!', 'success');
      navigate(`/check/summary/${res.session.id}`);
    } catch (err: any) {
      haptics.error();
      showToast(err.message || 'Failed to save session', 'error');
    } finally {
      setSubmitting(false);
      setShowFinishConfirm(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 pb-20">
      <TopBar
        title={`Quick Check: ${classItem?.name || ''}`}
        showBack
        onBack={() => setShowExitConfirm(true)}
        rightAction={
          <Button
            size="sm"
            variant="success"
            disabled={students.length === 0}
            onClick={() => setShowFinishConfirm(true)}
            leftIcon={<Check className="w-4 h-4" />}
          >
            Finish
          </Button>
        }
      />

      <div className="p-4 sm:p-6 max-w-3xl mx-auto w-full space-y-4">
        {/* Quick Tally Bar */}
        <div className="sticky top-14 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="text-emerald-600">✓ {counts.COMPLETE} Done</span>
            <span className="text-amber-600">! {counts.INCOMPLETE} Incomplete</span>
            <span className="text-rose-600">✕ {counts.NOT_SUBMITTED} Missing</span>
            <span className="text-slate-500">- {counts.ABSENT} Absent</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => markAll('COMPLETE')}
              className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 hover:bg-emerald-100"
            >
              Mark All Done
            </button>
            <button
              onClick={() => navigate(`/check/session/${classId}`)}
              className="text-[11px] font-semibold px-2 py-1 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950"
            >
              Card View
            </button>
          </div>
        </div>

        {/* Student Rows */}
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <StudentRowSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <ErrorState onRetry={() => window.location.reload()} />
        ) : students.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-md mx-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
              <Users className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              No Students in {classItem?.name || 'Class'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Add students manually or scan a student attendance register with AI before starting rapid checking.
            </p>
            <div className="flex gap-2.5 mt-5">
              <Button
                size="sm"
                variant="primary"
                onClick={() => navigate(`/students/add?classId=${classId}`)}
              >
                Add Student
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate(`/scanner?targetClassId=${classId}`)}
              >
                Scan Register
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {students.map((student, idx) => {
              const currentStatus = records[student.id] || 'COMPLETE';
              return (
                <div
                  key={student.id}
                  className="p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center font-bold text-xs shrink-0">
                      {student.rollNumber || `${idx + 1}`}
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                        {student.name}
                      </h4>
                      <p className="text-[11px] text-slate-400">Roll No. {student.rollNumber}</p>
                    </div>
                  </div>

                  {/* 4 Inline One-Tap Buttons */}
                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setStatus(student.id, 'COMPLETE')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        currentStatus === 'COMPLETE'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-emerald-50'
                      }`}
                      title="Complete"
                    >
                      ✓ Complete
                    </button>

                    <button
                      type="button"
                      onClick={() => setStatus(student.id, 'INCOMPLETE')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        currentStatus === 'INCOMPLETE'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-amber-50'
                      }`}
                      title="Incomplete"
                    >
                      ! Incomp
                    </button>

                    <button
                      type="button"
                      onClick={() => setStatus(student.id, 'NOT_SUBMITTED')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        currentStatus === 'NOT_SUBMITTED'
                          ? 'bg-rose-500 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-rose-50'
                      }`}
                      title="Not Submitted"
                    >
                      ✕ Missing
                    </button>

                    <button
                      type="button"
                      onClick={() => setStatus(student.id, 'ABSENT')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        currentStatus === 'ABSENT'
                          ? 'bg-slate-700 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                      title="Absent"
                    >
                      - Abs
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {students.length > 0 && (
          <div className="pt-4">
            <Button
              variant="primary"
              size="lg"
              onClick={() => setShowFinishConfirm(true)}
              className="w-full"
              rightIcon={<Check className="w-4 h-4" />}
            >
              Save & Finish Checking
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        onConfirm={() => navigate('/classes')}
        title="Leave Quick Checking?"
        message="Your changes will not be recorded in history until you finish."
        confirmText="Leave"
        danger
      />

      <ConfirmDialog
        isOpen={showFinishConfirm}
        onClose={() => setShowFinishConfirm(false)}
        onConfirm={handleFinish}
        title="Finalize Checking Session?"
        message={`Record results for ${students.length} students?`}
        confirmText="Complete"
        loading={submitting}
      />
    </div>
  );
};
