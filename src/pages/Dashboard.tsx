import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Users,
  AlertCircle,
  TrendingUp,
  ArrowRight,
  Plus,
  UserPlus,
  Camera,
  CheckSquare,
  ChevronRight,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Skeleton } from '../components/common/Skeleton';
import { ErrorState } from '../components/common/ErrorState';
import { DashboardStats } from '../types';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { formatRelativeDate } from '../utils/dateFormat';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await firebaseSync.getDashboard(user?.id);
      setStats(data);
    } catch (err) {
      console.error('Failed to fetch dashboard stats:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchDashboardData();
  }, [user?.id]);

  return (
    <div className="flex-1 flex flex-col pb-10">
      <TopBar />

      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6">
        {/* Loading Skeleton */}
        {loading && !stats ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-24 w-full rounded-2xl" />
              ))}
            </div>
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        ) : error && !stats ? (
          <ErrorState onRetry={fetchDashboardData} />
        ) : (
          <>
            {/* Top 4 Summary Stat Cards matching the design mockup */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {/* Classes */}
              <Card
                padding="md"
                hoverable
                onClick={() => navigate('/classes')}
                className="flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Classes
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
                    {stats?.totalClasses ?? stats?.classesCount ?? 0}
                  </p>
                </div>
              </Card>

              {/* Students */}
              <Card
                padding="md"
                hoverable
                onClick={() => navigate('/students')}
                className="flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Students
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
                    {stats?.totalStudents ?? stats?.studentsCount ?? 0}
                  </p>
                </div>
              </Card>

              {/* Pending Checks */}
              <Card
                padding="md"
                hoverable
                onClick={() => navigate('/check/select')}
                className="flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Pending Checks
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
                    {stats?.pendingChecks ?? stats?.pendingChecksCount ?? 0}
                  </p>
                </div>
              </Card>

              {/* Checked Recently */}
              <Card
                padding="md"
                hoverable
                onClick={() => navigate('/reports')}
                className="flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Checked Recently
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
                    {stats?.checkingPercentage ?? stats?.recentCheckingPercentage ?? 0}%
                  </p>
                </div>
              </Card>
            </div>

            {/* Primary CTA - Start Checking */}
            <div
              onClick={() => navigate('/check/select')}
              className="group cursor-pointer p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white shadow-md shadow-blue-500/20 flex items-center justify-between transition-all duration-200"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center text-white shrink-0 group-hover:scale-110 transition-transform">
                  <CheckSquare className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold">Start Checking</h3>
                  <p className="text-xs text-blue-100 font-medium">
                    Review notebooks, record submissions, and generate summaries.
                  </p>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center group-hover:translate-x-1 transition-transform">
                <ArrowRight className="w-5 h-5" />
              </div>
            </div>

            {/* Quick Actions (4 circular buttons) matching the design */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3 px-1">
                Quick Actions
              </h3>
              <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
                <button
                  onClick={() => navigate('/classes/add')}
                  className="flex flex-col items-center justify-center p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 hover:shadow-xs transition-all text-center group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                    <Plus className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Add Class
                  </span>
                </button>

                <button
                  onClick={() => navigate('/students/add')}
                  className="flex flex-col items-center justify-center p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 hover:shadow-xs transition-all text-center group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Add Student
                  </span>
                </button>

                <button
                  onClick={() => navigate('/scanner')}
                  className="flex flex-col items-center justify-center p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-xs transition-all text-center group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                    <Camera className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Scan Register
                  </span>
                </button>

                <button
                  onClick={() => navigate('/check/select')}
                  className="flex flex-col items-center justify-center p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 hover:shadow-xs transition-all text-center group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                    <CheckSquare className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Quick Check
                  </span>
                </button>
              </div>
            </div>

            {/* Recent Activity List matching the design mockup */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Recent Activity
                </h3>
                <button
                  onClick={() => navigate('/history')}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  View all
                </button>
              </div>

              <div className="space-y-2.5">
                {stats?.recentActivity && stats.recentActivity.length > 0 ? (
                  stats.recentActivity.map((activity, idx) => (
                    <Card
                      key={activity.id}
                      hoverable
                      onClick={() => navigate(`/history?session=${activity.id}`)}
                      padding="sm"
                      className="flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 font-bold text-xs">
                          {activity.percentage}%
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                            {activity.className} • {activity.subject}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <span>
                              Checked: {activity.completeCount} / {activity.totalStudents} students
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                          {formatRelativeDate(activity.createdAt || activity.date)}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </Card>
                  ))
                ) : (
                  <div className="p-6 text-center text-xs text-slate-400 border border-dashed rounded-xl">
                    No recent checking activity yet.
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
