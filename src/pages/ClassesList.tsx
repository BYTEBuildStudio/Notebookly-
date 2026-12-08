import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Filter, Plus, BookOpen, ChevronRight, X } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Skeleton, ClassCardSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { ClassItem } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';

export const ClassesList: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'archived'>('all');
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);

  const fetchClasses = async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await firebaseSync.getClasses(user?.id);
      setClasses(res.classes);
    } catch (err) {
      console.error('Failed to load classes:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchClasses();
  }, [user?.id]);

  const filteredClasses = classes.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.section || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = statusFilter === 'all' || (c.status || 'active') === statusFilter;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar
        title="Classes"
        rightAction={
          <Button
            size="sm"
            variant="primary"
            onClick={() => navigate('/classes/add')}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Add Class
          </Button>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-4">
        {/* Search & Filter Bar */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search classes by name, subject, or section..."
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

          <div className="relative">
            <button
              onClick={() => setShowFilterDropdown(!showFilterDropdown)}
              className={`p-2.5 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                statusFilter !== 'all'
                  ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-300 dark:border-blue-800 text-blue-600 dark:text-blue-400'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="Filter by status"
            >
              <Filter className="w-4 h-4" />
            </button>

            {showFilterDropdown && (
              <div className="absolute right-0 mt-2 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-1 z-20">
                {(['all', 'active', 'pending', 'archived'] as const).map((filter) => (
                  <button
                    key={filter}
                    onClick={() => {
                      setStatusFilter(filter);
                      setShowFilterDropdown(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      statusFilter === filter
                        ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {filter === 'all' ? 'All Classes' : filter}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Classes List */}
        {loading && classes.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <ClassCardSkeleton key={i} />
            ))}
          </div>
        ) : error && classes.length === 0 ? (
          <ErrorState onRetry={fetchClasses} />
        ) : filteredClasses.length === 0 ? (
          <EmptyState
            type={searchQuery || statusFilter !== 'all' ? 'search' : 'classes'}
            onAction={
              searchQuery || statusFilter !== 'all'
                ? () => {
                    setSearchQuery('');
                    setStatusFilter('all');
                  }
                : () => navigate('/classes/add')
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredClasses.map((item) => (
              <Card
                key={item.id}
                hoverable
                onClick={() => navigate(`/classes/${item.id}`)}
                padding="md"
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 font-bold text-sm">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </h3>
                      <Badge status={item.status || 'active'} size="sm" />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.subject} • {item.studentCount ?? 0} Students
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right hidden xs:block">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {item.checkedPercentage ?? item.completionRate ?? 0}%
                    </span>
                    <p className="text-[10px] text-slate-400">checked</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400" />
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Floating Add Class button on mobile */}
        <div className="sm:hidden fixed bottom-20 right-4 z-30">
          <Button
            variant="primary"
            size="lg"
            onClick={() => navigate('/classes/add')}
            className="shadow-lg shadow-blue-500/30 rounded-full px-5 gap-2"
            leftIcon={<Plus className="w-5 h-5" />}
          >
            Add Class
          </Button>
        </div>
      </div>
    </div>
  );
};
