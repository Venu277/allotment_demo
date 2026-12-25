import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { INITIAL_MENU, STATION_META, createInitialVenueState, generateLocalRushSim } from '../data/mockData';
import type {
  AlertItem,
  CreateOrderInput,
  CreatePartyInput,
  DiningTable,
  EventEnvelope,
  FeedbackInput,
  FeedbackResult,
  KitchenLoad,
  MenuItem,
  Party,
  RewardClaimResult,
  RushSimResult,
  ServiceCallInput,
  Ticket,
  TicketStatus,
  VenueState,
} from '../types/contracts';

export type ConnectionMode = 'live' | 'mock';

interface ToastNote {
  id: string;
  title: string;
  tone?: 'info' | 'ok' | 'warn';
}

interface DineYatraContextValue {
  state: VenueState;
  menu: MenuItem[];
  mode: ConnectionMode;
  wsConnected: boolean;
  events: EventEnvelope[];
  toasts: ToastNote[];
  lastReadySignalAt: number | null;
  activeGuestPartyId: string;
  setActiveGuestPartyId: (partyId: string) => void;
  placeOrder: (input: CreateOrderInput) => Promise<{ order_id: string; tickets_created: number }>;
  advanceTicketStatus: (ticketId: string, nextStatus: TicketStatus) => Promise<void>;
  addParty: (input: CreatePartyInput) => Promise<Party>;
  seatParty: (partyId: string, strategy?: 'rule_2plus2' | 'cpsat') => Promise<{ table_codes: string[]; merged: boolean }>;
  replanWaiting: () => Promise<{ assigned_count: number }>;
  releaseTable: (tableId: string) => Promise<void>;
  callWaiter: (input: ServiceCallInput) => Promise<void>;
  submitFeedback: (input: FeedbackInput) => Promise<FeedbackResult>;
  claimReward: (partyId: string, points: number, gameName?: string) => Promise<RewardClaimResult>;
  runRushSim: (opts?: {
    duration_minutes?: number;
    arrival_rate_per_hour?: number;
    seed?: number;
    kitchen_overload_threshold?: number;
  }) => Promise<RushSimResult>;
  refreshState: () => Promise<void>;
  resetDemo: () => void;
  dismissToast: (id: string) => void;
}

const DineYatraContext = createContext<DineYatraContextValue | null>(null);

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

function recalcKitchenLoad(tickets: Ticket[]): KitchenLoad {
  const openTickets = tickets.filter((t) => t.status === 'NEW' || t.status === 'COOKING');
  let weightedSum = 0;
  let totalWeight = 0;
  let topUtil = -1;
  let bottleneck: string | null = null;

  const stations = STATION_META.map((meta) => {
    const open = openTickets.filter((t) => t.station_name === meta.name).length;
    const util = Math.min(1.2, open / meta.max_concurrent);
    weightedSum += util * meta.weight;
    totalWeight += meta.weight;
    if (open > 0 && util > topUtil) {
      topUtil = util;
      bottleneck = meta.name;
    }
    return {
      station_id: meta.id,
      station_name: meta.name,
      open_tickets: open,
      max_concurrent: meta.max_concurrent,
      utilization: Number(util.toFixed(2)),
      avg_prep_sec: meta.avg_prep_sec,
    };
  });

  const avgScore = totalWeight > 0 ? (weightedSum / totalWeight) * 100 : 0;
  const maxScore = Math.max(0, ...stations.map((s) => s.utilization)) * 100;
  const overall = Math.min(100, Math.round(avgScore * 0.6 + maxScore * 0.4));
  const level: KitchenLoad['level'] =
    overall >= 85 ? 'OVERLOAD' : overall >= 65 ? 'HIGH' : overall >= 35 ? 'MODERATE' : 'LOW';

  return { overall_score: overall, level, bottleneck_station: bottleneck, stations };
}

function computeEta(loadScore: number, partySize: number): [number, number] {
  const base = 7 + Math.round(loadScore * 0.14) + (partySize >= 4 ? 2 : 0);
  return [base, base + 5 + Math.round(loadScore * 0.05)];
}

