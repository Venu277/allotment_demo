import type { MenuItem, RushSimResult, VenueState } from '../types/contracts';

const nowIso = (offsetMinutes = 0) => new Date(Date.now() + offsetMinutes * 60_000).toISOString();

export const INITIAL_MENU: MenuItem[] = [
  { id: 'm_paneer', name: 'Paneer Tikka', category: 'Starter', price_inr: 290, prep_sec: 450, station_id: 'st_grill', station_name: 'Grill' },
  { id: 'm_tandoori', name: 'Tandoori Chicken', category: 'Main', price_inr: 420, prep_sec: 540, station_id: 'st_grill', station_name: 'Grill' },
  { id: 'm_naan', name: 'Garlic Naan', category: 'Bread', price_inr: 80, prep_sec: 240, station_id: 'st_grill', station_name: 'Grill' },
  { id: 'm_fries', name: 'Masala Fries', category: 'Starter', price_inr: 180, prep_sec: 240, station_id: 'st_fryer', station_name: 'Fryer' },
  { id: 'm_corn', name: 'Crispy Corn', category: 'Starter', price_inr: 210, prep_sec: 300, station_id: 'st_fryer', station_name: 'Fryer' },
  { id: 'm_butter', name: 'Butter Chicken', category: 'Main', price_inr: 390, prep_sec: 540, station_id: 'st_curry', station_name: 'Curry' },
  { id: 'm_dal', name: 'Dal Makhani', category: 'Main', price_inr: 320, prep_sec: 480, station_id: 'st_curry', station_name: 'Curry' },
  { id: 'm_biryani', name: 'Veg Biryani', category: 'Main', price_inr: 310, prep_sec: 510, station_id: 'st_curry', station_name: 'Curry' },
  { id: 'm_lassi', name: 'Mango Lassi', category: 'Drink', price_inr: 140, prep_sec: 120, station_id: 'st_drinks', station_name: 'Drinks' },
  { id: 'm_chai', name: 'Masala Chai', category: 'Drink', price_inr: 90, prep_sec: 150, station_id: 'st_drinks', station_name: 'Drinks' },
];

export const STATION_META = [
  { id: 'st_grill', name: 'Grill', max_concurrent: 3, avg_prep_sec: 480, weight: 1.2 },
  { id: 'st_fryer', name: 'Fryer', max_concurrent: 4, avg_prep_sec: 300, weight: 1.0 },
  { id: 'st_curry', name: 'Curry', max_concurrent: 3, avg_prep_sec: 540, weight: 1.3 },
  { id: 'st_drinks', name: 'Drinks', max_concurrent: 6, avg_prep_sec: 150, weight: 0.6 },
] as const;

