import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Accessibility, Activity, Flame, Plus, RotateCcw, Sparkles, Users, VolumeX, X, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppShell } from '../components/AppShell';
import { FloorMapSVG } from '../components/FloorMapSVG';
import { LoadGauge } from '../components/LoadGauge';
import { SyncGatePanel } from '../components/SyncGatePanel';
import { useDineYatra } from '../context/DineYatraContext';
import { formatAlert } from '../lib/formatAlert';
import type { DiningTable } from '../types/contracts';

export const HostPage: React.FC = () => {
  const {
    state,
    addParty,
    seatParty,
    replanWaiting,
    toggleAutoReplan,
    autoReplan,
    seedRush,
    releaseTable,
    resetDemo,
    mode,
  } = useDineYatra();
  const [selectedTable, setSelectedTable] = useState<DiningTable | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showGate, setShowGate] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add party form state
  const [name, setName] = useState('');
  const [size, setSize] = useState(4);
  const [wheelchair, setWheelchair] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [isReservation, setIsReservation] = useState(false);

  const waiting = useMemo(() => state.parties.filter((p) => p.status === 'WAITING'), [state.parties]);
  const active = useMemo(
    () => state.parties.filter((p) => p.status === 'SEATED' || p.status === 'DINING'),
    [state.parties],
  );
  const freeCount = useMemo(() => state.tables.filter((t) => t.status === 'FREE').length, [state.tables]);
  const mergedCount = useMemo(
    () => new Set(state.tables.map((t) => t.merge_group_id).filter(Boolean)).size,
    [state.tables],
  );

  const handleSeat = async (partyId: string, strategy: 'rule_2plus2' | 'cpsat') => {
    setBusyId(partyId);
    try {
      await seatParty(partyId, strategy);
    } finally {
      setBusyId(null);
    }
  };

  const handleAddParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await addParty({
      name: name.trim(),
      size,
      needs_wheelchair: wheelchair,
      prefers_quiet: quiet,
      is_reservation: isReservation,
    });
    setName('');
    setSize(4);
    setWheelchair(false);
    setQuiet(false);
    setIsReservation(false);
    setShowAdd(false);
  };

  const handleTableClick = async (table: DiningTable) => {
    setSelectedTable(table);
    if (table.status !== 'FREE') {
      await releaseTable(table.id);
      setSelectedTable(null);
    }
  };

  return (
    <AppShell
      title="Host Console"
      subtitle={`Live floor map · ${freeCount} free · ${mergedCount} merged pair${mergedCount === 1 ? '' : 's'}`}
      headerRight={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGate(true)}
            className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:inline-flex"
          >
            <Activity className="h-3.5 w-3.5 text-[var(--status-ok)]" />
            <span>{mode === 'live' ? 'Live API' : 'Sync Gate'}</span>
          </button>
          <Link
            to="/owner?autorush=1"
            className="hidden h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] md:inline-flex"
          >
            <Zap className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Rush</span>
          </Link>
          <button
            type="button"
            onClick={() => void replanWaiting()}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span className="hidden sm:inline">Replan</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--text-primary)] px-3 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-85"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Party</span>
          </button>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Live SVG Floor Map */}
        <div className="space-y-4 lg:col-span-8">
          <div className="surface-card rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Floor Map</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Adjacent 2-seaters (G1–G4) auto-merge for parties of 3–4. Tap any occupied table to release.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleAutoReplan()}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                    autoReplan?.auto_replan_enabled
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sparkles className="h-3 w-3" /> Auto-Replan: {autoReplan?.auto_replan_enabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => void seedRush()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Flame className="h-3 w-3 text-[var(--status-warn)]" /> Seed Rush
                </button>
                <button
                  type="button"
                  onClick={resetDemo}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
            </div>

            <FloorMapSVG tables={state.tables} selectedTableId={selectedTable?.id} onSelectTable={handleTableClick} />

            {/* Compact status strip */}
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                { label: 'Free Tables', value: freeCount },
                { label: 'Waiting Parties', value: waiting.length },
                { label: 'Active Dining', value: active.length },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-4 py-3"
                >
                  <p className="text-[11px] text-[var(--text-tertiary)]">{stat.label}</p>
                  <p className="mt-0.5 text-xl font-semibold tabular-nums">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Live Alert Feed preview */}
          <div className="surface-card rounded-3xl p-5">
            <h3 className="text-sm font-semibold tracking-tight">Recent Floor &amp; Kitchen Events</h3>
            <div className="mt-3 space-y-2">
              {state.alerts.slice(0, 4).map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-xs"
                >
                  <span className="text-[var(--text-primary)]">{formatAlert(al)}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--text-tertiary)]">{al.event_type}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Kitchen Load + Waiting Queue */}
        <div className="space-y-4 lg:col-span-4">
          <LoadGauge load={state.kitchen_load} />

          <div className="surface-card rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-tight">Waiting Queue</h2>
              <span className="text-[10px] text-[var(--text-tertiary)]">No-show risk (simulated)</span>
            </div>

            {waiting.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-tertiary)]">
                Queue is empty. Add a party of 4 to watch 2+2 table merge live.
              </p>
            ) : (
              <div className="space-y-3">
                {waiting.map((p) => {
                  const riskPct = Math.round(p.noshow_score * 100);
                  const highRisk = riskPct >= 45;
                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[var(--text-primary)]">{p.name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3" /> {p.size}
                            </span>
                            {p.needs_wheelchair && (
                              <span className="inline-flex items-center gap-1">
                                <Accessibility className="h-3 w-3" /> Step-free
                              </span>
                            )}
                            {p.prefers_quiet && (
                              <span className="inline-flex items-center gap-1">
                                <VolumeX className="h-3 w-3" /> Quiet
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums ${
                            highRisk
                              ? 'bg-[var(--status-warn)]/15 text-[var(--status-warn)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                          }`}
                          title="Simulated no-show score"
                        >
                          {riskPct}% risk
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[11px] tabular-nums text-[var(--text-tertiary)]">
                          ETA {p.eta_min ?? '–'}–{p.eta_max ?? '–'}m
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => void handleSeat(p.id, 'rule_2plus2')}
                            className="cursor-pointer rounded-full bg-[var(--text-primary)] px-3 py-1.5 text-[11px] font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-85 disabled:opacity-50"
                          >
                            {p.size >= 3 ? 'Seat / 2+2' : 'Seat'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Party Modal */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setShowAdd(false)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleAddParty}
              className="surface-card w-full max-w-md rounded-3xl p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold tracking-tight">Add Waiting Party</h3>
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-full p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Party Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rohan Group"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Party Size: <span className="font-semibold text-[var(--text-primary)]">{size} guests</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Step-free', active: wheelchair, toggle: () => setWheelchair((v) => !v) },
                    { label: 'Quiet zone', active: quiet, toggle: () => setQuiet((v) => !v) },
                    { label: 'Reservation', active: isReservation, toggle: () => setIsReservation((v) => !v) },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={opt.toggle}
                      className={`cursor-pointer rounded-xl border px-2 py-2 text-[11px] font-medium transition-colors ${
                        opt.active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-bg)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="cursor-pointer rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cursor-pointer rounded-full bg-[var(--text-primary)] px-5 py-2 text-xs font-medium text-[var(--surface-bg)]"
                >
                  Add to Queue
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <SyncGatePanel open={showGate} onClose={() => setShowGate(false)} />
    </AppShell>
  );
};
