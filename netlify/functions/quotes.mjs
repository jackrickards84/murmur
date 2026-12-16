// Live price strip. The one place the site talks to a keyed API, and it does so on the server.
// The Finnhub key stays in Netlify's environment and never appears in a response.
// Every visitor shares one cached result, so MURMUR makes about six Finnhub calls a minute at most.
import { STRIP } from '../../murmur.config.mjs';
import { marketDay } from '../../scripts/lib/market-calendar.mjs';
import { nyParts } from '../../scripts/lib/time.mjs';

const LIVE_TTL = 60; // seconds, during market hours
const IDLE_TTL = 900; // seconds, when the market is closed

let cache = { at: 0, payload: null };

function marketOpenNow(now = new Date()) {
  const p = nyParts(now);
  const day = marketDay(p.ymd);
  if (!day.open) return false;
  const t = p.hour * 60 + p.minute;
  const close = day.earlyClose ? 13 * 60 : 16 * 60;
  return t >= 9 * 60 + 30 && t < close;
}

async function fetchQuote(symbol, key) {
  const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}`, {
    headers: { 'X-Finnhub-Token': key },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const q = await res.json();
  if (typeof q.c !== 'number' || q.c === 0) throw new Error('empty quote');
  return { symbol, last: q.c, change: q.d, changePct: q.dp, prevClose: q.pc };
}

function respond(payload, { cacheState, ttl }) {
  return new Response(JSON.stringify({ ...payload, cached: cacheState === 'hit' }), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // Browsers re-ask after 30s; Netlify's CDN answers for everyone for a full minute.
      'cache-control': 'public, max-age=30',
      'netlify-cdn-cache-control': `public, max-age=${ttl}, stale-while-revalidate=${ttl}`,
      'x-murmur-cache': cacheState,
    },
  });
}

export default async function handler() {
  const open = marketOpenNow();
  const ttl = open ? LIVE_TTL : IDLE_TTL;
  const age = (Date.now() - cache.at) / 1000;
  if (cache.payload && age < ttl) return respond({ ...cache.payload, marketOpen: open }, { cacheState: 'hit', ttl });

  const key = process.env.FINNHUB_API_KEY;
  if (!key) return respond({ ok: false, marketOpen: open, fetchedAt: new Date().toISOString(), quotes: [], error: 'not configured' }, { cacheState: 'miss', ttl: 60 });

  const results = await Promise.allSettled(STRIP.map((s) => fetchQuote(s, key)));
  const quotes = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (!quotes.length) {
    // Finnhub is down or limited: serve the last good result if there is one, never an error page.
    if (cache.payload) return respond({ ...cache.payload, marketOpen: open, stale: true }, { cacheState: 'hit', ttl: 60 });
    return respond({ ok: false, marketOpen: open, fetchedAt: new Date().toISOString(), quotes: [], error: 'unavailable' }, { cacheState: 'miss', ttl: 60 });
  }
  cache = { at: Date.now(), payload: { ok: true, fetchedAt: new Date().toISOString(), quotes } };
  return respond({ ...cache.payload, marketOpen: open }, { cacheState: 'miss', ttl });
}

export const config = { path: '/api/quotes' };
