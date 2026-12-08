/**
 * Date parsing, sorting, and formatting helpers for checking sessions.
 */

export function parseDateToTimestamp(dateValue?: string | null): number {
  if (!dateValue) return 0;
  const parsed = Date.parse(dateValue);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function getSessionTimestamp(session: { createdAt?: string; date?: string }): number {
  return parseDateToTimestamp(session.createdAt) || parseDateToTimestamp(session.date) || 0;
}

export function formatDisplayDate(dateValue?: string | null): string {
  if (!dateValue) return '';
  const ts = parseDateToTimestamp(dateValue);
  if (!ts) return dateValue;
  return new Date(ts).toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeDate(dateValue?: string | null): string {
  if (!dateValue) return '';
  const ts = parseDateToTimestamp(dateValue);
  if (!ts) return dateValue;

  const target = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (24 * 60 * 60 * 1000));

  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return formatDisplayDate(dateValue);
}
