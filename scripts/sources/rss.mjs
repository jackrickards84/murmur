// Business and finance headlines from public RSS feeds. No key.
// Headlines rule: keep title, source, time and link only. Never article text, never summaries.
import { XMLParser } from 'fast-xml-parser';
import { getText, soft } from '../lib/http.mjs';

export const meta = { id: 'rss', name: 'RSS headlines', required: false, key: null };

// Every feed is optional. A feed that fails is reported and skipped.
// Checked live on 2026-12-16. CNBC answered 403 (access denied) to automated requests that day, so it
// stays listed but is expected to be unavailable; Finnhub market news covers the gap.
export const FEEDS = [
  { id: 'wsj', source: 'WSJ', url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain' },
  { id: 'marketwatch', source: 'MarketWatch', url: 'https://feeds.content.dowjones.io/public/rss/mw_marketpulse' },
  { id: 'bloomberg', source: 'Bloomberg', url: 'https://feeds.bloomberg.com/markets/news.rss' },
  { id: 'yahoo', source: 'Yahoo Finance', url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC&region=US&lang=en-US' },
  { id: 'cnbc', source: 'CNBC', url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
];

const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '@_', removeNSPrefix: true, processEntities: true, htmlEntities: true,
});

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…' };

/** Decode any entities the XML parser left behind (feeds often double-encode titles). */
function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);
}

function text(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') return String(v['#text'] ?? '');
  return String(v);
}

function clean(s) {
  return decodeEntities(text(s)).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function toIso(s) {
  const t = Date.parse(text(s));
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** Parse RSS 2.0 or Atom into { title, source, time, link }. */
export function parseFeed(xml, source) {
  const doc = parser.parse(xml);
  let items = doc?.rss?.channel?.item ?? doc?.feed?.entry ?? doc?.RDF?.item ?? [];
  if (!Array.isArray(items)) items = [items];
  return items
    .map((it) => {
      let link = it.link;
      if (Array.isArray(link)) link = link.find((l) => l?.['@_rel'] !== 'self') ?? link[0];
      if (link && typeof link === 'object') link = link['@_href'] ?? link['#text'];
      return {
        title: clean(it.title),
        source,
        time: toIso(it.pubDate ?? it.published ?? it.updated ?? it.date),
        link: text(link).trim(),
      };
    })
    .filter((h) => h.title && /^https?:\/\//.test(h.link));
}

export async function fetchFeed(feed) {
  const xml = await getText(feed.url, { headers: { Accept: 'application/rss+xml, application/xml, text/xml' } });
  return parseFeed(xml, feed.source);
}

/** All feeds, each wrapped on its own. Returns merged headlines plus a per-feed status list. */
export async function headlines({ perFeed = 8, total = 30 } = {}) {
  const results = await Promise.all(FEEDS.map((f) => soft(`rss:${f.id}`, () => fetchFeed(f))));
  const status = results.map((r, i) => ({
    feed: FEEDS[i].id,
    source: FEEDS[i].source,
    ok: r.ok,
    count: r.ok ? r.data.length : 0,
    error: r.ok ? null : r.error,
  }));
  const seen = new Set();
  const merged = results
    .flatMap((r) => (r.ok ? r.data.slice(0, perFeed) : []))
    .filter((h) => {
      const k = h.title.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => (b.time || '').localeCompare(a.time || ''))
    .slice(0, total);
  return { items: merged, status };
}

export async function smoke() {
  const { items, status } = await headlines();
  const lines = status.map((s) => `${s.source.padEnd(14)} ${s.ok ? `ok, ${s.count} items` : `unavailable: ${s.error}`}`);
  if (!status.some((s) => s.ok)) throw new Error(`every feed failed (${status[0]?.error})`);
  lines.push('Newest headlines (title, source, time, link only):');
  for (const h of items.slice(0, 4)) lines.push(`  [${h.source}] ${h.title}  (${h.time})`);
  return lines;
}
