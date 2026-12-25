import type {
  CreateOrderInput,
  CreatePartyInput,
  FeedbackInput,
  FeedbackResult,
  MenuItem,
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

async function request<T>(path: string, init?: RequestInit, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {};
    if (init?.body) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...headers,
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
  getVenueState: () => request<VenueState>('/venue/state'),
  getMenu: () => request<MenuItem[]>('/menu'),
  getTickets: (status?: TicketStatus) =>
    request<Ticket[]>(status ? `/tickets?status=${encodeURIComponent(status)}` : '/tickets'),
  createOrder: (input: CreateOrderInput) =>
    request<{ order_id: string; tickets: Ticket[] }>('/orders', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateTicketStatus: (ticketId: string, status: TicketStatus) =>
    request<Ticket>(`/tickets/${encodeURIComponent(ticketId)}/status`, {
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
  releaseTable: (tableId: string) =>
    request<{ released_table_codes: string[]; split: boolean }>(
      `/tables/${encodeURIComponent(tableId)}/release`,
      { method: 'POST' },
    ),
  replanWaiting: () =>
    request<{ assigned: unknown[]; unassigned_count: number; strategy: string }>('/optimize/replan', {
      method: 'POST',
    }),
  runRushSim: (payload: {
    duration_minutes?: number;
    arrival_rate_per_hour?: number;
    seed?: number;
    kitchen_overload_threshold?: number;
  }) =>
    request<RushSimResult>(
      '/sim/rush',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      15000,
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
};