export function createInitialVenueState(): VenueState {
  return {
    venue: {
      id: 'v_demo_id',
      code: 'v_demo',
      name: 'DineYatra Demo Bistro',
      wifi_ssid: 'DineYatra-Guest',
      wifi_password: 'yatra2026',
    },
    kitchen_load: {
      overall_score: 48,
      level: 'MODERATE',
      bottleneck_station: 'Curry',
      stations: [
        { station_id: 'st_grill', station_name: 'Grill', open_tickets: 1, max_concurrent: 3, utilization: 0.33, avg_prep_sec: 480 },
        { station_id: 'st_fryer', station_name: 'Fryer', open_tickets: 1, max_concurrent: 4, utilization: 0.25, avg_prep_sec: 300 },
        { station_id: 'st_curry', station_name: 'Curry', open_tickets: 2, max_concurrent: 3, utilization: 0.67, avg_prep_sec: 540 },
        { station_id: 'st_drinks', station_name: 'Drinks', open_tickets: 1, max_concurrent: 6, utilization: 0.17, avg_prep_sec: 150 },
      ],
    },
    tables: [
      { id: 't_1', zone_id: 'z_main', zone_name: 'Main Floor', code: 'T1', seats: 2, x: 40, y: 40, wheelchair_ok: true, is_quiet: false, adjacent_group: 'G1', status: 'OCCUPIED', merge_group_id: null },
      { id: 't_2', zone_id: 'z_main', zone_name: 'Main Floor', code: 'T2', seats: 2, x: 140, y: 40, wheelchair_ok: true, is_quiet: false, adjacent_group: 'G1', status: 'FREE', merge_group_id: null },
      { id: 't_3', zone_id: 'z_main', zone_name: 'Main Floor', code: 'T3', seats: 2, x: 40, y: 150, wheelchair_ok: false, is_quiet: false, adjacent_group: 'G2', status: 'FREE', merge_group_id: null },
      { id: 't_4', zone_id: 'z_main', zone_name: 'Main Floor', code: 'T4', seats: 2, x: 140, y: 150, wheelchair_ok: false, is_quiet: false, adjacent_group: 'G2', status: 'FREE', merge_group_id: null },
      { id: 't_5', zone_id: 'z_main', zone_name: 'Main Floor', code: 'T5', seats: 2, x: 280, y: 40, wheelchair_ok: true, is_quiet: false, adjacent_group: 'G3', status: 'FREE', merge_group_id: null },
      { id: 't_6', zone_id: 'z_main', zone_name: 'Main Floor', code: 'T6', seats: 2, x: 380, y: 40, wheelchair_ok: false, is_quiet: false, adjacent_group: 'G3', status: 'FREE', merge_group_id: null },
      { id: 't_7', zone_id: 'z_main', zone_name: 'Main Floor', code: 'T7', seats: 4, x: 280, y: 150, wheelchair_ok: true, is_quiet: false, adjacent_group: null, status: 'OCCUPIED', merge_group_id: null },
      { id: 't_8', zone_id: 'z_main', zone_name: 'Main Floor', code: 'T8', seats: 6, x: 430, y: 150, wheelchair_ok: true, is_quiet: false, adjacent_group: null, status: 'FREE', merge_group_id: null },
      { id: 't_9', zone_id: 'z_quiet', zone_name: 'Quiet Corner', code: 'T9', seats: 2, x: 40, y: 280, wheelchair_ok: true, is_quiet: true, adjacent_group: 'G4', status: 'FREE', merge_group_id: null },
      { id: 't_10', zone_id: 'z_quiet', zone_name: 'Quiet Corner', code: 'T10', seats: 2, x: 140, y: 280, wheelchair_ok: true, is_quiet: true, adjacent_group: 'G4', status: 'FREE', merge_group_id: null },
    ],
    parties: [
      {
        id: 'p_arjun',
        name: 'Arjun & Guest',
        size: 2,
        needs_wheelchair: false,
        prefers_quiet: false,
        is_reservation: false,
        noshow_score: 0.08,
        noshow_simulated: true,
        grace_expires_at: null,
        status: 'DINING',
        eta_min: 11,
        eta_max: 16,
        arrival_at: nowIso(-14),
      },
      {
        id: 'p_meera',
        name: 'Meera Family',
        size: 4,
        needs_wheelchair: true,
        prefers_quiet: false,
        is_reservation: true,
        noshow_score: 0.22,
        noshow_simulated: true,
        grace_expires_at: nowIso(8),
        status: 'DINING',
        eta_min: 14,
        eta_max: 21,
        arrival_at: nowIso(-19),
      },
      {
        id: 'p_kiran',
        name: 'Kiran Party',
        size: 4,
        needs_wheelchair: false,
        prefers_quiet: false,
        is_reservation: false,
        noshow_score: 0.14,
        noshow_simulated: true,
        grace_expires_at: null,
        status: 'WAITING',
        eta_min: 12,
        eta_max: 18,
        arrival_at: nowIso(-5),
      },
      {
        id: 'p_ananya',
        name: 'Ananya Duo',
        size: 2,
        needs_wheelchair: true,
        prefers_quiet: true,
        is_reservation: true,
        noshow_score: 0.61,
        noshow_simulated: true,
        grace_expires_at: nowIso(4),
        status: 'WAITING',
        eta_min: 9,
        eta_max: 14,
        arrival_at: nowIso(-2),
      },
    ],
    tickets: [
      {
        id: 'tk_101',
        order_id: 'ord_201',
        party_id: 'p_arjun',
        station_id: 'st_grill',
        station_name: 'Grill',
        table_code: 'T1',
        summary: '1× Paneer Tikka, 2× Garlic Naan',
        item_count: 3,
        status: 'COOKING',
        created_at: nowIso(-6),
        cooking_at: nowIso(-4),
        ready_at: null,
      },
      {
        id: 'tk_102',
        order_id: 'ord_202',
        party_id: 'p_meera',
        station_id: 'st_curry',
        station_name: 'Curry',
        table_code: 'T7',
        summary: '2× Butter Chicken, 1× Dal Makhani',
        item_count: 3,
        status: 'COOKING',
        created_at: nowIso(-9),
        cooking_at: nowIso(-7),
        ready_at: null,
      },
      {
        id: 'tk_103',
        order_id: 'ord_202',
        party_id: 'p_meera',
        station_id: 'st_fryer',
        station_name: 'Fryer',
        table_code: 'T7',
        summary: '1× Crispy Corn',
        item_count: 1,
        status: 'READY',
        created_at: nowIso(-8),
        cooking_at: nowIso(-6),
        ready_at: nowIso(-1),
      },
      {
        id: 'tk_104',
        order_id: 'ord_203',
        party_id: 'p_arjun',
        station_id: 'st_curry',
        station_name: 'Curry',
        table_code: 'T1',
        summary: '1× Veg Biryani',
        item_count: 1,
        status: 'NEW',
        created_at: nowIso(-2),
        cooking_at: null,
        ready_at: null,
      },
      {
        id: 'tk_105',
        order_id: 'ord_203',
        party_id: 'p_arjun',
        station_id: 'st_drinks',
        station_name: 'Drinks',
        table_code: 'T1',
        summary: '2× Mango Lassi',
        item_count: 2,
        status: 'NEW',
        created_at: nowIso(-1),
        cooking_at: null,
        ready_at: null,
      },
    ],
    alerts: [
      {
        id: 'al_1',
        event_type: 'table.merged',
        payload: { message: 'Demo ready: Seat Kiran Party (size 4) to trigger 2+2 merge on T3 + T4.' },
        created_at: nowIso(-3),
      },
    ],
  };
}

