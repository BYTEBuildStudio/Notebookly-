import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  XCircle,
  MinusCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCcw,
  ListOrdered,
  Sparkles,
  Users,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { ProgressBar } from '../components/common/ProgressBar';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Skeleton } from '../components/common/Skeleton';
import { ErrorState } from '../components/common/ErrorState';
import { Student, CheckingStatus, ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { sessionRecovery } from '../services/sessionRecovery';
import { haptics } from '../services/haptics';
import { getCheckingPreferences } from '../utils/preferences';

export const ActiveCheckingSession: React.FC = () => {
  const { classId } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [classItem, setClassItem] = useState<ClassItem | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Status and remark state map: { studentId: { status, remarks } }
  const [records, setRecords] = useState<
    Record<string, { status: CheckingStatus; remarks: string }>
  >({});

  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const quickRemarkTags = [
    'Good handwriting',
    'Incomplete Index',
    'Needs Correction',
    'Excellent Work',
    'Late Submission',
    'Diagram Missing',
  ];

  useEffect(() => {
    async function loadSession() {
      if (!classId) return;
      setLoading(true);
      setError(false);
      try {
        const res = await firebaseSync.getClassById(classId, user?.id);
        setClassItem(res.classItem);
        setStudents(res.students);

        // Check for existing saved draft scoped to current user
        const draft = user?.id ? sessionRecovery.getDraft(user.id, classId) : null;

        const initialRecords: Record<string, { status: CheckingStatus; remarks: string }> = {};
        res.students.forEach((s) => {
          const draftMatch = draft?.records?.find((r) => r.studentId === s.id);
          initialRecords[s.id] = {
            status: draftMatch?.status || s.lastCheckingStatus || 'COMPLETE',
            remarks: draftMatch?.remarks || '',
          };
        });
        setRecords(initialRecords);

        if (draft && typeof draft.currentIndex === 'number' && draft.currentIndex < res.students.length) {
          setCurrentIndex(draft.currentIndex);
          showToast('Restored your in-progress checking session', 'info');
        }
      } catch (err) {
        console.error('Failed to load session:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }
    loadSession();
  }, [classId, user?.id]);

  // Auto-save draft on change scoped to current teacher
  useEffect(() => {
    if (!classId || !classItem || students.length === 0 || !user?.id) return;
    const draftRecords = students.map((s) => ({
      studentId: s.id,
      studentName: s.name,
      rollNumber: s.rollNumber,
      status: records[s.id]?.status || 'COMPLETE',
      remarks: records[s.id]?.remarks || '',
    }));
    sessionRecovery.saveDraft(
      user.id,
      classId,
      classItem.name,
      classItem.subject,
      currentIndex,
      draftRecords,
      'card'
    );
  }, [records, currentIndex, classId, classItem, students, user?.id]);

  const currentStudent = students[currentIndex];
  const currentRecord = currentStudent
    ? records[currentStudent.id] || { status: 'COMPLETE', remarks: '' }
    : { status: 'COMPLETE', remarks: '' };

  const setStudentStatus = (status: CheckingStatus) => {
    if (!currentStudent) return;
    haptics.light();
    setRecords((prev) => ({
      ...prev,
      [currentStudent.id]: {
        ...prev[currentStudent.id],
        status,
      },
    }));

    if (getCheckingPreferences().autoAdvance) {
      setTimeout(() => {
        setCurrentIndex((idx) => {
          if (idx < students.length - 1) return idx + 1;
          setShowFinishConfirm(true);
          return idx;
        });
      }, 220);
    }
  };

  const setStudentRemarks = (remarks: string) => {
    if (!currentStudent) return;
    setRecords((prev) => ({
      ...prev,
      [currentStudent.id]: {
        ...prev[currentStudent.id],
        remarks,
      },
    }));
  };

  const toggleRemarkTag = (tag: string) => {
    if (!currentStudent) return;
    haptics.light();
    const current = currentRecord.remarks || '';
    if (current.includes(tag)) {
      const updated = current
        .replace(tag, '')
        .replace(/,\s*,/g, ',')
        .replace(/^,\s*|,\s*$/g, '')
        .trim();
      setStudentRemarks(updated);
    } else {
      const updated = current ? `${current}, ${tag}` : tag;
      setStudentRemarks(updated);
    }
  };

  const handleNext = () => {
    if (currentIndex < students.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setShowFinishConfirm(true);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleFinishSession = async () => {
    if (!classItem) return;
    setSubmitting(true);
    try {
      const studentRecordsArray = students.map((s) => ({
        studentId: s.id,
        studentName: s.name,
        rollNumber: s.rollNumber,
        status: records[s.id]?.status || 'COMPLETE',
        remarks: records[s.id]?.remarks || '',
      }));

      const res = await firebaseSync.createCheckingSession(
        {
          classId: classItem.id,
          className: classItem.name,
          subject: classItem.subject,
          date: new Date().toISOString(),
          title: `${classItem.name} • ${classItem.subject} Checking`,
          records: studentRecordsArray,
        },
        user?.id
      );

      // Clear the saved draft since session is successfully committed
      if (user?.id) {
        sessionRecovery.clearDraft(user.id, classItem.id);
      }
      haptics.success();

      showToast('Checking session saved successfully!', 'success');
      navigate(`/check/summary/${res.session.id}`);
    } catch (err: any) {
      haptics.error();
      showToast(err.message || 'Failed to save session', 'error');
    } finally {
      setSubmitting(false);
      setShowFinishConfirm(false);
    }
  };

  const progressPercentage = students.length > 0 ? ((currentIndex + 1) / students.length) * 100 : 0;

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 pb-16">
      <TopBar
        title="Notebook Checking"
        showBack
        onBack={() => setShowExitConfirm(true)}
        rightAction={
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate(`/check/quick/${classId}`)}
              className="px-2.5 py-1 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 flex items-center gap-1.5"
              title="Switch to Quick List Mode"
            >
              <ListOrdered className="w-4 h-4" />
              <span className="hidden sm:inline">Quick Mode</span>
            </button>
            <Button
              size="sm"
              variant="success"
              disabled={students.length === 0}
              onClick={() => setShowFinishConfirm(true)}
              leftIcon={<Check className="w-4 h-4" />}
            >
              Finish
            </Button>
          </div>
        }
      />

      <div className="p-4 sm:p-6 max-w-2xl mx-auto w-full flex-1 flex flex-col justify-between">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-3 w-full rounded-full" />
            <Skeleton className="h-96 w-full rounded-2xl" />
          </div>
        ) : error ? (
          <ErrorState onRetry={() => window.location.reload()} />
        ) : students.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto my-auto">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4 shadow-2xs">
              <Users className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              No Students in {classItem?.name || 'this class'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              Add students manually or scan a student register with the AI scanner before starting a notebook checking session.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-6 w-full">
              <Button
                variant="primary"
                size="sm"
                className="flex-1"
                onClick={() => navigate(`/students/add?classId=${classId}`)}
              >
                Add Student
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => navigate(`/scanner?targetClassId=${classId}`)}
              >
                Scan Register
              </Button>
            </div>
          </div>
        ) : !currentStudent ? (
          <ErrorState onRetry={() => window.location.reload()} />
        ) : (
          <>
            {/* Header with Step Progress matching mockup */}
            <div className="space-y-2 mb-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
                <span className="text-slate-900 dark:text-slate-100 font-extrabold text-sm">
                  {classItem?.name} • {classItem?.subject}
                </span>
                <span>
                  Student {currentIndex + 1} of {students.length}
                </span>
              </div>
              <ProgressBar value={progressPercentage} height="sm" color="blue" />
            </div>

            {/* Central Student Card matching mockup */}
            <Card padding="lg" className="flex-1 flex flex-col justify-between shadow-md">
              <div className="flex flex-col items-center text-center">
                {/* Avatar with Roll Number badge */}
                <div className="relative mb-3">
                  <div className="w-20 h-20 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 text-2xl font-black flex items-center justify-center ring-4 ring-blue-500/20 shadow-xs">
                    {currentStudent.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .substring(0, 2)}
                  </div>
                  <div className="absolute -bottom-1 -right-1 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-extrabold px-2 py-0.5 rounded-full ring-2 ring-white dark:ring-slate-900">
                    #{currentStudent.rollNumber}
                  </div>
                </div>

                <h3 className="text-xl font-black text-slate-900 dark:text-slate-100">
                  {currentStudent.name}
                </h3>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                  Roll No. {currentStudent.rollNumber} • {classItem?.name}
                </p>
              </div>

              {/* 4 Large Status Action Buttons matching the design mockup */}
              <div className="my-6">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2.5 text-center">
                  Select Status
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {/* Complete Button */}
                  <button
                    type="button"
                    onClick={() => setStudentStatus('COMPLETE')}
                    className={`p-3.5 rounded-2xl border-2 flex items-center gap-3 transition-all cursor-pointer ${
                      currentRecord.status === 'COMPLETE'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 ring-2 ring-emerald-500/30 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-emerald-200'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-6 h-6 ${
                        currentRecord.status === 'COMPLETE'
                          ? 'text-emerald-600'
                          : 'text-slate-400'
                      }`}
                    />
                    <div className="text-left">
                      <p className="text-xs font-bold leading-tight">Complete</p>
                      <p className="text-[10px] text-slate-400">All work done</p>
                    </div>
                  </button>

                  {/* Incomplete Button */}
                  <button
                    type="button"
                    onClick={() => setStudentStatus('INCOMPLETE')}
                    className={`p-3.5 rounded-2xl border-2 flex items-center gap-3 transition-all cursor-pointer ${
                      currentRecord.status === 'INCOMPLETE'
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 ring-2 ring-amber-500/30 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-amber-200'
                    }`}
                  >
                    <AlertCircle
                      className={`w-6 h-6 ${
                        currentRecord.status === 'INCOMPLETE'
                          ? 'text-amber-500'
                          : 'text-slate-400'
                      }`}
                    />
                    <div className="text-left">
                      <p className="text-xs font-bold leading-tight">Incomplete</p>
                      <p className="text-[10px] text-slate-400">Pending tasks</p>
                    </div>
                  </button>

                  {/* Not Submitted Button */}
                  <button
                    type="button"
                    onClick={() => setStudentStatus('NOT_SUBMITTED')}
                    className={`p-3.5 rounded-2xl border-2 flex items-center gap-3 transition-all cursor-pointer ${
                      currentRecord.status === 'NOT_SUBMITTED'
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 ring-2 ring-rose-500/30 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-rose-200'
                    }`}
                  >
                    <XCircle
                      className={`w-6 h-6 ${
                        currentRecord.status === 'NOT_SUBMITTED'
                          ? 'text-rose-500'
                          : 'text-slate-400'
                      }`}
                    />
                    <div className="text-left">
                      <p className="text-xs font-bold leading-tight">Not Submitted</p>
                      <p className="text-[10px] text-slate-400">Notebook missing</p>
                    </div>
                  </button>

                  {/* Absent Button */}
                  <button
                    type="button"
                    onClick={() => setStudentStatus('ABSENT')}
                    className={`p-3.5 rounded-2xl border-2 flex items-center gap-3 transition-all cursor-pointer ${
                      currentRecord.status === 'ABSENT'
                        ? 'border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 ring-2 ring-slate-400/30 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    <MinusCircle
                      className={`w-6 h-6 ${
                        currentRecord.status === 'ABSENT'
                          ? 'text-slate-600 dark:text-slate-300'
                          : 'text-slate-400'
                      }`}
                    />
                    <div className="text-left">
                      <p className="text-xs font-bold leading-tight">Absent</p>
                      <p className="text-[10px] text-slate-400">Not in class</p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Quick Remark Tag Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Quick Remarks
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickRemarkTags.map((tag) => {
                    const isSelected = currentRecord.remarks?.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleRemarkTag(tag)}
                        className={`text-xs px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                            : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  placeholder="Or type custom remark..."
                  value={currentRecord.remarks || ''}
                  onChange={(e) => setStudentRemarks(e.target.value)}
                  className="w-full text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </Card>

            {/* Bottom Nav Buttons matching mockup */}
            <div className="flex items-center justify-between gap-3 mt-4">
              <Button
                variant="outline"
                size="md"
                onClick={handlePrev}
                disabled={currentIndex === 0}
                leftIcon={<ArrowLeft className="w-4 h-4" />}
              >
                Previous
              </Button>

              <Button
                variant="primary"
                size="md"
                onClick={handleNext}
                className="px-6"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                {currentIndex === students.length - 1 ? 'Review & Finish' : 'Next Student'}
              </Button>
            </div>
          </>
        )}
      </div>

      {/* Exit Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        onConfirm={() => navigate('/classes')}
        title="Leave Checking Session?"
        message="Your changes for this session will not be finalized until you tap Finish."
        confirmText="Leave Session"
        danger
      />

      {/* Finish Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showFinishConfirm}
        onClose={() => setShowFinishConfirm(false)}
        onConfirm={handleFinishSession}
        title="Complete Checking Session?"
        message={`Save and finalize records for all ${students.length} students in ${classItem?.name}?`}
        confirmText="Complete & View Summary"
        loading={submitting}
      />
    </div>
  );
};
