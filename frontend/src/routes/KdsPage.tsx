import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Flame } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { LoadGauge } from '../components/LoadGauge';
import { useDineYatra } from '../context/DineYatraContext';
import type { Ticket, TicketStatus } from '../types/contracts';

const STATIONS = ['All', 'Grill', 'Fryer', 'Curry', 'Drinks'];

const COLUMNS: Array<{ status: TicketStatus; title: string; next?: TicketStatus; cta?: string }> = [
  { status: 'NEW', title: 'New', next: 'COOKING', cta: 'Start Cooking' },
  { status: 'COOKING', title: 'Cooking', next: 'READY', cta: 'Mark Ready' },
  { status: 'READY', title: 'Ready', next: 'SERVED', cta: 'Serve Dish' },
];

function elapsedMinutes(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
}

export const KdsPage: React.FC = () => {
  const { state, advanceTicketStatus } = useDineYatra();
  const [stationFilter, setStationFilter] = useState('All');

  const visibleTickets = useMemo(() => {
    const base = state.tickets.filter((t) => t.status === 'NEW' || t.status === 'COOKING' || t.status === 'READY');
    return stationFilter === 'All' ? base : base.filter((t) => t.station_name === stationFilter);
  }, [state.tickets, stationFilter]);

  const byStatus = (status: TicketStatus): Ticket[] => visibleTickets.filter((t) => t.status === status);

  return (
    <AppShell
      title="Kitchen Display"
      subtitle={`${visibleTickets.length} active ticket${visibleTickets.length === 1 ? '' : 's'} across stations`}
      headerRight={
        <div className="no-scrollbar flex max-w-[55vw] items-center gap-1 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1">
          {STATIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStationFilter(st)}
              className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                stationFilter === st
                  ? 'bg-[var(--text-primary)] text-[var(--surface-bg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      }
    >
      <div className="mb-6 grid gap-4 md:grid-cols-12">
        <div className="md:col-span-5 lg:col-span-4">
          <LoadGauge load={state.kitchen_load} compact />
        </div>
        <div className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-3xl px-6 py-4 md:col-span-7 lg:col-span-8">
          {state.kitchen_load.stations.map((s) => (
            <div key={s.station_id} className="min-w-[82px]">
              <p className="text-[11px] text-[var(--text-tertiary)]">{s.station_name}</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {s.open_tickets}
                <span className="text-xs font-normal text-[var(--text-tertiary)]">/{s.max_concurrent}</span>
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 3-Column Ticket Board */}
      <div className="grid gap-5 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = byStatus(col.status);
          return (
            <section key={col.status} className="surface-card flex min-h-[420px] flex-col rounded-3xl p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        col.status === 'READY'
                          ? 'var(--status-ok)'
                          : col.status === 'COOKING'
                            ? 'var(--status-warn)'
                            : 'var(--accent)',
                    }}
                  />
                  <h2 className="text-sm font-semibold tracking-tight">{col.title}</h2>
                </div>
                <span className="rounded-full bg-[var(--surface-bg)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                  {list.length}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-3">
                {list.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-tertiary)]">
                    No {col.title.toLowerCase()} tickets
                  </div>
                ) : (
                  list.map((tk) => {
                    const mins = elapsedMinutes(tk.created_at);
                    return (
                      <motion.div
                        key={tk.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-4"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-0.5 text-xs font-semibold">
                              {tk.table_code ?? 'QR'}
                            </span>
                            <span className="text-xs font-medium text-[var(--text-secondary)]">
                              {tk.station_name}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
                              mins >= 8 ? 'text-[var(--status-danger)]' : 'text-[var(--text-tertiary)]'
                            }`}
                          >
                            {mins >= 8 && <Flame className="h-3 w-3" />}
                            {mins}m
                          </span>
                        </div>

                        <p className="mt-3 text-sm font-medium leading-snug text-[var(--text-primary)]">{tk.summary}</p>

                        {col.next && col.cta && (
                          <button
                            type="button"
                            onClick={() => void advanceTicketStatus(tk.id, col.next!)}
                            className={`mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium transition-opacity hover:opacity-88 ${
                              col.status === 'READY'
                                ? 'border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                                : 'bg-[var(--text-primary)] text-[var(--surface-bg)]'
                            }`}
                          >
                            {col.status === 'READY' ? <Check className="h-3.5 w-3.5" /> : null}
                            {col.cta}
                            {col.status !== 'READY' ? <ArrowRight className="h-3.5 w-3.5" /> : null}
                          </button>
                        )}
                      </motion.div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </AppShell>
  );
};
