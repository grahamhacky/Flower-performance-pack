import { useId } from 'react';
import { clamp } from '../lib/format';

export function Gauge({ value, label = 'CPU LOAD' }: { value: number; label?: string }) {
  const gradientId = `gauge-${useId().replace(/[:]/g, '')}`;
  const safe = clamp(Number.isFinite(value) ? value : 0, 0, 100);
  const radius = 96;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - safe / 100);

  return (
    <div className="gauge" role="progressbar" aria-valuenow={Math.round(safe)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <svg viewBox="0 0 240 240" className="gauge-svg">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8fd0ff" />
            <stop offset="52%" stopColor="#8ff0c4" />
            <stop offset="100%" stopColor="#ff9ec4" />
          </linearGradient>
        </defs>
        <circle className="gauge-ticks" cx="120" cy="120" r="110" />
        <circle className="gauge-track" cx="120" cy="120" r={radius} />
        <circle
          className="gauge-value"
          cx="120"
          cy="120"
          r={radius}
          stroke={`url(#${gradientId})`}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 120 120)"
        />
      </svg>
      <div className="gauge-center">
        <span className="gauge-glyph" aria-hidden="true">
          ✿
        </span>
        <div className="gauge-number">
          {Math.round(safe)}
          <span>%</span>
        </div>
        <div className="gauge-label">{label}</div>
      </div>
    </div>
  );
}