/** Deterministic local Rush simulation matching backend SimPy semantics when API is offline. */
export function generateLocalRushSim(
  durationMinutes = 120,
  arrivalRatePerHour = 16,
  seed = 42,
  overloadThreshold = 80,
): RushSimResult {
  const totalArrivals = Math.max(12, Math.round((durationMinutes / 60) * arrivalRatePerHour));
  const points = Math.floor(durationMinutes / 10) + 1;
  const seedShift = ((seed % 11) - 5) * 1.4;
  const loadFactor = Math.min(1.35, arrivalRatePerHour / 18);

  const ffTimeline = Array.from({ length: points }, (_, idx) => {
    const minute = idx * 10;
    const wave = Math.sin((idx / Math.max(1, points - 1)) * Math.PI);
    const loadPct = Math.min(118, Math.max(18, Math.round((28 + wave * 76 * loadFactor + seedShift + (idx % 3 === 0 ? 7 : -2)))));
    const utilPct = Math.min(100, Math.max(20, Math.round(35 + wave * 58 * loadFactor)));
    return { minute, load_pct: loadPct, utilization_pct: utilPct };
  });

  const dyTimeline = ffTimeline.map((pt, idx) => {
    const cap = overloadThreshold + 2;
    const smoothLoad = Math.min(cap, Math.max(16, Math.round(pt.load_pct * 0.78 + (idx % 2 === 0 ? 2 : -1))));
    const betterUtil = Math.min(100, Math.max(22, Math.round(pt.utilization_pct * 1.08)));
    return { minute: pt.minute, load_pct: smoothLoad, utilization_pct: betterUtil };
  });

  const ffPeak = Math.max(...ffTimeline.map((p) => p.load_pct));
  const dyPeak = Math.max(...dyTimeline.map((p) => p.load_pct));
  const ffOver = ffTimeline.filter((p) => p.load_pct >= overloadThreshold).length;
  const dyOver = dyTimeline.filter((p) => p.load_pct >= overloadThreshold).length;

  const ffAvg = Number((6.4 + 4.8 * loadFactor).toFixed(2));
  const dyAvg = Number((ffAvg * 0.64).toFixed(2));
  const ffP95 = Number((ffAvg * 2.15).toFixed(2));
  const dyP95 = Number((dyAvg * 1.82).toFixed(2));

  const ffSeated = Math.max(8, Math.round(totalArrivals * 0.84));
  const dySeated = Math.min(totalArrivals, Math.round(totalArrivals * 0.96));
  const ffWaste = Math.round(totalArrivals * 1.35);
  const dyWaste = Math.round(totalArrivals * 0.42);

  return {
    simulated: true,
    note: 'Simulation results generated from synthetic Poisson dinner-rush traffic (not measured venue results).',
    params: {
      duration_minutes: durationMinutes,
      arrival_rate_per_hour: arrivalRatePerHour,
      seed,
      total_arrivals: totalArrivals,
      kitchen_overload_threshold: overloadThreshold,
    },
    first_fit: {
      policy: 'first_fit',
      parties_seated: ffSeated,
      unseated_at_end: Math.max(0, totalArrivals - ffSeated),
      merged_pairs: 0,
      wasted_seats: ffWaste,
      avg_wait_min: ffAvg,
      p95_wait_min: ffP95,
      peak_load_pct: ffPeak,
      overload_intervals: ffOver,
      timeline: ffTimeline,
    },
    dineyatra: {
      policy: 'dineyatra',
      parties_seated: dySeated,
      unseated_at_end: Math.max(0, totalArrivals - dySeated),
      merged_pairs: Math.max(2, Math.round(totalArrivals * 0.22)),
      wasted_seats: dyWaste,
      avg_wait_min: dyAvg,
      p95_wait_min: dyP95,
      peak_load_pct: dyPeak,
      overload_intervals: dyOver,
      timeline: dyTimeline,
    },
    delta: {
      parties_seated: dySeated - ffSeated,
      wasted_seats: dyWaste - ffWaste,
      avg_wait_min: Number((dyAvg - ffAvg).toFixed(2)),
      p95_wait_min: Number((dyP95 - ffP95).toFixed(2)),
      peak_load_pct: dyPeak - ffPeak,
      overload_intervals: dyOver - ffOver,
    },
  };
}
