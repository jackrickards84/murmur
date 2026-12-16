// The snapshot job. Fetches every source (each wrapped on its own), computes the signal,
// makes at most one Claude call, and writes one JSON file.
//
//   node scripts/snapshot.mjs --mode open            run the Open Brief now
//   node scripts/snapshot.mjs --mode close           run the Close Recap now
//   node scripts/snapshot.mjs --mode auto            scheduled use: pick the mode from the New York clock
//   --date YYYY-MM-DD   pretend it is this New York date (for tests)
//   --no-ai             skip the Claude call
//   --force             overwrite a snapshot that already exists
//   --out DIR           where to write (default: data)
//   --disable a,b       treat these sources as down (for tests)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GOLD_PROXY, INDICES, SECTORS, WINDOWS } from '../murmur.config.mjs';
import { writeBrief } from './lib/brief.mjs';
import { getKey, loadEnv, redact } from './lib/env.mjs';
import { soft, SourceError } from './lib/http.mjs';
import { marketDay, nextTradingDay } from './lib/market-calendar.mjs';
import { computeSignal, recordScorecard, scoreFlags } from './lib/signal.mjs';
import { addDays, nyParts } from './lib/time.mjs';
import * as apewisdom from './sources/apewisdom.mjs';
import * as finnhub from './sources/finnhub.mjs';
import * as fred from './sources/fred.mjs';
import * as rss from './sources/rss.mjs';
import * as treasury from './sources/treasury.mjs';

loadEnv();

function args() {
  const a = process.argv.slice(2);
  const get = (name, fallback = null) => {
    const i = a.indexOf(`--${name}`);
    return i >= 0 && a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : fallback;
  };
  return {
    mode: get('mode', 'auto'),
    date: get('date'),
    out: get('out', 'data'),
    noAi: a.includes('--no-ai'),
    force: a.includes('--force'),
    disable: new Set((get('disable', '') || '').split(',').filter(Boolean)),
  };
}

const opts = args();
const log = (msg) => console.log(redact(msg));

