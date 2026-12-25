import type { EventEnvelope, VenueState } from '../types/contracts';

export interface GateCheck {
  id: string;
  label: string;
  detail: string;
  passed: boolean;
}

export function evaluateSyncGate1(state: VenueState, events: EventEnvelope[]): GateCheck[] {
  const hasTickets = state.tickets.length > 0;
  const hasOrderEvents = events.some((e) => e.event === 'order.created' || e.event === 'ticket.created');
  const stationsActive = state.kitchen_load.stations.some((s) => s.open_tickets > 0);
  const loadValid = state.kitchen_load.overall_score >= 0 && state.kitchen_load.overall_score <= 100;
  const mergePairs = new Set(state.tables.map((t) => t.adjacent_group).filter(Boolean)).size;
  const activeMerge = state.tables.some((t) => Boolean(t.merge_group_id));
  const etaPresent = state.parties.some((p) => p.eta_min != null && p.eta_max != null);

  return [
    {
      id: 'qr-order',
      label: 'QR → Order Tickets',
      detail: hasOrderEvents
        ? 'Live order.created / ticket.created envelope captured.'
        : hasTickets
          ? `${state.tickets.length} seeded ticket(s) ready — place a QR order to emit live.`
          : 'No tickets yet.',
      passed: hasTickets || hasOrderEvents,
    },
    {
      id: 'kds-routing',
      label: 'KDS Station Routing',
      detail: stationsActive
        ? `Active bottleneck: ${state.kitchen_load.bottleneck_station ?? 'Balanced'}.`
        : 'All station rails clear.',
      passed: state.kitchen_load.stations.length >= 4,
    },
    {
      id: 'load-score',
      label: 'Kitchen Load Scorer',
      detail: `Current score ${state.kitchen_load.overall_score}% (${state.kitchen_load.level}).`,
      passed: loadValid,
    },
    {
      id: 'merge-2plus2',
      label: '2+2 Adjacent Merge',
      detail: activeMerge
        ? 'Active 2+2 merge bridge rendered on floor SVG.'
        : `${mergePairs} mergeable 2+2 pairs ready (seat a party of 4 to trigger).`,
      passed: activeMerge || mergePairs >= 2,
    },
    {
      id: 'eta-sync',
      label: 'Live ETA Range Sync',
      detail: etaPresent ? 'Waiting & dining parties have live [min, max] ETA.' : 'Waiting for ETA calculation.',
      passed: etaPresent,
    },
  ];
}
