import React from 'react';
import { Clock } from 'lucide-react';
import { motion } from 'framer-motion';

interface EtaBadgeProps {
  etaMin: number | null;
  etaMax: number | null;
  label?: string;
}

export const EtaBadge: React.FC<EtaBadgeProps> = ({ etaMin, etaMax, label = 'Live ETA' }) => {
  const display = etaMin != null && etaMax != null ? `${etaMin}–${etaMax} min` : 'Calculating…';

  return (
    <motion.div
      key={display}
      initial={{ scale: 0.96, opacity: 0.7 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.25 }}
      className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-1.5 text-xs"
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-ok)]" />
      <Clock className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
      <span className="text-[var(--text-secondary)]">{label}</span>
      <span className="font-semibold tabular-nums text-[var(--text-primary)]">{display}</span>
    </motion.div>
  );
};