function hhmm(p) {
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** Decide whether to run, and in which mode. Scheduled runs outside a window do nothing. */
function decide() {
  const now = nyParts();
  const date = opts.date || now.ymd;
  const day = marketDay(date);
  if (!day.open) return { run: false, date, reason: `${date} is not a trading day: ${day.reason}` };
  let mode = opts.mode;
  if (mode === 'auto') {
    const t = hhmm(now);
    if (t >= WINDOWS.open.from && t <= WINDOWS.open.to) mode = 'open';
    else if (t >= WINDOWS.close.from && t <= WINDOWS.close.to) mode = 'close';
    else return { run: false, date, reason: `New York time ${t} is outside both snapshot windows` };
    // An early close (1:00 PM ET) still gets its recap in the normal afternoon window.
  }
  if (mode !== 'open' && mode !== 'close') return { run: false, date, reason: `unknown mode "${mode}"` };
  return { run: true, date, mode, earlyClose: day.earlyClose };
}

// Each source can be switched off by name to prove the page copes without it.
function guard(id, fn) {
  return soft(id, async () => {
    if (opts.disable.has(id)) throw new SourceError('disabled for this run', { kind: 'disabled' });
    return fn();
  });
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

const pct = (a, b) => (typeof a === 'number' && typeof b === 'number' && b !== 0 ? +(((a - b) / b) * 100).toFixed(2) : null);
const unavailable = (error) => ({ ok: false, error: error || 'unavailable' });

async function collectQuotes(symbols) {
  const res = await guard('finnhub', async () => {
    const quotes = await pool(symbols, 4, async (s) => {
      try { return await finnhub.quote(s); } catch (err) {
        if (err.kind === 'missing_key') throw err;
        return { symbol: s, error: err.message };
      }
    });
    if (quotes.every((q) => q.error)) throw new SourceError(quotes[0].error, { kind: 'http' });
    return quotes;
  });
  return res;
}

// Headlines that read as advice are left out: MURMUR describes activity, it does not pass on tips.
const ADVICE = /\b(stocks? to (buy|sell|own|avoid)|buy now|sell now|should you (buy|sell)|time to (buy|sell)|(buy|sell) (call|rating|signal)|top picks?|best stocks?|must[- ]own|price targets?)\b/i;

async function collect(date, mode) {
  const sources = [];
  const note = (r, name) => { sources.push({ id: r.source, name, ok: r.ok, ms: r.ms, error: r.ok ? null : r.error }); return r; };

  // Quotes: index proxies, sector ETFs and the gold proxy in one pass.
  const symbols = [...INDICES.map((i) => i.symbol), ...SECTORS.map((s) => s.symbol), GOLD_PROXY.symbol];
  const [quotes, treas, fredRates, releases, news, earnings, feed, mentions] = await Promise.all([
    collectQuotes(symbols),
    guard('treasury', () => treasury.latestYields()),
    guard('fred', async () => Promise.all(Object.keys(fred.SERIES).map((id) => fred.latest(id)))),
    guard('fred', () => fred.releaseDates(date, addDays(date, 7))),
    guard('finnhub', () => finnhub.marketNews(25)),
    guard('finnhub', () => finnhub.earningsCalendar(date, date)),
    guard('rss', () => rss.headlines({ perFeed: 8, total: 30 })),
    guard('apewisdom', () => apewisdom.topMentions()),
  ]);

  note(quotes, 'Finnhub quotes');
  note(treas, 'US Treasury yields');
  note({ ...fredRates, source: 'fred' }, 'FRED (VIX, oil, release dates)');
  note({ ...feed, source: 'rss' }, 'RSS headlines');
  note(mentions, 'ApeWisdom');

  const bySymbol = new Map((quotes.ok ? quotes.data : []).filter((q) => !q.error).map((q) => [q.symbol, q]));
  const asOf = quotes.ok ? quotes.data.find((q) => q.asOf)?.asOf ?? null : null;

  const indices = quotes.ok
    ? {
      ok: true,
      asOf,
      note: 'Index levels are shown through ETF proxies.',
      items: INDICES.filter((i) => bySymbol.has(i.symbol)).map((i) => {
        const q = bySymbol.get(i.symbol);
        return { ...i, last: q.last, change: q.change, changePct: q.changePct, open: q.open, high: q.high, low: q.low, prevClose: q.prevClose, changeFromOpenPct: pct(q.last, q.open) };
      }),
    }
    : unavailable(quotes.error);

  const sectors = quotes.ok
    ? {
      ok: true,
      asOf,
      items: SECTORS.filter((s) => bySymbol.has(s.symbol))
        .map((s) => ({ ...s, changePct: bySymbol.get(s.symbol).changePct, changeFromOpenPct: pct(bySymbol.get(s.symbol).last, bySymbol.get(s.symbol).open) }))
        .sort((a, b) => b.changePct - a.changePct),
    }
    : unavailable(quotes.error);

  // Rates: yields straight from the US Treasury (fresher, and public domain); VIX and oil from FRED.
  // Each side covers for the other: if the Treasury is down, FRED's yields are used instead.
  const rateItems = [];
  const fredById = new Map((fredRates.ok ? fredRates.data : []).map((r) => [r.id, r]));
  for (const id of ['DGS10', 'DGS2']) {
    if (treas.ok && treas.data[id]) rateItems.push({ id, ...treas.data[id] });
    else if (fredById.has(id)) rateItems.push({ ...fredById.get(id) });
  }
  for (const id of ['VIXCLS', 'DCOILWTICO']) if (fredById.has(id)) rateItems.push({ ...fredById.get(id) });
  const missing = [!treas.ok && !fredRates.ok ? 'yields' : null, !fredRates.ok ? 'VIX and oil' : null].filter(Boolean);
  let rates = rateItems.length
    ? { ok: true, partial: missing.length > 0, note: missing.length ? `Unavailable for this snapshot: ${missing.join(', ')}.` : null, items: rateItems }
    : unavailable(fredRates.error || treas.error);
  if (!rates.ok && bySymbol.has(GOLD_PROXY.symbol)) rates = { ok: true, partial: true, note: 'Unavailable for this snapshot: yields, VIX and oil.', items: [] };
  if (rates.ok && bySymbol.has(GOLD_PROXY.symbol)) {
    const g = bySymbol.get(GOLD_PROXY.symbol);
    rates.items.push({ id: GOLD_PROXY.symbol, label: `${GOLD_PROXY.label} (${GOLD_PROXY.proxy})`, unit: '$', attribution: 'Finnhub', date: (g.asOf || '').slice(0, 10), value: g.last, change: g.change, changePct: g.changePct, proxy: true });
  }

  // Economic calendar: FRED release dates (no consensus estimates exist in any free source used).
  const tomorrow = nextTradingDay(date);
  const calendar = releases.ok
    ? {
      ok: true,
      note: 'Release dates from FRED. Consensus estimates are not available from a free source.',
      today: releases.data.filter((r) => r.date === date),
      upcoming: releases.data.filter((r) => r.date > date).slice(0, 8),
      nextSession: tomorrow,
      earnings: earnings.ok
        ? earnings.data.filter((e) => e.symbol).sort((a, b) => (b.revenueEstimate || 0) - (a.revenueEstimate || 0)).slice(0, 8)
          .map((e) => ({ symbol: e.symbol, hour: e.hour, epsEstimate: e.epsEstimate, epsActual: e.epsActual }))
        : [],
    }
    : unavailable(releases.error);

  // Headlines: RSS first, Finnhub market news fills gaps. Title, source, time and link only.
  const merged = [];
  const seen = new Set();
  const push = (h) => {
    const k = (h.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!k || seen.has(k) || ADVICE.test(h.title)) return;
    seen.add(k);
    merged.push({ title: h.title, source: h.source, time: h.time, link: h.link });
  };
  if (feed.ok) feed.data.items.forEach(push);
  if (news.ok) news.data.forEach(push);
  merged.sort((a, b) => (b.time || '').localeCompare(a.time || ''));
  const headlines = merged.length
    ? { ok: true, feeds: feed.ok ? feed.data.status : [], items: merged.slice(0, 24).map((h, i) => ({ id: `h${i + 1}`, ...h })) }
    : unavailable(feed.error || news.error);

  return { sources, indices, sectors, rates, calendar, headlines, mentions, quotesBySymbol: bySymbol };
}

function readJson(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
}

/** At most two Claude calls per New York date, whatever flags are passed. */
function aiBudget(out, date) {
  const path = join(out, 'ai-ledger.json');
  const ledger = readJson(path) || {};
  const used = ledger[date] || 0;
  return {
    allowed: used < 2,
    used,
    spend() {
      ledger[date] = used + 1;
      // Keep the ledger small: the last 60 days is plenty.
      const keep = Object.keys(ledger).sort().slice(-60);
      writeFileSync(path, `${JSON.stringify(Object.fromEntries(keep.map((k) => [k, ledger[k]])), null, 1)}\n`);
    },
  };
}

async function main() {
  const plan = decide();
  if (!plan.run) {
    log(`Skipped: ${plan.reason}. Nothing fetched, nothing written.`);
    return;
  }
  const { date, mode } = plan;
  const dir = join(opts.out, 'snapshots');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${date}-${mode}.json`);
  if (existsSync(file) && !opts.force) {
    log(`Skipped: ${file} already exists (use --force to rebuild).`);
    return;
  }

  log(`MURMUR snapshot: ${mode} for ${date}${plan.earlyClose ? ` (early close: ${plan.earlyClose})` : ''}`);
  const c = await collect(date, mode);
  const openSnapshot = mode === 'close' ? readJson(join(dir, `${date}-open.json`)) : null;

  const snapshot = {
    schema: 1,
    mode,
    date,
    generatedAt: new Date().toISOString(),
    earlyClose: plan.earlyClose || null,
    indices: c.indices,
    sectors: c.sectors,
    rates: c.rates,
    calendar: c.calendar,
    headlines: c.headlines,
    signal: null,
    scorecard: null,
    brief: null,
    ai: null,
    sources: c.sources,
  };

  // The Murmur signal (attention across independent sources) and, at the close, the scorecard.
  const sig = await computeSignal({ date, mode, mentions: c.mentions, outDir: opts.out, disabled: opts.disable });
  snapshot.signal = sig.signal;
  snapshot.sources.push(...sig.sources);
  if (mode === 'close') {
    const scored = await scoreFlags({ openSnapshot, disabled: opts.disable });
    snapshot.scorecard = scored.scorecard;
    const record = recordScorecard(opts.out, date, scored.scorecard);
    if (record) snapshot.scorecard.record = record;
    snapshot.sources.push(...scored.sources);
  }

  // One Claude call, only from this job. Visitors never trigger it.
  const budget = aiBudget(opts.out, date);
  if (opts.noAi) {
    snapshot.ai = { model: null, ok: false, usage: null, costUsd: null, error: 'skipped (--no-ai)' };
  } else if (!getKey('MURMUR_ANTHROPIC_KEY')) {
    snapshot.ai = { model: null, ok: false, usage: null, costUsd: null, error: 'MURMUR_ANTHROPIC_KEY is not set' };
  } else if (!budget.allowed) {
    snapshot.ai = { model: null, ok: false, usage: null, costUsd: null, error: `daily limit reached (${budget.used} of 2 calls used for ${date})` };
  } else {
    const { brief, ai } = await writeBrief(snapshot, openSnapshot);
    if (ai.billed) budget.spend(); // a request the API rejected outright used no tokens and is not counted
    snapshot.brief = brief;
    snapshot.ai = ai;
  }
  snapshot.sources.push({ id: 'anthropic', name: 'Claude brief', ok: !!snapshot.brief, ms: null, error: snapshot.brief ? null : snapshot.ai.error });

  writeFileSync(file, `${JSON.stringify(snapshot, null, 1)}\n`);
  writeFileSync(join(opts.out, `latest-${mode}.json`), `${JSON.stringify(snapshot, null, 1)}\n`);

  // Index of every snapshot, newest first (used later for bookmarks and history).
  const indexPath = join(opts.out, 'index.json');
  const index = (readJson(indexPath) || []).filter((e) => !(e.date === date && e.mode === mode));
  index.push({ date, mode, file: `snapshots/${date}-${mode}.json`, generatedAt: snapshot.generatedAt });
  index.sort((a, b) => (b.generatedAt || '').localeCompare(a.generatedAt || ''));
  writeFileSync(indexPath, `${JSON.stringify(index, null, 1)}\n`);

  const ok = snapshot.sources.filter((s) => s.ok).map((s) => s.name);
  const down = snapshot.sources.filter((s) => !s.ok);
  log(`Wrote ${file} (${(JSON.stringify(snapshot).length / 1024).toFixed(1)} KB)`);
  log(`Sources that succeeded (${ok.length}): ${ok.join(', ') || 'none'}`);
  for (const s of down) log(`  unavailable: ${s.name}: ${s.error}`);
  if (snapshot.brief) {
    log(`AI brief: "${snapshot.brief.headline}" (${snapshot.ai.model}, ${snapshot.ai.usage.inputTokens} tokens in / ${snapshot.ai.usage.outputTokens} out, $${snapshot.ai.costUsd})`);
  } else {
    const used = snapshot.ai.usage ? ` [${snapshot.ai.usage.inputTokens} tokens in / ${snapshot.ai.usage.outputTokens} out, $${snapshot.ai.costUsd}]` : '';
    log(`AI brief: none (${snapshot.ai.error})${used}`);
  }
}

main().catch((err) => {
  console.error(redact(`Snapshot failed: ${err?.stack || err}`));
  process.exitCode = 1;
});
