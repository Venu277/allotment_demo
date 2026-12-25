import type {
  AutoReplanStatus,
  BackendMetrics,
  CreateOrderInput,
  CreatePartyInput,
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

export const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8000';

export const WS_BASE_URL =
  (import.meta.env.VITE_WS_URL as string | undefined)?.replace(/\/$/, '') ||
  API_BASE_URL.replace(/^http/, 'ws');

// Never bake privileged API keys into Vite build-time env vars (VITE_* is public in JS bundles).
// Staff tablets supply a key at runtime into memory/sessionStorage only.
let inMemoryApiKey = '';

export function setSessionApiKey(key: string): void {
  inMemoryApiKey = key.trim();
  try {
    if (inMemoryApiKey) {
      window.sessionStorage.setItem('dy_staff_key', inMemoryApiKey);
    } else {
      window.sessionStorage.removeItem('dy_staff_key');
    }
  } catch {
    // sessionStorage unavailable
  }
}

export function getSessionApiKey(): string {
  if (inMemoryApiKey) return inMemoryApiKey;
  try {
    const saved = window.sessionStorage.getItem('dy_staff_key')?.trim() || '';
    inMemoryApiKey = saved;
    return saved;
  } catch {
    return '';
  }
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {};
    if (init?.body) {
      headers['Content-Type'] = 'application/json';
    }
    const sessionKey = getSessionApiKey();
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...(sessionKey ? { 'X-API-Key': sessionKey } : {}),
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export const api = {
  health: () => request<{ status: string; db: string; bus: string; venue_code: string }>('/health', undefined, 2500),
  getMetrics: () => request<BackendMetrics>('/metrics', undefined, 3000),
  getVenueState: () => request<VenueState>('/venue/state'),
  getMenu: () => request<MenuItem[]>('/menu'),
  getTickets: (status?: TicketStatus) =>
    request<Ticket[]>(status ? `/tickets?status=${encodeURIComponent(status)}` : '/tickets'),
  createOrder: (input: CreateOrderInput, idempotencyKey?: string) =>
    request<{ order_id: string; tickets: Ticket[] }>('/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() },
      body: JSON.stringify(input),
    }),
  updateTicketStatus: (ticketId: string, status: TicketStatus) =>
    request<{ ticket: Ticket; kitchen_load: KitchenLoad }>(`/tickets/${encodeURIComponent(ticketId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getParties: () => request<Party[]>('/parties'),
  createParty: (input: CreatePartyInput) =>
    request<Party>('/parties', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  seatParty: (partyId: string, strategy: 'rule_2plus2' | 'cpsat' = 'rule_2plus2') =>
    request<{ party_id: string; table_codes: string[]; merged: boolean; strategy: string }>(
      `/parties/${encodeURIComponent(partyId)}/seat`,
      {
        method: 'POST',
        body: JSON.stringify({ strategy }),
      },
    ),
  deletePartyData: (partyId: string) =>
    request<{
      party_id: string;
      status: string;
      anonymized: boolean;
      deleted: { feedback: number; rewards: number; service_calls: number };
    }>(`/parties/${encodeURIComponent(partyId)}/data`, {
      method: 'DELETE',
    }),
  releaseTable: (tableId: string, requireCleaning = false) =>
    request<{ released_table_codes: string[]; split: boolean; status?: string }>(
      `/tables/${encodeURIComponent(tableId)}/release${requireCleaning ? '?require_cleaning=true' : ''}`,
      { method: 'POST' },
    ),
  markTableClean: (tableId: string) =>
    request<{ table_code: string; status: string }>(
      `/tables/${encodeURIComponent(tableId)}/mark-clean`,
      { method: 'POST' },
    ),
  replanWaiting: () =>
    request<{ assigned: unknown[]; unassigned_count: number; strategy: string; solver_status?: string; solve_time_ms?: number }>(
      '/optimize/replan',
      { method: 'POST' },
    ),
  getAutoReplan: () => request<AutoReplanStatus>('/optimize/auto'),
  setAutoReplan: (enabled: boolean, intervalSec = 30) =>
    request<AutoReplanStatus>('/optimize/auto', {
      method: 'POST',
      body: JSON.stringify({ enabled, interval_sec: intervalSec }),
    }),
  sweepReservations: () => request<Record<string, unknown>>('/reservations/sweep', { method: 'POST' }),
  demoReset: () => request<{ status: string; venue_code: string }>('/demo/reset', { method: 'POST' }),
  demoSeedRush: () =>
    request<{ status: string; orders_created: number; parties_created: Array<{ id: string; name: string; size: number; noshow_score: number }> }>(
      '/demo/seed-rush',
      { method: 'POST' },
      12000,
    ),
  getNoShowStatus: () => request<NoShowMlStatus>('/ml/noshow/status'),
  runRushSim: (payload: {
    duration_minutes?: number;
    arrival_rate_per_hour?: number;
    seed?: number;
    kitchen_overload_threshold?: number;
    runs?: number;
  }) =>
    request<RushSimResult>(
      '/sim/rush',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      20000,
    ),
  createServiceCall: (input: ServiceCallInput) =>
    request<{ id: string; table_code: string; reason: string }>('/service-calls', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  submitFeedback: (input: FeedbackInput) =>
    request<FeedbackResult>('/feedback', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  claimReward: (input: { party_id: string; game_name?: string; requested_points: number }) =>
    request<RewardClaimResult>('/rewards/claim', {
      method: 'POST',
      body: JSON.stringify({ game_name: 'spice-tap', ...input }),
    }),
  createWsTicket: (role: string) =>
    request<{ ticket: string; role: string; expires_in_sec: number }>('/ws/ticket', {
      method: 'POST',
      body: JSON.stringify({ role }),
    }),
  trackEvent: (name: string) =>
    request<{ status: string; event: string }>('/analytics/event', {
      method: 'POST',
      body: JSON.stringify({ event: name }),
    }),
};
