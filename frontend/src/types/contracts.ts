export type TicketStatus = 'NEW' | 'COOKING' | 'READY' | 'SERVED' | 'CANCELLED';

export type TableStatus =
  | 'FREE'
  | 'RESERVED'
  | 'OCCUPIED'
  | 'MERGED_FREE'
  | 'MERGED_OCCUPIED'
  | 'CLEANING';

export type PartyStatus = 'WAITING' | 'ASSIGNED' | 'SEATED' | 'DINING' | 'NO_SHOW' | 'COMPLETED';

export type LoadLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'OVERLOAD';

export type RoleRoom = 'host' | 'kds' | 'owner' | `guest:${string}`;

export interface EventEnvelope<T = Record<string, unknown>> {
  event: string;
  version: string;
  ts: string;
  venue_id: string;
  payload: T;
}

export interface VenueInfo {
  id: string;
  code: string;
  name: string;
  wifi_ssid: string;
  wifi_password: string | null;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price_inr: number;
  prep_sec: number;
  station_id: string;
  station_name: string;
}

export interface StationLoad {
  station_id: string;
  station_name: string;
  open_tickets: number;
  max_concurrent: number;
  utilization: number;
  avg_prep_sec: number;
}

export interface KitchenLoad {
  overall_score: number;
  level: LoadLevel;
  bottleneck_station: string | null;
  stations: StationLoad[];
}

export interface DiningTable {
  id: string;
  zone_id: string;
  zone_name: string;
  code: string;
  seats: number;
  x: number;
  y: number;
  wheelchair_ok: boolean;
  is_quiet: boolean;
  adjacent_group: string | null;
  status: TableStatus | string;
  merge_group_id: string | null;
}

export interface Party {
  id: string;
  name: string;
  size: number;
  needs_wheelchair: boolean;
  prefers_quiet: boolean;
  is_reservation: boolean;
  noshow_score: number;
  noshow_simulated: boolean;
  grace_expires_at: string | null;
  status: PartyStatus | string;
  eta_min: number | null;
  eta_max: number | null;
  arrival_at: string;
}

export interface Ticket {
  id: string;
  order_id: string;
  party_id: string | null;
  station_id: string;
  station_name: string;
  table_code: string | null;
  summary: string;
  item_count: number;
  status: TicketStatus;
  created_at: string;
  cooking_at: string | null;
  ready_at: string | null;
}

export interface AlertItem {
  id: string;
  event_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface VenueState {
  venue: VenueInfo;
  kitchen_load: KitchenLoad;
  tables: DiningTable[];
  parties: Party[];
  tickets: Ticket[];
  alerts: AlertItem[];
}

export interface OrderItemInput {
  menu_item_id: string;
  quantity: number;
}

export interface CreateOrderInput {
  party_id?: string | null;
  table_code?: string | null;
  items: OrderItemInput[];
}

export interface CreatePartyInput {
  name: string;
  size: number;
  needs_wheelchair: boolean;
  prefers_quiet: boolean;
  is_reservation: boolean;
}

export interface ServiceCallInput {
  party_id?: string | null;
  table_code: string;
  reason: string;
}

export interface FeedbackInput {
  party_id?: string | null;
  stars: number;
  comment: string;
}

export interface FeedbackResult {
  id: string;
  stars: number;
  google_review_url: string;
  google_link_shown: boolean;
  manager_alerted: boolean;
}

export interface RewardClaimResult {
  id: string;
  party_id: string;
  points_awarded: number;
  total_awarded_for_party: number;
  max_reward_per_party: number;
  capped: boolean;
}

export interface RushPolicyTimelinePoint {
  minute: number;
  load_pct: number;
  utilization_pct: number;
}

export interface RushPolicyResult {
  policy: 'first_fit' | 'dineyatra';
  parties_seated: number;
  unseated_at_end: number;
  merged_pairs: number;
  wasted_seats: number;
  avg_wait_min: number;
  p95_wait_min: number;
  peak_load_pct: number;
  overload_intervals: number;
  timeline: RushPolicyTimelinePoint[];
}

export interface RushSimResult {
  simulated: true;
  note: string;
  params: {
    duration_minutes: number;
    arrival_rate_per_hour: number;
    seed: number;
    runs?: number;
    total_arrivals: number;
    kitchen_overload_threshold: number;
  };
  first_fit: RushPolicyResult;
  dineyatra: RushPolicyResult;
  delta: {
    parties_seated: number;
    wasted_seats: number;
    avg_wait_min: number;
    p95_wait_min: number;
    peak_load_pct: number;
    overload_intervals: number;
  };
  multi_seed_summary?: {
    runs: number;
    first_fit: {
      mean_parties_seated: number;
      mean_unseated_at_end: number;
      mean_wasted_seats: number;
      mean_avg_wait_min: number;
      mean_p95_wait_min: number;
      mean_peak_load_pct: number;
      mean_overload_intervals: number;
    };
    dineyatra: {
      mean_parties_seated: number;
      mean_unseated_at_end: number;
      mean_wasted_seats: number;
      mean_avg_wait_min: number;
      mean_p95_wait_min: number;
      mean_peak_load_pct: number;
      mean_overload_intervals: number;
    };
    delta_mean_parties_seated: number;
    delta_mean_peak_load_pct: number;
  };
}

export interface NoShowMlStatus {
  model: string;
  trained: boolean;
  sample_count: number;
  holdout_accuracy: number;
  simulated: true;
  note: string;
}

export interface AutoReplanStatus {
  auto_replan_enabled: boolean;
  auto_replan_interval_sec: number;
  workers_running?: boolean;
  last_run_at?: string | null;
}

export interface BackendMetrics {
  ws_connected_clients: number;
  event_bus_mode: string;
  counters?: Record<string, number>;
  avg_request_ms?: number;
  avg_cpsat_solve_ms?: number;
  cpsat_samples?: number;
  [key: string]: unknown;
}
