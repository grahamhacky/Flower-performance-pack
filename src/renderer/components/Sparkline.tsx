import { useId } from 'react';

export function Sparkline({
  values,
  color = '#8ff0c4',
  height = 72,
  className = '',
  maxValue
}: {
  values: number[];
  color?: string;
  height?: number;
  className?: string;
  maxValue?: number;
}) {
  const gradientId = `spark-${useId().replace(/[:]/g, '')}`;
  const series = values.length === 1 ? [values[0], values[0]] : values;
  const safe = series.length ? series : [0, 0];
  const max = maxValue ?? Math.max(1, ...safe) * 1.08;
  const step = 300 / Math.max(1, safe.length - 1);

  const points = safe.map((value, index) => {
    const x = index * step;
    const ratio = Math.min(1, Math.max(0, value / max));
    const y = 76 - ratio * 66;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const line = `M${points.join(' L')}`;
  const area = `${line} L300,80 L0,80 Z`;
  const last = points[points.length - 1]?.split(',') ?? ['300', '76'];

  return (
    <svg
      className={`sparkline ${className}`}
      viewBox="0 0 300 80"
      preserveAspectRatio="none"
      style={{ height }}
      role="img"
      aria-label="Recent telemetry trend"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={Number(last[0])} cy={Number(last[1])} r="2.6" fill={color} />
    </svg>
  );
}
