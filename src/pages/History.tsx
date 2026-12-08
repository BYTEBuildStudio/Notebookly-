import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  History as HistoryIcon,
  Search,
  Filter,
  Calendar,
  ChevronRight,
  Download,
  BookOpen,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Skeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { Badge } from '../components/common/Badge';
import { CheckingSession, ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { downloadCsv } from '../utils/csvExport';
import { formatDisplayDate } from '../utils/dateFormat';

export const History: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightSessionId = searchParams.get('session');
  const { user } = useAuth();
  const { showToast } = useToast();

  const [sessions, setSessions] = useState<CheckingSession[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [selectedSession, setSelectedSession] = useState<CheckingSession | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(false);
    try {
      const [sessionsRes, classesRes] = await Promise.all([
        firebaseSync.getCheckingSessions(selectedClassId || undefined, user?.id),
        firebaseSync.getClasses(user?.id),
      ]);
      setSessions(sessionsRes.sessions);
      setClasses(classesRes.classes);

      if (highlightSessionId) {
        const found = sessionsRes.sessions.find((s) => s.id === highlightSessionId);
        if (found) {
          setSelectedSession(found);
        }
      }
    } catch (err) {
      console.error('Failed to load history:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchData();
  }, [selectedClassId, user?.id, highlightSessionId]);

  const filteredSessions = sessions.filter((s) => {
    const queryLower = searchQuery.toLowerCase();
    const displayDate = formatDisplayDate(s.date).toLowerCase();
    const matchesSearch =
      s.className.toLowerCase().includes(queryLower) ||
      s.subject.toLowerCase().includes(queryLower) ||
      s.date.toLowerCase().includes(queryLower) ||
      displayDate.includes(queryLower);
    return matchesSearch;
  });

  const handleExportAll = () => {
    if (sessions.length === 0) {
      showToast('No checking history available to export yet.', 'info');
      return;
    }
    downloadCsv(
      ['Session ID', 'Class Name', 'Subject', 'Date', 'Total Students', 'Complete', 'Incomplete', 'Not Submitted', 'Absent', 'Percentage'],
      sessions.map((s) => [
        s.id,
        s.className,
        s.subject,
        formatDisplayDate(s.date),
        s.totalStudents,
        s.completeCount,
        s.incompleteCount,
        s.notSubmittedCount,
        s.absentCount,
        `${s.percentage}%`,
      ]),
      'Notebookly_Checking_History.csv'
    );
    showToast('Checking history exported!', 'success');
  };

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar
        title="Checking History"
        rightAction={
          <Button
            size="sm"
            variant="outline"
            onClick={handleExportAll}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export All
          </Button>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-4">
        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search history by class, subject, or date..."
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

          <div>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none font-semibold"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.subject})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sessions List */}
        {loading && sessions.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : error && sessions.length === 0 ? (
          <ErrorState onRetry={fetchData} />
        ) : filteredSessions.length === 0 ? (
          <EmptyState
            type={searchQuery || selectedClassId ? 'search' : 'history'}
            onAction={
              searchQuery || selectedClassId
                ? () => {
                    setSearchQuery('');
                    setSelectedClassId('');
                  }
                : () => navigate('/check/select')
            }
          />
        ) : (
          <div className="space-y-2.5">
            {filteredSessions.map((session) => (
              <Card
                key={session.id}
                hoverable
                onClick={() => setSelectedSession(session)}
                padding="md"
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 font-black text-sm flex items-center justify-center shrink-0">
                    {session.percentage}%
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                      {session.className} • {session.subject}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatDisplayDate(session.date)}</span>
                      <span>•</span>
                      <span>
                        {session.completeCount} / {session.totalStudents} checked
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right hidden sm:block">
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {session.completeCount} Done
                    </span>
                    <p className="text-[10px] text-slate-400">
                      {session.incompleteCount} incomp, {session.notSubmittedCount} missing
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Session Details Modal */}
      {selectedSession && (
        <Modal
          isOpen={Boolean(selectedSession)}
          onClose={() => setSelectedSession(null)}
          title={`${selectedSession.className} • ${selectedSession.subject}`}
          description={`Checked on ${formatDisplayDate(selectedSession.date)} • ${selectedSession.percentage}% Completion`}
          maxWidth="lg"
        >
          <div className="space-y-4 pt-1">
            {/* Quick stats in modal */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                <p className="text-[10px] font-bold">Complete</p>
                <p className="text-base font-black">{selectedSession.completeCount}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                <p className="text-[10px] font-bold">Incomplete</p>
                <p className="text-base font-black">{selectedSession.incompleteCount}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">
                <p className="text-[10px] font-bold">Missing</p>
                <p className="text-base font-black">{selectedSession.notSubmittedCount}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <p className="text-[10px] font-bold">Absent</p>
                <p className="text-base font-black">{selectedSession.absentCount}</p>
              </div>
            </div>

            {/* Records List */}
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Student Records
              </p>
              {selectedSession.records.map((r, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {r.rollNumber ? `#${r.rollNumber} ` : ''}
                      {r.studentName}
                    </span>
                    {r.remarks && (
                      <p className="text-[11px] text-slate-500 italic mt-0.5">"{r.remarks}"</p>
                    )}
                  </div>
                  <Badge status={r.status} size="sm" />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/check/summary/${selectedSession.id}`)}
              >
                Full Summary View
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setSelectedSession(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
