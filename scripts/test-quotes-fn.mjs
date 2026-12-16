// Calls the quotes function twice in a row, the way two visitors would, and checks:
//   1. the second call is served from cache, and
//   2. the response never contains the Finnhub key.
import { getKey, loadEnv } from './lib/env.mjs';

loadEnv();
const { default: handler } = await import('../netlify/functions/quotes.mjs');

const key = getKey('FINNHUB_API_KEY');
const show = async (label) => {
  const started = Date.now();
  const res = await handler();
  const text = await res.text();
  const body = JSON.parse(text);
  const leaked = key ? text.includes(key) || [...res.headers.values()].some((v) => v.includes(key)) : false;
  console.log(`${label}: HTTP ${res.status}, x-murmur-cache=${res.headers.get('x-murmur-cache')}, ${Date.now() - started} ms, ok=${body.ok}, marketOpen=${body.marketOpen}, quotes=${body.quotes.length}`);
  if (body.quotes.length) console.log(`   ${body.quotes.map((q) => `${q.symbol} ${q.last} (${q.changePct > 0 ? '+' : ''}${q.changePct?.toFixed(2)}%)`).join('  ')}`);
  console.log(`   key present in response: ${leaked ? 'YES (FAIL)' : 'no'}`);
  return { res, body, leaked };
};

const a = await show('Call 1');
const b = await show('Call 2');
const cachedSecond = b.res.headers.get('x-murmur-cache') === 'hit';
const pass = a.body.ok && cachedSecond && !a.leaked && !b.leaked;
console.log(pass ? 'PASS: second call served from cache; the key never leaves the server.'
  : !a.body.ok ? `NOT RUN: live quotes unavailable (${a.body.error || 'unknown'}).` : 'FAIL');
process.exitCode = pass || !a.body.ok ? 0 : 1;
