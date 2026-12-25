import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useDineYatra } from '../context/DineYatraContext';

export const ToastHost: React.FC = () => {
  const { toasts, dismissToast } = useDineYatra();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-16 right-4 z-50 flex w-[min(92vw,320px)] flex-col gap-2"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="surface-glass pointer-events-auto flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-medium text-[var(--text-primary)] shadow-lg shadow-black/15"
          >
            <div className="flex items-center gap-2.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    t.tone === 'ok'
                      ? 'var(--status-ok)'
                      : t.tone === 'warn'
                        ? 'var(--status-warn)'
                        : 'var(--accent)',
                }}
              />
              <span>{t.title}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
