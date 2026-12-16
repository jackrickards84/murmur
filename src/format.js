// Small display helpers. Everything here formats saved values; nothing is computed from live calls.

export const num = (v, d = 2) =>
  typeof v === 'number' && Number.isFinite(v)
    ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
    : '—';

export const signed = (v, d = 2, suffix = '') =>
  typeof v === 'number' && Number.isFinite(v) ? `${v > 0 ? '+' : ''}${num(v, d)}${suffix}` : '—';

export const dir = (v) => (typeof v !== 'number' || v === 0 ? 'flat' : v > 0 ? 'up' : 'down');

const NY = 'America/New_York';

export function nyTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', { timeZone: NY, hour: 'numeric', minute: '2-digit' });
}

export function nyClock(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { timeZone: NY, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

/** "Wed, Dec 16" from a plain YYYY-MM-DD date. */
export function dayLabel(ymd) {
  if (!ymd) return '';
  const d = new Date(`${ymd}T12:00:00Z`);
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
}

export function shortDate(ymd) {
  if (!ymd) return '';
  const d = new Date(`${ymd}T12:00:00Z`);
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
}

/** Today's date on the New York calendar, as YYYY-MM-DD. */
export function nyToday() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: NY, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return p;
}

/** A change in a rate, shown in basis points when the unit is percent. */
export function rateChange(r) {
  if (typeof r.change !== 'number') return '—';
  if (r.unit === '%') {
    const bps = Math.round(r.change * 100);
    return `${bps > 0 ? '+' : ''}${bps} bp${Math.abs(bps) === 1 ? '' : 's'}`;
  }
  return signed(r.change, 2);
}

export function rateValue(r) {
  if (typeof r.value !== 'number') return '—';
  if (r.unit === '%') return `${num(r.value, 2)}%`;
  if (r.unit === '$' || r.unit === '$/bbl') return `$${num(r.value, 2)}`;
  return num(r.value, 2);
}
