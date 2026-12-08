import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Users,
  CheckSquare,
  History as HistoryIcon,
  BarChart2,
  Plus,
  Search,
  Filter,
  Trash2,
  Edit2,
  ChevronRight,
  ArrowRight,
  MoreVertical,
  X,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Skeleton, StudentRowSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { DonutChart } from '../components/common/DonutChart';
import { ClassItem, Student, CheckingSession } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { formatDisplayDate } from '../utils/dateFormat';

export const ClassDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'students' | 'checking' | 'history' | 'reports'>('students');
  const [classItem, setClassItem] = useState<ClassItem | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [sessions, setSessions] = useState<CheckingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'COMPLETE' | 'INCOMPLETE' | 'NOT_SUBMITTED' | 'ABSENT'>('all');

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const fetchDetails = async () => {
    if (!id) return;
    setLoading(true);
    setError(false);
    try {
      const res = await firebaseSync.getClassById(id, user?.id);
      setClassItem(res.classItem);
      setStudents(res.students);
      setSessions(res.sessions);
    } catch (err) {
      console.error('Failed to load class details:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchDetails();
  }, [id, user?.id]);

  const handleDeleteClass = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      await firebaseSync.deleteClass(id, user?.id);
      showToast('Class deleted successfully', 'success');
      navigate('/classes');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete class', 'error');
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.rollNumber.includes(searchQuery);
    const matchesStatus =
      statusFilter === 'all' || s.lastCheckingStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="flex-1 flex flex-col pb-20">
      <TopBar
        title={classItem?.name || 'Class Details'}
        showBack
        rightAction={
          <div className="relative">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {showMenu && (
              <div className="absolute right-0 mt-1 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-1 z-30">
                <button
                  onClick={() => {
                    setShowMenu(false);
                    navigate(`/students/add?classId=${id}`);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                >
                  <Plus className="w-4 h-4 text-emerald-500" />
                  Add Student
                </button>
                <button
                  onClick={() => {
                    setShowMenu(false);
                    setShowDeleteConfirm(true);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Class
                </button>
              </div>
            )}
          </div>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-5">
        {loading && !classItem ? (
          <div className="space-y-4">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        ) : error || !classItem ? (
          <ErrorState onRetry={fetchDetails} />
        ) : (
          <>
            {/* Class Header Card matching mockup */}
            <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-13 h-13 rounded-2xl bg-blue-600 flex items-center justify-center text-white font-black text-lg shadow-sm shadow-blue-500/20">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100">
                      {classItem.name}
                    </h2>
                    <Badge status={classItem.status || 'active'} size="sm" />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {classItem.subject} • {students.length} Students • {classItem.academicYear}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => navigate(`/check/session/${classItem.id}`)}
                  leftIcon={<CheckSquare className="w-4 h-4" />}
                >
                  Start Checking
                </Button>
              </div>
            </Card>

            {/* 4 Tabs Bar matching mockup */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2 sm:gap-4 overflow-x-auto no-scrollbar">
              {[
                { id: 'students', label: 'Students', count: students.length, icon: Users },
                { id: 'checking', label: 'Checking', icon: CheckSquare },
                { id: 'history', label: 'History', count: sessions.length, icon: HistoryIcon },
                { id: 'reports', label: 'Reports', icon: BarChart2 },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex items-center gap-2 py-3 px-3.5 border-b-2 text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                          isActive
                            ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: STUDENTS */}
            {activeTab === 'students' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search students by name or roll number..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-9 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as any)}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none"
                    >
                      <option value="all">All Statuses</option>
                      <option value="COMPLETE">Complete</option>
                      <option value="INCOMPLETE">Incomplete</option>
                      <option value="NOT_SUBMITTED">Not Submitted</option>
                      <option value="ABSENT">Absent</option>
                    </select>

                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => navigate(`/students/add?classId=${classItem.id}`)}
                      leftIcon={<Plus className="w-4 h-4" />}
                    >
                      Add Student
                    </Button>
                  </div>
                </div>

                {filteredStudents.length === 0 ? (
                  <EmptyState
                    type={searchQuery || statusFilter !== 'all' ? 'search' : 'students'}
                    onAction={
                      searchQuery || statusFilter !== 'all'
                        ? () => {
                            setSearchQuery('');
                            setStatusFilter('all');
                          }
                        : () => navigate(`/students/add?classId=${classItem.id}`)
                    }
                  />
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
                      {filteredStudents.length} Students
                    </p>
                    {filteredStudents.map((student, idx) => (
                      <Card
                        key={student.id}
                        hoverable
                        onClick={() => navigate(`/students/${student.id}`)}
                        padding="sm"
                        className="flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3.5">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center text-xs font-bold shrink-0">
                            {student.rollNumber || `${idx + 1}`}
                          </div>
                          <div>
                            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                              {student.name}
                            </h4>
                            <p className="text-[11px] text-slate-400">
                              Roll No. {student.rollNumber}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {student.lastCheckingStatus && (
                            <Badge status={student.lastCheckingStatus} size="sm" />
                          )}
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: CHECKING MODES */}
            {activeTab === 'checking' && (
              <div className="space-y-4 max-w-2xl mx-auto py-4">
                <div className="text-center mb-6">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Select Checking Mode for {classItem.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Choose between focused card-by-card mode or high-speed list tapping.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Card
                    hoverable
                    onClick={() => navigate(`/check/session/${classItem.id}`)}
                    className="p-5 flex flex-col justify-between border-2 hover:border-blue-600 dark:hover:border-blue-500"
                  >
                    <div>
                      <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
                        <CheckSquare className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Card-by-Card Mode
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        Examine each student one at a time with large tap buttons, remarks notes, and step progress.
                      </p>
                    </div>
                    <Button variant="primary" size="sm" className="mt-4 w-full">
                      Launch Card Mode
                    </Button>
                  </Card>

                  <Card
                    hoverable
                    onClick={() => navigate(`/check/quick/${classItem.id}`)}
                    className="p-5 flex flex-col justify-between border-2 hover:border-emerald-600 dark:hover:border-emerald-500"
                  >
                    <div>
                      <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                        <Users className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Quick List Checking
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        Rapidly mark notebook submissions on a single scrollable student list.
                      </p>
                    </div>
                    <Button variant="success" size="sm" className="mt-4 w-full">
                      Launch Quick Mode
                    </Button>
                  </Card>
                </div>
              </div>
            )}

            {/* TAB 3: HISTORY */}
            {activeTab === 'history' && (
              <div className="space-y-3">
                {sessions.length === 0 ? (
                  <EmptyState
                    type="history"
                    onAction={() => navigate(`/check/session/${classItem.id}`)}
                  />
                ) : (
                  sessions.map((sess) => (
                    <Card
                      key={sess.id}
                      hoverable
                      onClick={() => navigate(`/history?session=${sess.id}`)}
                      padding="md"
                      className="flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center shrink-0">
                          {sess.percentage}%
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                            {sess.title || `${sess.className} Checking`}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {formatDisplayDate(sess.date)} • {sess.completeCount} / {sess.totalStudents} checked
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </Card>
                  ))
                )}
              </div>
            )}

            {/* TAB 4: REPORTS */}
            {activeTab === 'reports' && (() => {
              const completeCount = students.filter((s) => s.lastCheckingStatus === 'COMPLETE').length;
              const incompleteCount = students.filter((s) => s.lastCheckingStatus === 'INCOMPLETE').length;
              const notSubmittedCount = students.filter((s) => s.lastCheckingStatus === 'NOT_SUBMITTED').length;
              const absentCount = students.filter((s) => s.lastCheckingStatus === 'ABSENT').length;
              const evaluatedCount = completeCount + incompleteCount + notSubmittedCount + absentCount;
              const realPercentage = evaluatedCount > 0 ? Math.round((completeCount / evaluatedCount) * 100) : 0;

              return (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Card padding="lg" className="flex flex-col items-center justify-center text-center">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                        Completion Breakdown
                      </h4>
                      <DonutChart
                        total={students.length || 1}
                        centerLabel={`${realPercentage}%`}
                        centerSublabel="Complete"
                        segments={[
                          { label: 'Complete', value: completeCount, color: '#16a34a' },
                          { label: 'Incomplete', value: incompleteCount, color: '#f97316' },
                          { label: 'Not Submitted', value: notSubmittedCount, color: '#ef4444' },
                          { label: 'Absent', value: absentCount, color: '#64748b' },
                        ]}
                      />
                    </Card>

                    <Card padding="lg" className="flex flex-col justify-center space-y-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Checking Stats
                      </h4>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-600 dark:text-slate-400">Total Enrolled:</span>
                          <span className="font-bold text-slate-900 dark:text-slate-100">{students.length}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-emerald-600">Complete:</span>
                          <span className="font-bold text-emerald-600">
                            {completeCount} ({evaluatedCount > 0 ? Math.round((completeCount / evaluatedCount) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-amber-600">Incomplete:</span>
                          <span className="font-bold text-amber-600">
                            {incompleteCount} ({evaluatedCount > 0 ? Math.round((incompleteCount / evaluatedCount) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-rose-600">Not Submitted:</span>
                          <span className="font-bold text-rose-600">
                            {notSubmittedCount} ({evaluatedCount > 0 ? Math.round((notSubmittedCount / evaluatedCount) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-500">Absent:</span>
                          <span className="font-bold text-slate-500">
                            {absentCount} ({evaluatedCount > 0 ? Math.round((absentCount / evaluatedCount) * 100) : 0}%)
                          </span>
                        </div>
                      </div>
                    </Card>
                  </div>
                </div>
              );
            })()}
          </>
        )}
      </div>

      {/* Confirmation Dialog for Deleting Class */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteClass}
        title="Delete Class?"
        message={`Are you sure you want to delete "${classItem?.name}"? All associated student records and checking history will be removed.`}
        confirmText="Delete Class"
        danger
        loading={deleting}
      />
    </div>
  );
};
