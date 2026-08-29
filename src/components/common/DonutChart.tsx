import React from 'react';

interface Segment {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  total: number;
  centerLabel?: string;
  centerSublabel?: string;
  segments: Segment[];
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  total,
  centerLabel,
  centerSublabel = 'Total',
  segments,
  size = 180,
  strokeWidth = 24,
  className = '',
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Safe fallback if total is 0
  const effectiveTotal = total > 0 ? total : segments.reduce((sum, s) => sum + s.value, 0) || 1;

  let currentOffset = 0;

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rotate-[-90deg] transform">
        {/* Background track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100 dark:text-slate-800"
        />

        {/* Segments */}
        {segments.map((seg, idx) => {
          if (seg.value <= 0) return null;
          const strokeDasharray = `${(seg.value / effectiveTotal) * circumference} ${circumference}`;
          const strokeDashoffset = -currentOffset;
          currentOffset += (seg.value / effectiveTotal) * circumference;

          return (
            <circle
              key={idx}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeDasharray={strokeDasharray}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-700 ease-out"
            />
          );
        })}
      </svg>

      {/* Center Text */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          {centerLabel || total}
        </span>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {centerSublabel}
        </span>
      </div>
    </div>
  );
};
