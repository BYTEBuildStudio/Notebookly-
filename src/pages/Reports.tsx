import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  Download,
  Calendar,
  AlertTriangle,
  Award,
  BookOpen,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { DonutChart } from '../components/common/DonutChart';
import { Skeleton } from '../components/common/Skeleton';
import { ErrorState } from '../components/common/ErrorState';
import { Badge } from '../components/common/Badge';
import { firebaseSync } from '../services/firebaseSync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { downloadCsv } from '../utils/csvExport';

export const Reports: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedRange, setSelectedRange] = useState<'week' | 'month' | 'term'>('month');

  const fetchReports = async (range: 'week' | 'month' | 'term' = selectedRange) => {
    setLoading(true);
    setError(false);
    try {
      const res = await firebaseSync.getReports(user?.id, range);
      setData(res);
    } catch (err) {
      console.error('Failed to load reports', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchReports(selectedRange);
  }, [user?.id, selectedRange]);

  const handleExport = () => {
    if (!data || !data.classPerformance?.length) {
      showToast('No report data available to export yet.', 'info');
      return;
    }
    downloadCsv(
      ['Class', 'Complete Percentage', 'Total Checks'],
      data.classPerformance.map((c: any) => [c.className, `${c.percentage}%`, c.totalChecks]),
      `Notebookly_Performance_Report_${selectedRange}.csv`
    );
    showToast('Analytics report exported!', 'success');
  };

  return (
    <div className="flex-1 flex flex-col pb-16">
      <TopBar
        title="Reports & Analytics"
        rightAction={
          <Button
            size="sm"
            variant="outline"
            onClick={handleExport}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export CSV
          </Button>
        }
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6">
        {loading && !data ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-24 w-full rounded-2xl" />
              ))}
            </div>
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        ) : error || !data ? (
          <ErrorState onRetry={fetchReports} />
        ) : (
          <>
            {/* Top 4 Key Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card padding="sm" className="flex flex-col justify-between">
                <p className="text-[11px] font-semibold text-slate-500">Overall Rate</p>
                <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
                  {data.overallRate ?? 0}%
                </p>
                <span className="text-[10px] text-slate-500 font-semibold mt-1">
                  Across all sessions
                </span>
              </Card>

              <Card padding="sm" className="flex flex-col justify-between">
                <p className="text-[11px] font-semibold text-slate-500">Total Checks</p>
                <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">
                  {data.totalChecksCount ?? 0}
                </p>
                <span className="text-[10px] text-slate-400 mt-1">Completed sessions</span>
              </Card>

              <Card padding="sm" className="flex flex-col justify-between">
                <p className="text-[11px] font-semibold text-emerald-600">Top Class</p>
                <p className="text-sm font-black text-slate-900 dark:text-slate-100 truncate mt-1">
                  {data.topClass || 'N/A'}
                </p>
                <span className="text-[10px] text-emerald-600 font-semibold mt-1">Highest completion</span>
              </Card>

              <Card padding="sm" className="flex flex-col justify-between">
                <p className="text-[11px] font-semibold text-amber-600">Needs Followup</p>
                <p className="text-sm font-black text-slate-900 dark:text-slate-100 truncate mt-1">
                  {data.needsFollowup || 'None'}
                </p>
                <span className="text-[10px] text-amber-600 font-semibold mt-1">Lowest completion</span>
              </Card>
            </div>

            {/* Performance Comparison Bar Chart */}
            <Card padding="lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Class Performance Comparison
                  </h3>
                  <p className="text-xs text-slate-500">
                    Percentage of complete vs incomplete notebook submissions
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  {(['week', 'month', 'term'] as const).map((range) => (
                    <button
                      key={range}
                      onClick={() => setSelectedRange(range)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        selectedRange === range
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {range}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-64 sm:h-72 w-full">
                {data.classPerformance && data.classPerformance.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.classPerformance}
                      margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                      <XAxis
                        dataKey="className"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        domain={[0, 100]}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: 'none',
                          borderRadius: '12px',
                          color: '#f8fafc',
                          fontSize: '12px',
                        }}
                        formatter={(val: any) => [`${val}%`, 'Completion']}
                      />
                      <Bar
                        dataKey="percentage"
                        fill="#2563eb"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={48}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                    No class checking data found for this {selectedRange}.
                  </div>
                )}
              </div>
            </Card>

            {/* Donut and At-Risk breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Overall Donut */}
              <Card padding="lg" className="flex flex-col items-center justify-center text-center">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-6">
                  Aggregate Submission Status
                </h3>
                {(() => {
                  const sb = data.statusBreakdown || { complete: 0, incomplete: 0, notSubmitted: 0, absent: 0 };
                  const total = (sb.complete || 0) + (sb.incomplete || 0) + (sb.notSubmitted || 0) + (sb.absent || 0);
                  const segments = [
                    { label: 'Complete', value: sb.complete || 0, color: '#16a34a' },
                    { label: 'Incomplete', value: sb.incomplete || 0, color: '#f97316' },
                    { label: 'Not Submitted', value: sb.notSubmitted || 0, color: '#ef4444' },
                    { label: 'Absent', value: sb.absent || 0, color: '#64748b' },
                  ];

                  return (
                    <DonutChart
                      total={total || 1}
                      centerLabel={`${data.overallRate || 0}%`}
                      centerSublabel="Complete Rate"
                      size={190}
                      strokeWidth={24}
                      segments={segments}
                    />
                  );
                })()}
              </Card>

              {/* Attention List */}
              <Card padding="lg" className="flex flex-col justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                    Students Requiring Attention
                  </h3>
                  {data.attentionStudents && data.attentionStudents.length > 0 ? (
                    <div className="space-y-2">
                      {data.attentionStudents.map((st) => (
                        <div
                          key={st.id}
                          className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900 dark:text-slate-100">{st.name}</p>
                            <p className="text-[11px] text-slate-400">
                              #{st.rollNumber} • {st.className} ({st.reason})
                            </p>
                          </div>
                          <Badge status={st.status as any} size="sm" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-slate-400">
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400">All caught up!</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">No students currently flagged as incomplete.</p>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 mt-4 text-center">
                  Tip: Use the Export button above to generate a comprehensive CSV report for your school records.
                </p>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
