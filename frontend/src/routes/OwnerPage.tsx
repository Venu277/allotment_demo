import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BellRing, Cpu, Play, SlidersHorizontal, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { LoadGauge } from '../components/LoadGauge';
import { useDineYatra } from '../context/DineYatraContext';
import { useTheme } from '../context/ThemeContext';
import { formatAlert } from '../lib/formatAlert';
import type { RushSimResult } from '../types/contracts';

export const OwnerPage: React.FC = () => {
  const { state, runRushSim, mode, noShowStatus, backendMetrics } = useDineYatra();
  const { theme } = useTheme();
  const [searchParams] = useSearchParams();
  const [simResult, setSimResult] = useState<RushSimResult | null>(null);
  const [running, setRunning] = useState(false);
  const [arrivalRate, setArrivalRate] = useState(18);
  const [overloadThreshold, setOverloadThreshold] = useState(80);
  const [runs, setRuns] = useState(5);

  useEffect(() => {
    if (searchParams.get('autorush') === '1' && !simResult && !running) {
      void triggerRush();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const isDark = theme === 'dark';
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,15,18,0.08)';
  const axisColor = isDark ? '#8e8e93' : '#6e6e73';
  const tooltipBg = isDark ? '#141418' : '#ffffff';
  const tooltipBorder = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,15,18,0.1)';

  const triggerRush = async () => {
    setRunning(true);
    try {
      const res = await runRushSim({
        duration_minutes: 120,
        arrival_rate_per_hour: arrivalRate,
        kitchen_overload_threshold: overloadThreshold,
        seed: 42,
        runs,
      });
      setSimResult(res);
    } finally {
      setRunning(false);
    }
  };

  const timelineData = useMemo(() => {
    if (!simResult) return [];
    return simResult.first_fit.timeline.map((pt, idx) => ({
      minute: `${pt.minute}m`,
      firstFit: pt.load_pct,
      dineYatra: simResult.dineyatra.timeline[idx]?.load_pct ?? pt.load_pct,
    }));
  }, [simResult]);

  const compareBars = useMemo(() => {
    if (!simResult) return [];
    return [
      { metric: 'Avg Wait (m)', firstFit: simResult.first_fit.avg_wait_min, dineYatra: simResult.dineyatra.avg_wait_min },
      { metric: 'P95 Wait (m)', firstFit: simResult.first_fit.p95_wait_min, dineYatra: simResult.dineyatra.p95_wait_min },
      { metric: 'Peak Load %', firstFit: simResult.first_fit.peak_load_pct, dineYatra: simResult.dineyatra.peak_load_pct },
      { metric: 'Wasted Seats', firstFit: simResult.first_fit.wasted_seats, dineYatra: simResult.dineyatra.wasted_seats },
    ];
  }, [simResult]);

  return (
    <AppShell
      title="Owner Lab"
      subtitle={`Telemetry, alerts & SimPy Rush benchmark · ${mode === 'live' ? 'Live API' : 'Simulated Engine'}`}
      headerRight={
        <button
          type="button"
          disabled={running}
          onClick={() => void triggerRush()}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--text-primary)] px-4 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>{running ? 'Simulating…' : 'Run Rush'}</span>
        </button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Gauge + Simulation Controls + Alerts */}
        <div className="space-y-5 lg:col-span-4">
          <LoadGauge load={state.kitchen_load} />

          {/* Rush Simulator Controls */}
          <div className="surface-card rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                <SlidersHorizontal className="h-3.5 w-3.5" /> Rush Parameters
              </h2>
              <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-tertiary)] uppercase">
                Simulated
              </span>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Arrival rate</span>
                  <span className="font-medium tabular-nums">{arrivalRate} parties/hr</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={36}
                  value={arrivalRate}
                  onChange={(e) => setArrivalRate(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Overload cap</span>
                  <span className="font-medium tabular-nums">{overloadThreshold}%</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={95}
                  value={overloadThreshold}
                  onChange={(e) => setOverloadThreshold(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Multi-seed runs</span>
                  <span className="font-medium tabular-nums">{runs} seeds</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={runs}
                  onChange={(e) => setRuns(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <button
                type="button"
                disabled={running}
                onClick={() => void triggerRush()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--text-primary)] py-2.5 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {running ? 'Running SimPy Rush…' : 'Compare First-Fit vs DineYatra'}
              </button>
            </div>
          </div>

          {/* ML No-Show Model + Live Backend Telemetry */}
          {noShowStatus && (
            <div className="surface-card rounded-3xl p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Cpu className="h-3.5 w-3.5 text-[var(--accent)]" /> No-Show ML Model
                </h2>
                <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-tertiary)] uppercase">
                  Simulated
                </span>
              </div>
              <p className="mt-2 text-xs text-[var(--text-primary)]">{noShowStatus.model}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-2">
                  <span className="block text-[10px] text-[var(--text-tertiary)]">Holdout Acc</span>
                  <span className="font-semibold tabular-nums">{(noShowStatus.holdout_accuracy * 100).toFixed(1)}%</span>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3 py-2">
                  <span className="block text-[10px] text-[var(--text-tertiary)]">Samples</span>
                  <span className="font-semibold tabular-nums">{noShowStatus.sample_count}</span>
                </div>
              </div>
              {backendMetrics && (
                <p className="mt-2.5 text-[10px] tabular-nums text-[var(--text-tertiary)]">
                  Bus: {backendMetrics.event_bus_mode} · WS clients: {backendMetrics.ws_connected_clients} · Avg API:{' '}
                  {backendMetrics.avg_request_ms ?? 0} ms
                </p>
              )}
            </div>
          )}

          {/* Manager Alert Feed */}
          <div className="surface-card rounded-3xl p-5">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold">
              <BellRing className="h-3.5 w-3.5" /> Alert Feed
            </h2>
            <div className="mt-3 space-y-2">
              {state.alerts.slice(0, 6).map((al) => {
                const isLowReview = al.event_type === 'review.low_rating';
                const isOverload = al.event_type === 'overload.alert';
                return (
                  <div
                    key={al.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                        {(isLowReview || isOverload) && (
                          <AlertTriangle className="h-3 w-3 text-[var(--status-warn)]" />
                        )}
                        {al.event_type}
                      </span>
                      <span className="text-[10px] text-[var(--text-tertiary)]">{al.created_at.slice(11, 16)}</span>
                    </div>
                    <p className="mt-1 text-[var(--text-primary)]">{formatAlert(al)}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right column: Recharts Rush Benchmark */}
        <div className="space-y-5 lg:col-span-8">
          {!simResult ? (
            <div className="surface-card flex min-h-[460px] flex-col items-center justify-center rounded-3xl p-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)]">
                <Sparkles className="h-5 w-5 text-[var(--accent)]" />
              </div>
              <h2 className="mt-5 text-2xl font-semibold tracking-tight">Run the Dinner Rush Benchmark</h2>
              <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
                Generate a 120-minute synthetic Poisson dinner rush comparing naive First-Fit seating against
                DineYatra&apos;s load-aware 2+2 allocation.
              </p>
              <button
                type="button"
                onClick={() => void triggerRush()}
                className="mt-7 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[var(--text-primary)] px-7 py-2.5 text-xs font-medium text-[var(--surface-bg)] transition-opacity hover:opacity-88"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Run Rush Simulation
              </button>
              <p className="mt-4 text-[11px] text-[var(--text-tertiary)]">
                Output is clearly tagged as simulated data (not measured venue results).
              </p>
            </div>
          ) : (
            <>
              {/* Summary deltas */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  {
                    label: 'Avg Wait Delta',
                    value: `${simResult.delta.avg_wait_min} min`,
                    sub: `${simResult.first_fit.avg_wait_min} → ${simResult.dineyatra.avg_wait_min}m`,
                  },
                  {
                    label: 'P95 Wait Delta',
                    value: `${simResult.delta.p95_wait_min} min`,
                    sub: `${simResult.first_fit.p95_wait_min} → ${simResult.dineyatra.p95_wait_min}m`,
                  },
                  {
                    label: 'Peak Load Delta',
                    value: `${simResult.delta.peak_load_pct}%`,
                    sub: `${simResult.first_fit.peak_load_pct}% → ${simResult.dineyatra.peak_load_pct}%`,
                  },
                  {
                    label: 'Seat Waste Saved',
                    value: `${Math.abs(simResult.delta.wasted_seats)}`,
                    sub: `${simResult.dineyatra.merged_pairs} pairs merged`,
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="surface-card rounded-2xl p-4">
                    <p className="text-[11px] text-[var(--text-tertiary)]">{kpi.label}</p>
                    <p className="mt-1 whitespace-nowrap text-lg font-semibold tracking-tight tabular-nums text-[var(--accent)] sm:text-xl">
                      {kpi.value}
                    </p>
                    <p className="mt-0.5 text-[10px] tabular-nums text-[var(--text-secondary)]">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              {/* Timeline Area Chart */}
              <div className="surface-card rounded-3xl p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold tracking-tight">Kitchen Load Timeline (120 min)</h3>
                    <p className="text-xs text-[var(--text-tertiary)]">{simResult.note}</p>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[var(--text-tertiary)]" /> First-Fit
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[var(--accent)]" /> DineYatra
                    </span>
                  </div>
                </div>
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={timelineData}>
                      <defs>
                        <linearGradient id="dyFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2997ff" stopOpacity={0.32} />
                          <stop offset="95%" stopColor="#2997ff" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="minute" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} unit="%" />
                      <Tooltip
                        contentStyle={{
                          background: tooltipBg,
                          border: `1px solid ${tooltipBorder}`,
                          borderRadius: 14,
                          fontSize: 12,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="firstFit"
                        name="First-Fit Load %"
                        stroke={axisColor}
                        strokeWidth={1.8}
                        fill="transparent"
                        strokeDasharray="4 4"
                      />
                      <Area
                        type="monotone"
                        dataKey="dineYatra"
                        name="DineYatra Load %"
                        stroke="#2997ff"
                        strokeWidth={2.4}
                        fill="url(#dyFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Metrics Comparison Bar Chart */}
              <div className="surface-card rounded-3xl p-6">
                <h3 className="text-base font-semibold tracking-tight">Policy Comparison</h3>
                <p className="mb-4 text-xs text-[var(--text-tertiary)]">
                  Lower values indicate smoother service and less seat waste · Simulated data.
                </p>
                <div className="h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={compareBars} barGap={6}>
                      <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="metric" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          background: tooltipBg,
                          border: `1px solid ${tooltipBorder}`,
                          borderRadius: 14,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="firstFit" name="First-Fit" fill={axisColor} radius={[6, 6, 0, 0]} />
                      <Bar dataKey="dineYatra" name="DineYatra" fill="#2997ff" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {simResult.multi_seed_summary && (
                  <p className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] px-3.5 py-2 text-[11px] text-[var(--text-secondary)]">
                    Multi-seed average ({simResult.multi_seed_summary.runs} runs): Mean Peak Load{' '}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {simResult.multi_seed_summary.first_fit.mean_peak_load_pct}%
                    </span>{' '}
                    (First-Fit) vs{' '}
                    <span className="font-semibold text-[var(--accent)]">
                      {simResult.multi_seed_summary.dineyatra.mean_peak_load_pct}%
                    </span>{' '}
                    (DineYatra) · Delta seated:{' '}
                    <span className="font-semibold tabular-nums">
                      {simResult.multi_seed_summary.delta_mean_parties_seated >= 0 ? '+' : ''}
                      {simResult.multi_seed_summary.delta_mean_parties_seated}
                    </span>
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
};
