// ApeWisdom: counts of ticker mentions across Reddit investing communities.
// Unofficial, small operator, no key, rate limited. Optional: if it fails the signal says so.
// MURMUR never calls Reddit's API and never scrapes Reddit. This is counts only, no posts.
import { getJson, SourceError } from '../lib/http.mjs';

export const meta = { id: 'apewisdom', name: 'ApeWisdom', required: false, key: null };

const BASE = 'https://apewisdom.io/api/v1.0';

/** Top mentioned tickers for a community filter. One page is 100 tickers. */
export async function topMentions({ filter = 'all-stocks', page = 1 } = {}) {
  const json = await getJson(`${BASE}/filter/${filter}/page/${page}`);
  const rows = json?.results;
  if (!Array.isArray(rows)) throw new SourceError('unexpected response shape (no results array)', { kind: 'parse' });
  return rows.map((r) => ({
    ticker: String(r.ticker || '').toUpperCase(),
    name: r.name ? String(r.name).replace(/&amp;/g, '&') : '',
    rank: Number(r.rank),
    mentions: Number(r.mentions),
    upvotes: Number(r.upvotes),
    rank24hAgo: r.rank_24h_ago === null || r.rank_24h_ago === undefined ? null : Number(r.rank_24h_ago),
    mentions24hAgo: r.mentions_24h_ago === null || r.mentions_24h_ago === undefined ? null : Number(r.mentions_24h_ago),
  })).filter((r) => r.ticker);
}

export async function smoke() {
  const rows = await topMentions();
  const lines = [`Tickers returned on page 1: ${rows.length}`];
  for (const r of rows.slice(0, 5)) {
    lines.push(`  #${r.rank} ${r.ticker.padEnd(6)} ${String(r.mentions).padStart(5)} mentions (24h ago: ${r.mentions24hAgo ?? 'n/a'})  ${r.name}`);
  }
  return lines;
}
