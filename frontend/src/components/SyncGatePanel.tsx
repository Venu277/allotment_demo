import React, { useMemo, useState } from 'react';
import { Activity, CheckCircle2, Circle, RefreshCw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useDineYatra } from '../context/DineYatraContext';
import { evaluateSyncGate1 } from '../lib/verify';

interface SyncGatePanelProps {
  open: boolean;
  onClose: () => void;
}

export const SyncGatePanel: React.FC<SyncGatePanelProps> = ({ open, onClose }) => {
  const { state, events, mode, wsConnected, tryConnectLive } = useDineYatra();
  const [checking, setChecking] = useState(false);

  const checks = useMemo(() => evaluateSyncGate1(state, events), [state, events]);
  const passedCount = checks.filter((c) => c.passed).length;

  const handleRetry = async () => {
    setChecking(true);
    try {
      await tryConnectLive();
    } finally {
      setChecking(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--accent)] uppercase">
                  <Activity className="h-3.5 w-3.5" /> Sync Gate #1
                </p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight">End-to-End Loop Verifier</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {passedCount}/{checks.length} checks passing · {mode === 'live' ? 'Live FastAPI' : 'Local Demo Sim'}{' '}
                  {wsConnected ? '· WS Connected' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Sync Gate panel"
                className="cursor-pointer rounded-full p-1.5 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex-1 space-y-5 overflow-y-auto pr-1">
              {/* Checks */}
              <div className="space-y-2.5">
                {checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="flex items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-3.5"
                  >
                    {chk.passed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-ok)]" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{chk.label}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{chk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Event bus stream */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold tracking-wider text-[var(--text-tertiary)] uppercase">
                    Event Envelope Stream
                  </h3>
                  <span className="text-[11px] tabular-nums text-[var(--text-tertiary)]">{events.length} captured</span>
                </div>
                {events.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-[11px] text-[var(--text-tertiary)]">
                    Seat a party, place a QR order, or advance a KDS ticket to inspect live JSON envelopes.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {events.slice(0, 12).map((ev, i) => (
                      <div
                        key={`${ev.ts}-${i}`}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-3 font-mono text-[10px]"
                      >
                        <div className="flex items-center justify-between text-[var(--text-primary)]">
                          <span className="font-semibold">{ev.event}</span>
                          <span className="text-[var(--text-tertiary)]">{ev.ts.slice(11, 19)}</span>
                        </div>
                        <pre className="mt-1 overflow-x-auto text-[var(--text-secondary)]">
                          {JSON.stringify(ev.payload)}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                disabled={checking}
                onClick={() => void handleRetry()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--text-primary)] py-2.5 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                {mode === 'live' ? 'Reconnect Live Backend' : 'Connect to Live Backend'}
              </button>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
