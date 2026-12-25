import React, { useEffect, useState } from 'react';
import { Award, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { useDineYatra } from '../context/DineYatraContext';

interface MiniGameProps {
  partyId: string;
}

const GRID_SIZE = 9;

/**
 * Spice Tap mini-game: minimal Apple-clean reflex game that automatically pauses
 * whenever `ticket.ready` fires so guests never miss hot food.
 */
export const MiniGame: React.FC<MiniGameProps> = ({ partyId }) => {
  const { lastReadySignalAt, claimReward } = useDineYatra();
  const [running, setRunning] = useState(false);
  const [pausedByKitchen, setPausedByKitchen] = useState(false);
  const [activeTile, setActiveTile] = useState<number>(4);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(25);
  const [rewardMsg, setRewardMsg] = useState<string | null>(null);
  const [prevSignal, setPrevSignal] = useState<number | null>(lastReadySignalAt);

  // Auto-pause whenever a new `ticket.ready` signal arrives
  useEffect(() => {
    if (lastReadySignalAt && lastReadySignalAt !== prevSignal) {
      setPrevSignal(lastReadySignalAt);
      if (running) {
        setRunning(false);
        setPausedByKitchen(true);
      }
    }
  }, [lastReadySignalAt, prevSignal, running]);

  useEffect(() => {
    if (!running) return;
    if (timeLeft <= 0) {
      setRunning(false);
      return;
    }
    const timer = window.setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    const hop = window.setInterval(() => setActiveTile(Math.floor(Math.random() * GRID_SIZE)), 900);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(hop);
    };
  }, [running, timeLeft]);

  const handleStart = () => {
    if (timeLeft === 0) {
      setTimeLeft(25);
      setScore(0);
      setRewardMsg(null);
    }
    setPausedByKitchen(false);
    setRunning(true);
  };

  const handleReset = () => {
    setRunning(false);
    setPausedByKitchen(false);
    setScore(0);
    setTimeLeft(25);
    setRewardMsg(null);
  };

  const handleTap = (idx: number) => {
    if (!running || idx !== activeTile) return;
    setScore((s) => s + 10);
    setActiveTile((curr) => {
      let next = Math.floor(Math.random() * GRID_SIZE);
      if (next === curr) next = (curr + 3) % GRID_SIZE;
      return next;
    });
  };

  const handleClaim = async () => {
    if (score <= 0) return;
    const res = await claimReward(partyId, score, 'spice-tap');
    setRewardMsg(
      res.capped
        ? `Awarded ${res.points_awarded} pts (capped at ${res.max_reward_per_party} pts/party).`
        : `Claimed ${res.points_awarded} pts · Total ${res.total_awarded_for_party}/${res.max_reward_per_party}.`,
    );
  };

  return (
    <div className="surface-card rounded-3xl p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            Spice Tap
          </h3>
          <p className="text-[11px] text-[var(--text-tertiary)]">Auto-pauses when your dish hits READY.</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums">{score} pts</p>
          <p className="text-[10px] tabular-nums text-[var(--text-tertiary)]">{timeLeft}s left</p>
        </div>
      </div>

      {pausedByKitchen && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-3 rounded-2xl border border-[var(--status-ok)]/40 bg-[var(--status-ok)]/10 px-3.5 py-2 text-xs font-medium text-[var(--text-primary)]"
        >
          Your dish is ready — game paused automatically so your food stays hot.
        </motion.div>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2">
        {Array.from({ length: GRID_SIZE }, (_, idx) => {
          const isLit = running && idx === activeTile;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleTap(idx)}
              aria-label={`Tile ${idx + 1}`}
              className={`h-14 cursor-pointer rounded-2xl border transition-all duration-150 ${
                isLit
                  ? 'scale-[0.98] border-[var(--accent)] bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/25'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-bg)] hover:border-[var(--border-strong)]'
              }`}
            >
              {isLit ? <span className="text-xs font-semibold">TAP</span> : null}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {running ? (
          <button
            type="button"
            onClick={() => setRunning(false)}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] py-2 text-xs font-medium"
          >
            <Pause className="h-3.5 w-3.5" /> Pause
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[var(--text-primary)] py-2 text-xs font-medium text-[var(--surface-bg)]"
          >
            <Play className="h-3.5 w-3.5" /> {timeLeft === 0 ? 'Play Again' : score > 0 ? 'Resume' : 'Start'}
          </button>
        )}
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset game"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        {score > 0 && !running && (
          <button
            type="button"
            onClick={() => void handleClaim()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium text-[var(--accent)]"
          >
            <Award className="h-3.5 w-3.5" /> Claim
          </button>
        )}
      </div>

      {rewardMsg && <p className="mt-2.5 text-[11px] text-[var(--text-secondary)]">{rewardMsg}</p>}
    </div>
  );
};