export const DineYatraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<VenueState>(() => createInitialVenueState());
  const [menu] = useState<MenuItem[]>(INITIAL_MENU);
  const [events, setEvents] = useState<EventEnvelope[]>([]);
  const [toasts, setToasts] = useState<ToastNote[]>([]);
  const [lastReadySignalAt, setLastReadySignalAt] = useState<number | null>(null);
  const [activeGuestPartyId, setActiveGuestPartyId] = useState<string>('p_arjun');
  const [rewardLedger, setRewardLedger] = useState<Record<string, number>>({});

  const pushToast = useCallback((title: string, tone: ToastNote['tone'] = 'info') => {
    const id = uid('tst');
    setToasts((prev) => [{ id, title, tone }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const recordEvent = useCallback((event: string, payload: Record<string, unknown>) => {
    const envelope: EventEnvelope = {
      event,
      version: '1',
      ts: new Date().toISOString(),
      venue_id: 'v_demo',
      payload,
    };
    setEvents((prev) => [envelope, ...prev].slice(0, 40));
  }, []);

  const placeOrder = useCallback(
    async (input: CreateOrderInput) => {
      const grouped = new Map<string, { stationId: string; parts: string[]; count: number }>();
      input.items.forEach((item) => {
        const m = menu.find((x) => x.id === item.menu_item_id);
        if (!m) return;
        const g = grouped.get(m.station_name) ?? { stationId: m.station_id, parts: [], count: 0 };
        g.parts.push(`${item.quantity}× ${m.name}`);
        g.count += item.quantity;
        grouped.set(m.station_name, g);
      });

      const orderId = uid('ord');
      const now = new Date().toISOString();
      const newTickets: Ticket[] = Array.from(grouped.entries()).map(([stName, g]) => ({
        id: uid('tk'),
        order_id: orderId,
        party_id: input.party_id ?? activeGuestPartyId,
        station_id: g.stationId,
        station_name: stName,
        table_code: input.table_code ?? 'T1',
        summary: g.parts.join(', '),
        item_count: g.count,
        status: 'NEW',
        created_at: now,
        cooking_at: null,
        ready_at: null,
      }));

      setState((prev) => {
        const tickets = [...prev.tickets, ...newTickets];
        const kitchen_load = recalcKitchenLoad(tickets);
        const parties = prev.parties.map((p) => {
          const [eta_min, eta_max] = computeEta(kitchen_load.overall_score, p.size);
          return { ...p, eta_min, eta_max };
        });
        const alerts: AlertItem[] =
          kitchen_load.overall_score >= 80
            ? [
                {
                  id: uid('al'),
                  event_type: 'overload.alert',
                  payload: {
                    message: `Kitchen load reached ${kitchen_load.overall_score}% (bottleneck: ${kitchen_load.bottleneck_station ?? 'Grill'}).`,
                  },
                  created_at: now,
                },
                ...prev.alerts,
              ].slice(0, 20)
            : prev.alerts;
        return { ...prev, tickets, kitchen_load, parties, alerts };
      });

      recordEvent('order.created', { order_id: orderId, ticket_count: newTickets.length });
      recordEvent('ticket.created', { table_code: input.table_code ?? 'T1', count: newTickets.length });
      recordEvent('load.updated', { source: 'order.created' });
      recordEvent('eta.updated', { source: 'load.updated' });
      pushToast(`Order sent · ${newTickets.length} kitchen ticket${newTickets.length > 1 ? 's' : ''}`, 'ok');
      return { order_id: orderId, tickets_created: newTickets.length };
    },
    [activeGuestPartyId, menu, pushToast, recordEvent],
  );

  const advanceTicketStatus = useCallback(
    async (ticketId: string, nextStatus: TicketStatus) => {
      const now = new Date().toISOString();
      let readyTable = '';
      setState((prev) => {
        const tickets = prev.tickets.map((tk) => {
          if (tk.id !== ticketId) return tk;
          if (nextStatus === 'READY') readyTable = tk.table_code ?? '';
          return {
            ...tk,
            status: nextStatus,
            cooking_at: nextStatus === 'COOKING' ? tk.cooking_at ?? now : tk.cooking_at,
            ready_at: nextStatus === 'READY' ? now : tk.ready_at,
          };
        });
        const kitchen_load = recalcKitchenLoad(tickets);
        const parties = prev.parties.map((p) => {
          const [eta_min, eta_max] = computeEta(kitchen_load.overall_score, p.size);
          return { ...p, eta_min, eta_max };
        });
        return { ...prev, tickets, kitchen_load, parties };
      });

      recordEvent('ticket.status_changed', { ticket_id: ticketId, status: nextStatus });
      if (nextStatus === 'READY') {
        setLastReadySignalAt(Date.now());
        recordEvent('ticket.ready', { ticket_id: ticketId, table_code: readyTable });
        pushToast(`Dish ready${readyTable ? ` for ${readyTable}` : ''} · mini-game paused`, 'ok');
      }
      recordEvent('load.updated', { ticket_id: ticketId });
    },
    [pushToast, recordEvent],
  );

  const addParty = useCallback(
    async (input: CreatePartyInput): Promise<Party> => {
      const [eta_min, eta_max] = computeEta(state.kitchen_load.overall_score, input.size);
      const noshow = Number(
        Math.min(0.92, (input.is_reservation ? 0.34 : 0.08) + (input.size >= 4 ? 0.1 : 0) + Math.random() * 0.18).toFixed(2),
      );
      const newParty: Party = {
        id: uid('p'),
        name: input.name,
        size: input.size,
        needs_wheelchair: input.needs_wheelchair,
        prefers_quiet: input.prefers_quiet,
        is_reservation: input.is_reservation,
        noshow_score: noshow,
        noshow_simulated: true,
        grace_expires_at: input.is_reservation ? new Date(Date.now() + 10 * 60_000).toISOString() : null,
        status: 'WAITING',
        eta_min,
        eta_max,
        arrival_at: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, parties: [...prev.parties, newParty] }));
      recordEvent('party.created', { party_id: newParty.id, size: newParty.size });
      pushToast(`Added ${newParty.name} (party of ${newParty.size})`, 'info');
      return newParty;
    },
    [pushToast, recordEvent, state.kitchen_load.overall_score],
  );

  const findBestTables = (tables: DiningTable[], party: Party): DiningTable[] | null => {
    const free = tables.filter((t) => t.status === 'FREE');
    const candidates: Array<{ score: number; tables: DiningTable[] }> = [];

    // Single tables
    free.forEach((t) => {
      if (t.seats < party.size) return;
      if (party.needs_wheelchair && !t.wheelchair_ok) return;
      if (party.prefers_quiet && !t.is_quiet) return;
      const waste = t.seats - party.size;
      candidates.push({ score: waste * 15, tables: [t] });
    });

    // Adjacent 2+2 pairs
    const byGroup = new Map<string, DiningTable[]>();
    free.forEach((t) => {
      if (t.adjacent_group && t.seats === 2) {
        const list = byGroup.get(t.adjacent_group) ?? [];
        list.push(t);
        byGroup.set(t.adjacent_group, list);
      }
    });
    byGroup.forEach((pair) => {
      if (pair.length < 2) return;
      const [a, b] = pair;
      const seats = a.seats + b.seats;
      if (seats < party.size) return;
      if (party.needs_wheelchair && !(a.wheelchair_ok && b.wheelchair_ok)) return;
      if (party.prefers_quiet && !(a.is_quiet && b.is_quiet)) return;
      candidates.push({ score: (seats - party.size) * 15 + 8, tables: [a, b] });
    });

    candidates.sort((c1, c2) => c1.score - c2.score || c1.tables.length - c2.tables.length);
    return candidates[0]?.tables ?? null;
  };

  const seatParty = useCallback(
    async (partyId: string, strategy: 'rule_2plus2' | 'cpsat' = 'rule_2plus2') => {
      const party = state.parties.find((p) => p.id === partyId);
      if (!party) throw new Error('Party not found');

      const chosen = findBestTables(state.tables, party);
      if (!chosen) {
        pushToast(`No feasible table for ${party.name} right now`, 'warn');
        throw new Error('No feasible table or 2+2 pair matches preferences');
      }

      const merged = chosen.length > 1;
      const mergeGroupId = merged ? uid('mg') : null;
      const chosenIds = new Set(chosen.map((t) => t.id));
      const codes = chosen.map((t) => t.code);

      setState((prev) => {
        const tables = prev.tables.map((t) =>
          chosenIds.has(t.id)
            ? {
                ...t,
                status: merged ? 'MERGED_OCCUPIED' : 'OCCUPIED',
                merge_group_id: mergeGroupId,
              }
            : t,
        );
        const parties = prev.parties.map((p) => (p.id === partyId ? { ...p, status: 'SEATED' } : p));
        const alerts: AlertItem[] = merged
          ? [
              {
                id: uid('al'),
                event_type: 'table.merged',
                payload: { message: `Merged ${codes.join(' + ')} (2+2) for ${party.name} (${strategy}).` },
                created_at: new Date().toISOString(),
              },
              ...prev.alerts,
            ].slice(0, 20)
          : prev.alerts;
        return { ...prev, tables, parties, alerts };
      });

      if (merged) recordEvent('table.merged', { table_codes: codes, party_name: party.name, strategy });
      recordEvent('party.seated', { party_id: partyId, table_codes: codes });
      recordEvent('floor.updated', { table_codes: codes, merged });
      pushToast(
        merged ? `Merged ${codes.join(' + ')} for ${party.name}` : `Seated ${party.name} at ${codes[0]}`,
        'ok',
      );
      return { table_codes: codes, merged };
    },
    [pushToast, recordEvent, state.parties, state.tables],
  );

  const replanWaiting = useCallback(async () => {
    const waiting = state.parties.filter((p) => p.status === 'WAITING');
    let assignedCount = 0;
    for (const p of waiting) {
      try {
        await seatParty(p.id, 'cpsat');
        assignedCount += 1;
      } catch {
        // skip infeasible party
      }
    }
    return { assigned_count: assignedCount };
  }, [seatParty, state.parties]);

  const releaseTable = useCallback(
    async (tableId: string) => {
      const target = state.tables.find((t) => t.id === tableId);
      if (!target || target.status === 'FREE') return;
      const wasMerged = Boolean(target.merge_group_id);
      const releaseIds = new Set(
        wasMerged
          ? state.tables.filter((t) => t.merge_group_id === target.merge_group_id).map((t) => t.id)
          : [target.id],
      );
      const codes = state.tables.filter((t) => releaseIds.has(t.id)).map((t) => t.code);

      setState((prev) => ({
        ...prev,
        tables: prev.tables.map((t) => (releaseIds.has(t.id) ? { ...t, status: 'FREE', merge_group_id: null } : t)),
      }));

      if (wasMerged) recordEvent('table.split', { table_codes: codes });
      recordEvent('floor.updated', { action: 'released', table_codes: codes });
      pushToast(wasMerged ? `Split & released ${codes.join(' + ')}` : `Released ${codes[0]}`, 'info');
    },
    [pushToast, recordEvent, state.tables],
  );

  const callWaiter = useCallback(
    async (input: ServiceCallInput) => {
      setState((prev) => ({
        ...prev,
        alerts: [
          {
            id: uid('al'),
            event_type: 'waiter.called',
            payload: { table_code: input.table_code, reason: input.reason, message: `Waiter called at ${input.table_code}: ${input.reason}` },
            created_at: new Date().toISOString(),
          },
          ...prev.alerts,
        ].slice(0, 20),
      }));
      recordEvent('waiter.called', { table_code: input.table_code, reason: input.reason });
      pushToast(`Waiter notified for ${input.table_code}`, 'ok');
    },
    [pushToast, recordEvent],
  );

  const submitFeedback = useCallback(
    async (input: FeedbackInput): Promise<FeedbackResult> => {
      const alertManager = input.stars <= 3;
      if (alertManager) {
        setState((prev) => ({
          ...prev,
          alerts: [
            {
              id: uid('al'),
              event_type: 'review.low_rating',
              payload: {
                stars: input.stars,
                comment: input.comment,
                message: `Manager alert: ${input.stars}★ feedback received${input.comment ? ` — "${input.comment}"` : ''}.`,
              },
              created_at: new Date().toISOString(),
            },
            ...prev.alerts,
          ].slice(0, 20),
        }));
        recordEvent('review.low_rating', { stars: input.stars });
      }
      pushToast(
        alertManager ? 'Thank you — our manager has been alerted.' : 'Thank you for your feedback!',
        alertManager ? 'warn' : 'ok',
      );
      return {
        id: uid('fb'),
        stars: input.stars,
        google_review_url: 'https://g.page/r/dineyatra-demo/review',
        google_link_shown: true,
        manager_alerted: alertManager,
      };
    },
    [pushToast, recordEvent],
  );

  const claimReward = useCallback(
    async (partyId: string, points: number, _gameName = 'spice-tap'): Promise<RewardClaimResult> => {
      const maxCap = 100;
      const already = rewardLedger[partyId] ?? 0;
      const remaining = Math.max(0, maxCap - already);
      const awarded = Math.min(points, remaining);
      setRewardLedger((prev) => ({ ...prev, [partyId]: already + awarded }));
      return {
        id: uid('rw'),
        party_id: partyId,
        points_awarded: awarded,
        total_awarded_for_party: already + awarded,
        max_reward_per_party: maxCap,
        capped: awarded < points,
      };
    },
    [rewardLedger],
  );

  const runRushSim = useCallback(
    async (opts?: {
      duration_minutes?: number;
      arrival_rate_per_hour?: number;
      seed?: number;
      kitchen_overload_threshold?: number;
    }) => {
      const res = generateLocalRushSim(
        opts?.duration_minutes ?? 120,
        opts?.arrival_rate_per_hour ?? 16,
        opts?.seed ?? 42,
        opts?.kitchen_overload_threshold ?? 80,
      );
      recordEvent('sim.completed', { delta: res.delta, simulated: true });
      return res;
    },
    [recordEvent],
  );

  const refreshState = useCallback(async () => {
    setState((prev) => ({ ...prev, kitchen_load: recalcKitchenLoad(prev.tickets) }));
  }, []);

  const resetDemo = useCallback(() => {
    setState(createInitialVenueState());
    setEvents([]);
    setRewardLedger({});
    pushToast('Demo state reset to initial snapshot', 'info');
  }, [pushToast]);

  const value = useMemo<DineYatraContextValue>(
    () => ({
      state,
      menu,
      mode: 'mock',
      wsConnected: false,
      events,
      toasts,
      lastReadySignalAt,
      activeGuestPartyId,
      setActiveGuestPartyId,
      placeOrder,
      advanceTicketStatus,
      addParty,
      seatParty,
      replanWaiting,
      releaseTable,
      callWaiter,
      submitFeedback,
      claimReward,
      runRushSim,
      refreshState,
      resetDemo,
      dismissToast,
    }),
    [
      state,
      menu,
      events,
      toasts,
      lastReadySignalAt,
      activeGuestPartyId,
      placeOrder,
      advanceTicketStatus,
      addParty,
      seatParty,
      replanWaiting,
      releaseTable,
      callWaiter,
      submitFeedback,
      claimReward,
      runRushSim,
      refreshState,
      resetDemo,
      dismissToast,
    ],
  );

  return <DineYatraContext.Provider value={value}>{children}</DineYatraContext.Provider>;
};

export function useDineYatra(): DineYatraContextValue {
  const ctx = useContext(DineYatraContext);
  if (!ctx) throw new Error('useDineYatra must be used within DineYatraProvider');
  return ctx;
}
