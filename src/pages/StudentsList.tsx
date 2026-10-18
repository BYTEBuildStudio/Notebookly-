import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Plus, User, ChevronRight, X } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { StudentRowSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { Student, ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';

export const StudentsList: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClassId = searchParams.get('classId') || '';

  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState(initialClassId);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError(false);
    try {
      const [studentsRes, classesRes] = await Promise.all([
        firebaseSync.getStudents(selectedClassId || undefined, user?.id),
        firebaseSync.getClasses(user?.id),
      ]);
      setStudents(studentsRes.students);
      setClasses(classesRes.classes);
    } catch (err) {
      console.error('Failed to load students:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchData();
  }, [selectedClassId, user?.id]);

  const handleClassFilterChange = (classId: string) => {
    setSelectedClassId(classId);
    if (classId) {
      setSearchParams({ classId });
    } else {
      setSearchParams({});
    }
  };

  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.rollNumber.includes(searchQuery);
    return matchesSearch;
  });

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar
        title="Students"
        rightAction={
          <Button
            size="sm"
            variant="primary"
            onClick={() =>
              navigate(selectedClassId ? `/students/add?classId=${selectedClassId}` : '/students/add')
            }
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Add Student
          </Button>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-4">
        {/* Class Filter & Search */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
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
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div>
            <select
              value={selectedClassId}
              onChange={(e) => handleClassFilterChange(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-semibold"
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

        {/* Student List */}
        {loading && students.length === 0 ? (
          <div className="space-y-2.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <StudentRowSkeleton key={i} />
            ))}
          </div>
        ) : error && students.length === 0 ? (
          <ErrorState onRetry={fetchData} />
        ) : filteredStudents.length === 0 ? (
          <EmptyState
            type={searchQuery ? 'search' : 'students'}
            onAction={
              searchQuery
                ? () => setSearchQuery('')
                : () =>
                    navigate(
                      selectedClassId
                        ? `/students/add?classId=${selectedClassId}`
                        : '/students/add'
                    )
            }
          />
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {filteredStudents.length} Students found
              </span>
            </div>

            {filteredStudents.map((student, idx) => {
              const studentClass = classes.find((c) => c.id === student.classId);
              return (
                <Card
                  key={student.id}
                  hoverable
                  onClick={() => navigate(`/students/${student.id}`)}
                  padding="sm"
                  className="flex items-center justify-between"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs shrink-0">
                      {student.rollNumber || `${idx + 1}`}
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                        {student.name}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Roll No. {student.rollNumber} {studentClass ? `• ${studentClass.name}` : ''}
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
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
