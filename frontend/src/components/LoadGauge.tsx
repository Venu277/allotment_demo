import React from 'react';
import { motion } from 'framer-motion';
import type { KitchenLoad } from '../types/contracts';

interface LoadGaugeProps {
  load: KitchenLoad;
  compact?: boolean;
}

function levelColor(level: KitchenLoad['level']): string {
  switch (level) {
    case 'OVERLOAD':
      return 'var(--status-danger)';
    case 'HIGH':
      return 'var(--status-warn)';
    case 'MODERATE':
      return 'var(--accent)';
    default:
      return 'var(--status-ok)';
  }
}

export const LoadGauge: React.FC<LoadGaugeProps> = ({ load, compact = false }) => {
  const radius = compact ? 38 : 54;
  const stroke = compact ? 6 : 8;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(100, Math.max(0, load.overall_score));
  const dashOffset = circumference * (1 - pct / 100);
  const color = levelColor(load.level);

  return (
    <div className={`surface-card rounded-3xl ${compact ? 'p-4' : 'p-6'}`}>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--text-tertiary)] uppercase">
            Kitchen Load
          </p>
          <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">{load.level}</p>
          {load.bottleneck_station && (
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Bottleneck: <span className="font-medium text-[var(--text-primary)]">{load.bottleneck_station}</span>
            </p>
          )}
        </div>

        <div className="relative flex shrink-0 items-center justify-center">
          <svg
            width={(radius + stroke) * 2}
            height={(radius + stroke) * 2}
            className="-rotate-90"
            aria-label={`Kitchen load ${pct} percent`}
          >
            <circle
              cx={radius + stroke}
              cy={radius + stroke}
              r={radius}
              fill="none"
              stroke="var(--surface-subtle)"
              strokeWidth={stroke}
            />
            <motion.circle
              cx={radius + stroke}
              cy={radius + stroke}
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{ strokeDashoffset: dashOffset }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`${compact ? 'text-lg' : 'text-2xl'} font-semibold tracking-tight tabular-nums`}>
              {pct}%
            </span>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="mt-5 space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          {load.stations.map((st) => {
            const utilPct = Math.min(100, Math.round(st.utilization * 100));
            return (
              <div key={st.station_id}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{st.station_name}</span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {st.open_tickets}/{st.max_concurrent} · {utilPct}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${utilPct}%` }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full"
                    style={{
                      backgroundColor:
                        utilPct >= 90
                          ? 'var(--status-danger)'
                          : utilPct >= 66
                            ? 'var(--status-warn)'
                            : 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
