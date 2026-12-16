// US Treasury daily par yield curve. No key. Fallback for FRED's 10Y and 2Y yields.
// https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve
import { XMLParser } from 'fast-xml-parser';
import { getText, SourceError } from '../lib/http.mjs';

export const meta = { id: 'treasury', name: 'US Treasury yield curve', required: false, key: null };

const BASE = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml';

function monthParam(d = new Date()) {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function fetchMonth(yyyymm) {
  const xml = await getText(`${BASE}?data=daily_treasury_yield_curve&field_tdr_date_value_month=${yyyymm}`, {
    headers: { Accept: 'application/xml' },
  });
  const parsed = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true }).parse(xml);
  let entries = parsed?.feed?.entry ?? [];
  if (!Array.isArray(entries)) entries = [entries];
  return entries
    .map((e) => e?.content?.properties)
    .filter(Boolean)
    .map((p) => ({
      date: String(p.NEW_DATE).slice(0, 10),
      y2: p.BC_2YEAR === undefined ? null : Number(p.BC_2YEAR),
      y10: p.BC_10YEAR === undefined ? null : Number(p.BC_10YEAR),
    }))
    .filter((r) => r.date && r.y10 !== null)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Latest two days of the curve, looking back one month if the current month is still empty. */
export async function latestYields() {
  const now = new Date();
  let rows = await fetchMonth(monthParam(now));
  if (rows.length < 2) {
    const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15));
    rows = rows.concat(await fetchMonth(monthParam(prev)));
  }
  if (!rows.length) throw new SourceError('no yield curve rows returned', { kind: 'parse' });
  const [cur, prev] = rows;
  const pack = (label, k) => ({
    label,
    unit: '%',
    attribution: 'US Treasury',
    date: cur.date,
    value: cur[k],
    prevDate: prev?.date ?? null,
    prevValue: prev?.[k] ?? null,
    change: prev && prev[k] !== null ? +(cur[k] - prev[k]).toFixed(4) : null,
  });
  return { DGS10: pack('10Y Treasury', 'y10'), DGS2: pack('2Y Treasury', 'y2') };
}

export async function smoke() {
  const y = await latestYields();
  return Object.values(y).map((s) => `${s.label.padEnd(13)} ${s.value}% as of ${s.date} (prior ${s.prevValue}% on ${s.prevDate})`);
}
