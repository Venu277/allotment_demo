import React from 'react';
import { motion } from 'framer-motion';
import type { DiningTable } from '../types/contracts';

interface FloorMapSVGProps {
  tables: DiningTable[];
  selectedTableId?: string | null;
  onSelectTable?: (table: DiningTable) => void;
}

const TABLE_W = 82;
const TABLE_H = 56;

function statusColors(status: string): { fill: string; stroke: string; text: string } {
  switch (status) {
    case 'OCCUPIED':
      return {
        fill: 'var(--surface-subtle)',
        stroke: 'var(--text-secondary)',
        text: 'var(--text-primary)',
      };
    case 'MERGED_OCCUPIED':
    case 'MERGED_FREE':
      return {
        fill: 'var(--accent-soft)',
        stroke: 'var(--accent)',
        text: 'var(--text-primary)',
      };
    case 'RESERVED':
      return {
        fill: 'rgba(255, 159, 10, 0.14)',
        stroke: 'var(--status-warn)',
        text: 'var(--text-primary)',
      };
    case 'CLEANING':
      return {
        fill: 'rgba(134, 134, 139, 0.14)',
        stroke: 'var(--border-strong)',
        text: 'var(--text-secondary)',
      };
    default:
      return {
        fill: 'var(--surface-elevated)',
        stroke: 'var(--border-strong)',
        text: 'var(--text-primary)',
      };
  }
}

export const FloorMapSVG: React.FC<FloorMapSVGProps> = ({ tables, selectedTableId, onSelectTable }) => {
  // Compute active merge pairs to render luminous 2+2 bridge connectors
  const mergeGroups = new Map<string, DiningTable[]>();
  const adjacencyPairs = new Map<string, DiningTable[]>();

  tables.forEach((t) => {
    if (t.merge_group_id) {
      const list = mergeGroups.get(t.merge_group_id) ?? [];
      list.push(t);
      mergeGroups.set(t.merge_group_id, list);
    }
    if (t.adjacent_group) {
      const list = adjacencyPairs.get(t.adjacent_group) ?? [];
      list.push(t);
      adjacencyPairs.set(t.adjacent_group, list);
    }
  });

  return (
    <div className="apple-grid-bg relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-3 sm:p-5">
      <svg
        viewBox="0 0 560 375"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Live restaurant floor map showing tables T1 through T10 and 2+2 merge pairs"
      >
        {/* Zone frames */}
        <rect
          x="18"
          y="16"
          width="524"
          height="220"
          rx="18"
          fill="none"
          stroke="var(--border-subtle)"
          strokeDasharray="4 5"
        />
        <text x="34" y="32" fontSize="9.5" fill="var(--text-tertiary)" fontWeight="600" letterSpacing="1.1">
          MAIN FLOOR
        </text>

        <rect
          x="18"
          y="252"
          width="242"
          height="108"
          rx="18"
          fill="none"
          stroke="var(--border-subtle)"
          strokeDasharray="4 5"
        />
        <text x="34" y="269" fontSize="9.5" fill="var(--text-tertiary)" fontWeight="600" letterSpacing="1.1">
          QUIET CORNER
        </text>

        {/* Legend inside open bottom-right space */}
        <g transform="translate(285, 272)">
          {[
            { label: 'Free', fill: 'var(--surface-elevated)', stroke: 'var(--border-strong)' },
            { label: 'Occupied', fill: 'var(--surface-subtle)', stroke: 'var(--text-secondary)' },
            { label: '2+2 Merged', fill: 'var(--accent-soft)', stroke: 'var(--accent)' },
          ].map((item, idx) => (
            <g key={item.label} transform={`translate(0, ${idx * 24})`}>
              <rect
                x="0"
                y="0"
                width="16"
                height="12"
                rx="4"
                fill={item.fill}
                stroke={item.stroke}
                strokeWidth="1.2"
              />
              <text x="24" y="9.5" fontSize="10.5" fill="var(--text-secondary)">
                {item.label}
              </text>
            </g>
          ))}
          <text x="115" y="22" fontSize="9.5" fill="var(--text-tertiary)">
            Tap any occupied table
          </text>
          <text x="115" y="36" fontSize="9.5" fill="var(--text-tertiary)">
            to release / split pair
          </text>
        </g>

        {/* Subtle dashed hints between mergeable adjacent 2-seaters */}
        {Array.from(adjacencyPairs.entries()).map(([group, pair]) => {
          if (pair.length < 2) return null;
          const [a, b] = [...pair].sort((p1, p2) => p1.x - p2.x);
          const merged = Boolean(a.merge_group_id && a.merge_group_id === b.merge_group_id);
          if (merged) return null;
          return (
            <line
              key={`hint-${group}`}
              x1={a.x + TABLE_W}
              y1={a.y + TABLE_H / 2}
              x2={b.x}
              y2={b.y + TABLE_H / 2}
              stroke="var(--border-strong)"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Active glowing 2+2 merge bridge connectors */}
        {Array.from(mergeGroups.entries()).map(([mgId, pair]) => {
          if (pair.length < 2) return null;
          const [a, b] = [...pair].sort((p1, p2) => p1.x - p2.x);
          const minX = Math.min(a.x, b.x) - 6;
          const minY = Math.min(a.y, b.y) - 6;
          const maxX = Math.max(a.x, b.x) + TABLE_W + 6;
          const maxY = Math.max(a.y, b.y) + TABLE_H + 6;
          return (
            <motion.g
              key={`merge-${mgId}`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <rect
                x={minX}
                y={minY}
                width={maxX - minX}
                height={maxY - minY}
                rx="16"
                fill="var(--accent-soft)"
                stroke="var(--accent)"
                strokeWidth="1.5"
                strokeDasharray="5 3"
              />
              <rect
                x={(minX + maxX) / 2 - 22}
                y={minY - 9}
                width="44"
                height="16"
                rx="8"
                fill="var(--accent)"
              />
              <text
                x={(minX + maxX) / 2}
                y={minY + 2}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill="#ffffff"
              >
                2+2
              </text>
            </motion.g>
          );
        })}

        {/* Table nodes */}
        {tables.map((t) => {
          const width = t.seats >= 6 ? 104 : t.seats === 4 ? 92 : TABLE_W;
          const colors = statusColors(t.status);
          const selected = selectedTableId === t.id;
          return (
            <g
              key={t.id}
              transform={`translate(${t.x}, ${t.y})`}
              onClick={() => onSelectTable?.(t)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x="0"
                y="0"
                width={width}
                height={TABLE_H}
                rx="12"
                fill={colors.fill}
                stroke={selected ? 'var(--accent)' : colors.stroke}
                strokeWidth={selected ? 2.2 : 1.3}
              />
              <text x="12" y="23" fontSize="13" fontWeight="650" fill={colors.text}>
                {t.code}
              </text>
              <text x="12" y="40" fontSize="10" fill="var(--text-secondary)">
                {t.seats} seats
              </text>

              {/* Status dot */}
              <circle
                cx={width - 13}
                cy="15"
                r="3.6"
                fill={
                  t.status === 'FREE'
                    ? 'var(--status-ok)'
                    : t.status.startsWith('MERGED')
                      ? 'var(--accent)'
                      : 'var(--text-tertiary)'
                }
              />

              {/* Compact accessibility / quiet indicator */}
              <text x={width - 12} y="41" textAnchor="end" fontSize="9" fill="var(--text-tertiary)">
                {[t.wheelchair_ok ? '♿' : '', t.is_quiet ? 'Q' : ''].filter(Boolean).join(' ')}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
