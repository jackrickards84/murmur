// Shared smoke-test runner. Each source prints a short real result, or a clear failure.
import { keyStatus, loadEnv, redact } from '../lib/env.mjs';
import { soft } from '../lib/http.mjs';

export const SOURCES = {
  fred: () => import('../sources/fred.mjs'),
  treasury: () => import('../sources/treasury.mjs'),
  finnhub: () => import('../sources/finnhub.mjs'),
  rss: () => import('../sources/rss.mjs'),
  apewisdom: () => import('../sources/apewisdom.mjs'),
  wikipedia: () => import('../sources/wikipedia.mjs'),
  alphavantage: () => import('../sources/alphavantage.mjs'),
  edgar: () => import('../sources/edgar.mjs'),
  anthropic: () => import('../lib/anthropic.mjs'),
};

export async function runSmoke(id) {
  loadEnv();
  const mod = await SOURCES[id]();
  const { meta } = mod;
  const res = await soft(id, () => mod.smoke());
  const role = meta.required ? 'required' : 'optional';
  const keyNote = meta.key ? `, key ${meta.key}: ${keyStatus(meta.key)}` : ', no key';
  const status = res.ok ? 'PASS' : meta.required ? 'FAIL' : 'UNAVAILABLE';
  console.log(`[${status}] ${meta.name} (${role}${keyNote}) ${res.ms} ms`);
  if (res.ok) {
    for (const line of res.data) console.log(`    ${redact(line)}`);
  } else {
    console.log(`    ${res.kind}: ${res.error}`);
  }
  return { id, name: meta.name, required: meta.required, ok: res.ok, status, kind: res.kind || null, error: res.error || null };
}

/** Entry point for the one-source scripts. Optional sources never fail the process. */
export async function main(id) {
  const r = await runSmoke(id);
  process.exitCode = !r.ok && r.required ? 1 : 0;
}
