import type { AlertItem } from '../types/contracts';

/** Formats backend or local EventLog alert payloads into clean human-readable copy. */
export function formatAlert(al: AlertItem): string {
  const p = al.payload ?? {};
  if (typeof p.message === 'string' && p.message.trim()) return p.message;

  switch (al.event_type) {
    case 'table.merged': {
      const codes = Array.isArray(p.table_codes) ? p.table_codes.join(' + ') : 'pair';
      return `Merged ${codes} (2+2 adjacent seating).`;
    }
    case 'waiter.called': {
      const tbl = p.table_code ? `at ${String(p.table_code)}` : '';
      const reason = p.reason ? ` — ${String(p.reason)}` : '';
      return `Waiter requested ${tbl}${reason}`.trim();
    }
    case 'review.low_rating': {
      const stars = p.stars != null ? `${String(p.stars)}★` : 'Low';
      const comment = typeof p.comment === 'string' && p.comment ? ` — "${p.comment}"` : '';
      return `Manager alert: ${stars} rating received${comment}.`;
    }
    case 'overload.alert': {
      const score = p.score != null ? `${String(p.score)}%` : 'high';
      const bn = p.bottleneck_station ? ` (bottleneck: ${String(p.bottleneck_station)})` : '';
      return `Kitchen load reached ${score}${bn}.`;
    }
    default:
      return al.event_type;
  }
}
