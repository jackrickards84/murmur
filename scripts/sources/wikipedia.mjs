// Wikipedia pageviews (Wikimedia Analytics API): an attention signal independent of Reddit.
// No key. Wikimedia asks for a descriptive User-Agent with contact details and enforces rate limits.
// Docs: https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/   Data is CC0.
import { contact, userAgent } from '../lib/env.mjs';
import { getJson, SourceError } from '../lib/http.mjs';
import { addDays, compact } from '../lib/time.mjs';

export const meta = { id: 'wikipedia', name: 'Wikipedia pageviews', required: false, key: null };

const BASE = 'https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user';
const REPO = 'https://github.com/'; // generic pointer used when no contact email is configured

function headers() {
  const ua = contact() ? userAgent() : `MURMUR student project (${REPO})`;
  return { 'User-Agent': ua, 'Api-User-Agent': ua };
}

/** Daily human pageviews for one article title over the last `days` complete days. */
export async function pageviews(title, days = 14) {
  const today = new Date().toISOString().slice(0, 10);
  const end = addDays(today, -1); // yesterday is the newest day that can be complete
  const start = addDays(end, -(days - 1));
  const article = encodeURIComponent(title.replaceAll(' ', '_'));
  const json = await getJson(`${BASE}/${article}/daily/${compact(start)}/${compact(end)}`, { headers: headers() });
  const items = json?.items;
  if (!Array.isArray(items)) throw new SourceError(`${title}: unexpected response shape`, { kind: 'parse' });
  return items.map((i) => ({
    date: `${i.timestamp.slice(0, 4)}-${i.timestamp.slice(4, 6)}-${i.timestamp.slice(6, 8)}`,
    views: Number(i.views),
  }));
}

export async function smoke() {
  const lines = [];
  for (const title of ['Nvidia', 'S&P 500']) {
    const rows = await pageviews(title, 8);
    const last = rows.at(-1);
    const prior = rows.slice(0, -1);
    const avg = prior.length ? Math.round(prior.reduce((a, r) => a + r.views, 0) / prior.length) : null;
    lines.push(`${title.padEnd(8)} ${last?.views} views on ${last?.date} (prior ${prior.length}-day average ${avg})`);
  }
  if (!contact()) lines.push('Note: MURMUR_CONTACT_EMAIL is not set; Wikimedia asks for contact details in the User-Agent.');
  return lines;
}
