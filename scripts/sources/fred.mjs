// FRED (Federal Reserve Bank of St. Louis): end-of-day rates, VIX, oil, and release dates.
// Docs: https://fred.stlouisfed.org/docs/api/fred/   Terms: https://fred.stlouisfed.org/docs/api/terms_of_use.html
// Free key, 120 requests a minute. Required notice is shown in the site footer.
import { getKey } from '../lib/env.mjs';
import { getJson, SourceError } from '../lib/http.mjs';

export const meta = { id: 'fred', name: 'FRED', required: true, key: 'FRED_API_KEY' };

const BASE = 'https://api.stlouisfed.org/fred';

// Each series carries the attribution FRED asks for when it is displayed.
export const SERIES = {
  DGS10: { label: '10Y Treasury', unit: '%', attribution: 'Board of Governors via FRED' },
  DGS2: { label: '2Y Treasury', unit: '%', attribution: 'Board of Governors via FRED' },
  VIXCLS: { label: 'CBOE VIX', unit: 'index', attribution: 'CBOE via FRED' },
  DCOILWTICO: { label: 'WTI Crude', unit: '$/bbl', attribution: 'EIA via FRED' },
};

function key() {
  const k = getKey(meta.key);
  if (!k) throw new SourceError(`${meta.key} is not set`, { kind: 'missing_key' });
  return k;
}

function url(path, params) {
  const q = new URLSearchParams({ ...params, api_key: key(), file_type: 'json' });
  return `${BASE}/${path}?${q}`;
}

/** Most recent non-missing observations, newest first. FRED marks missing days with ".". */
export async function observations(seriesId, limit = 10) {
  const json = await getJson(url('series/observations', { series_id: seriesId, sort_order: 'desc', limit: String(limit) }));
  if (json.error_message) throw new SourceError(json.error_message, { kind: 'http' });
  return (json.observations || [])
    .filter((o) => o.value !== '.' && o.value !== '')
    .map((o) => ({ date: o.date, value: Number(o.value) }));
}

/** Latest value and the change from the prior observation. */
export async function latest(seriesId) {
  const obs = await observations(seriesId, 10);
  if (!obs.length) throw new SourceError(`${seriesId}: no observations returned`, { kind: 'parse' });
  const [cur, prev] = obs;
  const info = SERIES[seriesId] || { label: seriesId, unit: '', attribution: 'via FRED' };
  return {
    id: seriesId,
    label: info.label,
    unit: info.unit,
    attribution: info.attribution,
    date: cur.date,
    value: cur.value,
    prevDate: prev?.date ?? null,
    prevValue: prev?.value ?? null,
    change: prev ? +(cur.value - prev.value).toFixed(4) : null,
  };
}

// Releases worth showing to a beginner. Matched by name so an id change cannot silently drop one.
// "FOMC Press Release" is left out on purpose: FRED lists it on most days, so it does not mark meeting days.
const KEY_RELEASES = [
  /^Employment Situation$/i,
  /^Consumer Price Index$/i,
  /^Producer Price Index$/i,
  /^Gross Domestic Product$/i,
  /^Personal Income and Outlays$/i,
  /^Advance Monthly Sales for Retail and Food Services$/i,
  /^Unemployment Insurance Weekly Claims Report$/i,
  /^Job Openings and Labor Turnover Survey$/i,
  /^G\.17 Industrial Production and Capacity Utilization$/i,
  /^New Residential Construction$/i,
  /^New Residential Sales$/i,
  /^Existing Home Sales$/i,
  /^Surveys of Consumers$/i,
  /^Summary of Economic Projections$/i,
  /^Advance Economic Indicators$/i,
  /^Manufacturers' Shipments, Inventories, and Orders/i,
];

/**
 * Scheduled economic releases between two dates (YYYY-MM-DD).
 * FRED knows release dates but not consensus estimates, so the calendar shows names and dates only.
 */
export async function releaseDates(from, to, { keyOnly = true } = {}) {
  const json = await getJson(url('releases/dates', {
    realtime_start: from,
    realtime_end: to,
    include_release_dates_with_no_data: 'true',
    sort_order: 'asc',
    limit: '1000',
  }));
  if (json.error_message) throw new SourceError(json.error_message, { kind: 'http' });
  const rows = (json.release_dates || []).map((r) => ({ date: r.date, releaseId: r.release_id, name: r.release_name }));
  const inRange = rows.filter((r) => r.date >= from && r.date <= to);
  if (!keyOnly) return inRange;
  // One row per release per day (FRED can list the same release twice).
  const seen = new Set();
  return inRange.filter((r) => KEY_RELEASES.some((re) => re.test(r.name)) && !seen.has(`${r.date}|${r.name}`) && seen.add(`${r.date}|${r.name}`));
}

export async function smoke() {
  const lines = [];
  for (const id of Object.keys(SERIES)) {
    const s = await latest(id);
    const chg = s.change === null ? '' : ` (${s.change >= 0 ? '+' : ''}${s.change} vs ${s.prevDate})`;
    lines.push(`${s.label.padEnd(13)} ${String(s.value).padStart(7)} ${s.unit.padEnd(6)} as of ${s.date}${chg}`);
  }
  const today = new Date().toISOString().slice(0, 10);
  const week = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const rel = await releaseDates(today, week);
  lines.push(`Key releases in the next 7 days: ${rel.length}`);
  for (const r of rel.slice(0, 5)) lines.push(`  ${r.date}  ${r.name}`);
  return lines;
}
