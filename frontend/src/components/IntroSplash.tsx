import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

interface IntroSplashProps {
  visible: boolean;
  onComplete: () => void;
  autoCloseMs?: number;
  ctaLabel?: string;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({
  visible,
  onComplete,
  autoCloseMs = 2800,
  ctaLabel = 'Enter DineYatra',
}) => {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = autoCloseMs > 0 ? window.setTimeout(onComplete, autoCloseMs) : null;
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [visible, onComplete, autoCloseMs]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to DineYatra"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.03 }}
          transition={{ duration: prefersReducedMotion ? 0.15 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[var(--surface-bg)] px-6"
        >
          {/* Ambient brand glow matching DineYatra navy & burnt orange */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
            style={{
              background: 'radial-gradient(circle, rgba(217,90,38,0.45) 0%, rgba(14,36,59,0.28) 52%, transparent 72%)',
            }}
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 14 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.2 : 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex flex-col items-center text-center"
          >
            {/* Seamless white frame so the logo integrates cleanly in both dark & light themes */}
            <div className="overflow-hidden rounded-[28px] bg-[#fafafa] p-3 shadow-2xl shadow-black/20 ring-1 ring-black/10 dark:shadow-black/60 dark:ring-white/15">
              <img
                src={`${import.meta.env.BASE_URL}dineyatra-logo.jpg`}
                alt="DineYatra — Kitchen-Aware Seating Intelligence"
                className="h-60 w-60 rounded-2xl object-contain sm:h-72 sm:w-72 md:h-80 md:w-80"
              />
            </div>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: prefersReducedMotion ? 0 : 0.25, duration: 0.45 }}
              className="mt-6 text-sm font-medium tracking-wide text-[var(--text-secondary)] sm:text-base"
            >
              Kitchen-Aware Seating Intelligence
            </motion.p>

            {/* Progress indicator */}
            {autoCloseMs > 0 && (
              <div className="mt-5 h-1 w-48 overflow-hidden rounded-full bg-[var(--border-subtle)] sm:w-56">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: autoCloseMs / 1000, ease: 'linear' }}
                  style={{
                    transformOrigin: 'left center',
                    background: 'linear-gradient(90deg, #0e243b 0%, #d95a26 100%)',
                  }}
                  className="h-full w-full rounded-full"
                />
              </div>
            )}

            <motion.button
              type="button"
              onClick={onComplete}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: prefersReducedMotion ? 0 : 0.35, duration: 0.4 }}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0e243b] px-5 py-2.5 text-xs font-semibold text-white shadow-lg transition hover:bg-[#d95a26] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d95a26] focus-visible:ring-offset-2 dark:bg-[#d95a26] dark:hover:bg-[#c24d1e]"
            >
              {ctaLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
