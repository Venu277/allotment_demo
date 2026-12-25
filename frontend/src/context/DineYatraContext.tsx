import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_MENU, STATION_META, createInitialVenueState, generateLocalRushSim } from '../data/mockData';
import { api } from '../lib/api';
import { DineYatraWS } from '../lib/ws';
import type {
  AlertItem,
  AutoReplanStatus,
  BackendMetrics,
  CreateOrderInput,
  CreatePartyInput,
  DiningTable,
  EventEnvelope,
  FeedbackInput,
  FeedbackResult,
  KitchenLoad,
  MenuItem,
  NoShowMlStatus,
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
  autoReplan: AutoReplanStatus | null;
  noShowStatus: NoShowMlStatus | null;
  backendMetrics: BackendMetrics | null;
  setActiveGuestPartyId: (partyId: string) => void;
  placeOrder: (input: CreateOrderInput) => Promise<{ order_id: string; tickets_created: number }>;
  advanceTicketStatus: (ticketId: string, nextStatus: TicketStatus) => Promise<void>;
  addParty: (input: CreatePartyInput) => Promise<Party>;
  seatParty: (partyId: string, strategy?: 'rule_2plus2' | 'cpsat') => Promise<{ table_codes: string[]; merged: boolean }>;
  replanWaiting: () => Promise<{ assigned_count: number }>;
  toggleAutoReplan: () => Promise<void>;
  releaseTable: (tableId: string) => Promise<void>;
  callWaiter: (input: ServiceCallInput) => Promise<void>;
  submitFeedback: (input: FeedbackInput) => Promise<FeedbackResult>;
  claimReward: (partyId: string, points: number, gameName?: string) => Promise<RewardClaimResult>;
  runRushSim: (opts?: {
    duration_minutes?: number;
    arrival_rate_per_hour?: number;
    seed?: number;
    kitchen_overload_threshold?: number;
    runs?: number;
  }) => Promise<RushSimResult>;
  seedRush: () => Promise<void>;
  refreshState: () => Promise<void>;
  tryConnectLive: () => Promise<boolean>;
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
  const [menu, setMenu] = useState<MenuItem[]>(INITIAL_MENU);
  const [mode, setMode] = useState<ConnectionMode>('mock');
  const [wsConnected, setWsConnected] = useState(false);
  const [events, setEvents] = useState<EventEnvelope[]>([]);
  const [toasts, setToasts] = useState<ToastNote[]>([]);
  const [lastReadySignalAt, setLastReadySignalAt] = useState<number | null>(null);
  const [activeGuestPartyId, setActiveGuestPartyId] = useState<string>('p_arjun');
  const [rewardLedger, setRewardLedger] = useState<Record<string, number>>({});
  const [autoReplan, setAutoReplan] = useState<AutoReplanStatus | null>(null);
  const [noShowStatus, setNoShowStatus] = useState<NoShowMlStatus | null>(null);
  const [backendMetrics, setBackendMetrics] = useState<BackendMetrics | null>(null);
  const wsRef = useRef<DineYatraWS | null>(null);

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

  const recordEvent = useCallback((event: string, payload: Record<string, unknown>, incoming?: EventEnvelope) => {
    const envelope: EventEnvelope = incoming ?? {
      event,
      version: '1',
      ts: new Date().toISOString(),
      venue_id: 'v_demo',
      payload,
    };
    setEvents((prev) => [envelope, ...prev].slice(0, 50));
  }, []);

  const refreshState = useCallback(async () => {
    if (mode === 'live') {
      try {
        const snapshot = await api.getVenueState();
        setState(snapshot);
        if (snapshot.parties.length > 0) {
          setActiveGuestPartyId((curr) =>
            snapshot.parties.some((p) => p.id === curr) ? curr : snapshot.parties[0].id,
          );
        }
      } catch {
        // leave current snapshot intact on transient error
      }
      return;
    }
    setState((prev) => ({ ...prev, kitchen_load: recalcKitchenLoad(prev.tickets) }));
  }, [mode]);

  const connectLiveWs = useCallback(() => {
    wsRef.current?.disconnect();
    const client = new DineYatraWS({
      role: 'host',
      onStatusChange: (connected) => setWsConnected(connected),
      onEvent: (envelope) => {
        recordEvent(envelope.event, envelope.payload, envelope);
        if (envelope.event === 'ticket.ready') {
          setLastReadySignalAt(Date.now());
          pushToast('Dish ready · guest mini-game paused', 'ok');
        } else if (envelope.event === 'waiter.called') {
          const tbl = String(envelope.payload.table_code ?? '');
          pushToast(`Waiter called${tbl ? ` at ${tbl}` : ''}`, 'warn');
        } else if (envelope.event === 'review.low_rating') {
          pushToast(`Manager alert: ${String(envelope.payload.stars ?? '')}★ review`, 'warn');
        } else if (envelope.event === 'table.merged') {
          pushToast('Adjacent 2+2 tables merged', 'ok');
        }
        // Keep snapshot strictly synchronized on every domain event
        void api
          .getVenueState()
          .then((snap) => setState(snap))
          .catch(() => {});
      },
    });
    wsRef.current = client;
    client.connect();
  }, [pushToast, recordEvent]);

  const loadLiveExtras = useCallback(async () => {
    try {
      const [ar, ml, mt] = await Promise.all([
        api.getAutoReplan().catch(() => null),
        api.getNoShowStatus().catch(() => null),
        api.getMetrics().catch(() => null),
      ]);
      if (ar) setAutoReplan(ar);
      if (ml) setNoShowStatus(ml);
      if (mt) setBackendMetrics(mt);
    } catch {
      // optional telemetry
    }
  }, []);

  const tryConnectLive = useCallback(async (): Promise<boolean> => {
    try {
      await api.health();
      const [snapshot, liveMenu] = await Promise.all([api.getVenueState(), api.getMenu()]);
      setState(snapshot);
      if (liveMenu.length > 0) setMenu(liveMenu);
      if (snapshot.parties.length > 0) setActiveGuestPartyId(snapshot.parties[0].id);
      setMode('live');
      connectLiveWs();
      void loadLiveExtras();
      pushToast('Connected to live FastAPI + WebSocket backend', 'ok');
      return true;
    } catch {
      setMode('mock');
      setWsConnected(false);
      return false;
    }
  }, [connectLiveWs, loadLiveExtras, pushToast]);

  // Auto-detect live backend once on mount; fallback gracefully to local Demo Sim
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await api.health();
        if (!active) return;
        const [snapshot, liveMenu] = await Promise.all([api.getVenueState(), api.getMenu()]);
        if (!active) return;
        setState(snapshot);
        if (liveMenu.length > 0) setMenu(liveMenu);
        if (snapshot.parties.length > 0) setActiveGuestPartyId(snapshot.parties[0].id);
        setMode('live');
        connectLiveWs();
        void loadLiveExtras();
      } catch {
        // Backend offline -> stay in clean local simulation mode with zero error spam
      }
    })();
    return () => {
      active = false;
      wsRef.current?.disconnect();
    };
  }, [connectLiveWs, loadLiveExtras]);

  const placeOrder = useCallback(
    async (input: CreateOrderInput) => {
      if (mode === 'live') {
        const res = await api.createOrder(input, uid('idem'));
        const snap = await api.getVenueState();
        setState(snap);
        void loadLiveExtras();
        pushToast(`Order sent · ${res.tickets?.length ?? 1} kitchen ticket(s)`, 'ok');
        return { order_id: res.order_id, tickets_created: res.tickets?.length ?? 1 };
      }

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
    [activeGuestPartyId, menu, mode, pushToast, recordEvent],
  );

  const advanceTicketStatus = useCallback(
    async (ticketId: string, nextStatus: TicketStatus) => {
      if (mode === 'live') {
        await api.updateTicketStatus(ticketId, nextStatus);
        const snap = await api.getVenueState();
        setState(snap);
        if (nextStatus === 'READY') setLastReadySignalAt(Date.now());
        return;
      }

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
    [mode, pushToast, recordEvent],
  );

  const addParty = useCallback(
    async (input: CreatePartyInput): Promise<Party> => {
      if (mode === 'live') {
        const party = await api.createParty(input);
        const snap = await api.getVenueState();
        setState(snap);
        pushToast(`Added ${party.name} (party of ${party.size})`, 'info');
        return party;
      }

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
    [mode, pushToast, recordEvent, state.kitchen_load.overall_score],
  );

  const findBestTables = (tables: DiningTable[], party: Party): DiningTable[] | null => {
    const free = tables.filter((t) => t.status === 'FREE');
    const candidates: Array<{ score: number; tables: DiningTable[] }> = [];

    free.forEach((t) => {
      if (t.seats < party.size) return;
      if (party.needs_wheelchair && !t.wheelchair_ok) return;
      if (party.prefers_quiet && !t.is_quiet) return;
      candidates.push({ score: (t.seats - party.size) * 15, tables: [t] });
    });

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
      if (mode === 'live') {
        const res = await api.seatParty(partyId, strategy);
        const snap = await api.getVenueState();
        setState(snap);
        pushToast(
          res.merged
            ? `Merged ${res.table_codes.join(' + ')} (2+2)`
            : `Seated at ${res.table_codes.join(', ')}`,
          'ok',
        );
        return { table_codes: res.table_codes, merged: res.merged };
      }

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
      pushToast(merged ? `Merged ${codes.join(' + ')} for ${party.name}` : `Seated ${party.name} at ${codes[0]}`, 'ok');
      return { table_codes: codes, merged };
    },
    [mode, pushToast, recordEvent, state.parties, state.tables],
  );

  const replanWaiting = useCallback(async () => {
    if (mode === 'live') {
      const res = await api.replanWaiting();
      const snap = await api.getVenueState();
      setState(snap);
      pushToast(`CP-SAT replanned ${res.assigned.length} party(s)`, 'ok');
      return { assigned_count: res.assigned.length };
    }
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
  }, [mode, pushToast, seatParty, state.parties]);

  const releaseTable = useCallback(
    async (tableId: string) => {
      const target = state.tables.find((t) => t.id === tableId);
      if (mode === 'live') {
        if (target?.status === 'CLEANING') {
          const cleaned = await api.markTableClean(tableId);
          const snap = await api.getVenueState();
          setState(snap);
          pushToast(`Marked ${cleaned.table_code} clean & FREE`, 'ok');
          return;
        }
        const res = await api.releaseTable(tableId);
        const snap = await api.getVenueState();
        setState(snap);
        pushToast(res.split ? `Split & released ${res.released_table_codes.join(' + ')}` : `Released ${res.released_table_codes.join(', ')}`, 'info');
        return;
      }
      if (!target || target.status === 'FREE') return;
      const wasMerged = Boolean(target.merge_group_id);
      const releaseIds = new Set(
        wasMerged ? state.tables.filter((t) => t.merge_group_id === target.merge_group_id).map((t) => t.id) : [target.id],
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
    [mode, pushToast, recordEvent, state.tables],
  );

  const callWaiter = useCallback(
    async (input: ServiceCallInput) => {
      if (mode === 'live') {
        await api.createServiceCall(input);
        const snap = await api.getVenueState();
        setState(snap);
        pushToast(`Waiter notified for ${input.table_code}`, 'ok');
        return;
      }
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
    [mode, pushToast, recordEvent],
  );

  const submitFeedback = useCallback(
    async (input: FeedbackInput): Promise<FeedbackResult> => {
      if (mode === 'live') {
        const res = await api.submitFeedback(input);
        const snap = await api.getVenueState();
        setState(snap);
        pushToast(res.manager_alerted ? 'Thank you — our manager has been alerted.' : 'Thank you for your feedback!', res.manager_alerted ? 'warn' : 'ok');
        return res;
      }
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
      pushToast(alertManager ? 'Thank you — our manager has been alerted.' : 'Thank you for your feedback!', alertManager ? 'warn' : 'ok');
      return {
        id: uid('fb'),
        stars: input.stars,
        google_review_url: 'https://g.page/r/dineyatra-demo/review',
        google_link_shown: true,
        manager_alerted: alertManager,
      };
    },
    [mode, pushToast, recordEvent],
  );

  const claimReward = useCallback(
    async (partyId: string, points: number, gameName = 'spice-tap'): Promise<RewardClaimResult> => {
      if (mode === 'live') {
        return api.claimReward({ party_id: partyId, requested_points: points, game_name: gameName });
      }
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
    [mode, rewardLedger],
  );

  const toggleAutoReplan = useCallback(async () => {
    if (mode !== 'live') {
      pushToast('Auto-Replan worker runs on live FastAPI backend', 'info');
      return;
    }
    const nextEnabled = !(autoReplan?.auto_replan_enabled ?? false);
    const updated = await api.setAutoReplan(nextEnabled, autoReplan?.auto_replan_interval_sec ?? 30);
    setAutoReplan(updated);
    pushToast(updated.auto_replan_enabled ? 'Autonomous CP-SAT replan enabled' : 'Autonomous CP-SAT replan paused', 'ok');
  }, [autoReplan, mode, pushToast]);

  const seedRush = useCallback(async () => {
    if (mode === 'live') {
      const res = await api.demoSeedRush();
      const snap = await api.getVenueState();
      setState(snap);
      void loadLiveExtras();
      pushToast(`Rush seeded · ${res.orders_created} orders & ${res.parties_created.length} parties`, 'ok');
      return;
    }
    await addParty({ name: 'Rohan Family', size: 4, needs_wheelchair: true, prefers_quiet: false, is_reservation: false });
    await addParty({ name: 'Priya Group', size: 4, needs_wheelchair: false, prefers_quiet: true, is_reservation: false });
    await placeOrder({ table_code: 'T2', items: [{ menu_item_id: 'm_paneer', quantity: 2 }, { menu_item_id: 'm_butter', quantity: 2 }] });
    pushToast('Demo rush injected locally', 'ok');
  }, [addParty, loadLiveExtras, mode, placeOrder, pushToast]);

  const runRushSim = useCallback(
    async (opts?: {
      duration_minutes?: number;
      arrival_rate_per_hour?: number;
      seed?: number;
      kitchen_overload_threshold?: number;
      runs?: number;
    }) => {
      if (mode === 'live') {
        try {
          const res = await api.runRushSim(opts ?? {});
          void loadLiveExtras();
          return res;
        } catch {
          // fallback if SimPy endpoint busy/unavailable
        }
      }
      const res = generateLocalRushSim(
        opts?.duration_minutes ?? 120,
        opts?.arrival_rate_per_hour ?? 16,
        opts?.seed ?? 42,
        opts?.kitchen_overload_threshold ?? 80,
      );
      recordEvent('sim.completed', { delta: res.delta, simulated: true });
      return res;
    },
    [loadLiveExtras, mode, recordEvent],
  );

  const resetDemo = useCallback(() => {
    if (mode === 'live') {
      void api
        .demoReset()
        .then(() => api.getVenueState())
        .then((snap) => {
          setState(snap);
          setEvents([]);
          void loadLiveExtras();
          pushToast('Backend database reset & freshly seeded', 'info');
        })
        .catch(() => pushToast('Could not reset backend right now', 'warn'));
      return;
    }
    setState(createInitialVenueState());
    setEvents([]);
    setRewardLedger({});
    pushToast('Demo state reset to initial snapshot', 'info');
  }, [loadLiveExtras, mode, pushToast]);

  const value = useMemo<DineYatraContextValue>(
    () => ({
      state,
      menu,
      mode,
      wsConnected,
      events,
      toasts,
      lastReadySignalAt,
      activeGuestPartyId,
      autoReplan,
      noShowStatus,
      backendMetrics,
      setActiveGuestPartyId,
      placeOrder,
      advanceTicketStatus,
      addParty,
      seatParty,
      replanWaiting,
      toggleAutoReplan,
      releaseTable,
      callWaiter,
      submitFeedback,
      claimReward,
      runRushSim,
      seedRush,
      refreshState,
      tryConnectLive,
      resetDemo,
      dismissToast,
    }),
    [
      state,
      menu,
      mode,
      wsConnected,
      events,
      toasts,
      lastReadySignalAt,
      activeGuestPartyId,
      autoReplan,
      noShowStatus,
      backendMetrics,
      placeOrder,
      advanceTicketStatus,
      addParty,
      seatParty,
      replanWaiting,
      toggleAutoReplan,
      releaseTable,
      callWaiter,
      submitFeedback,
      claimReward,
      runRushSim,
      seedRush,
      refreshState,
      tryConnectLive,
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
