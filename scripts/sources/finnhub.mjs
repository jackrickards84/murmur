// Finnhub: quotes (ETF proxies for the indices), market and company news, earnings calendar,
// SEC filings, insider transactions. Free plan: 60 calls a minute, 30 a second.
// Docs: https://finnhub.io/docs/api
// The key travels in a header, never in the URL, so it cannot end up in a log line.
import { getKey } from '../lib/env.mjs';
import { getJson, SourceError } from '../lib/http.mjs';

export const meta = { id: 'finnhub', name: 'Finnhub', required: true, key: 'FINNHUB_API_KEY' };

const BASE = 'https://finnhub.io/api/v1';

// Index proxies: the free plan quotes US-listed ETFs, not the indices themselves.
export const INDEX_PROXIES = [
  { symbol: 'SPY', label: 'S&P 500', note: 'SPY ETF' },
  { symbol: 'QQQ', label: 'Nasdaq 100', note: 'QQQ ETF' },
  { symbol: 'DIA', label: 'Dow Jones Industrial', note: 'DIA ETF' },
  { symbol: 'IWM', label: 'Russell 2000', note: 'IWM ETF' },
];

async function call(path, params = {}) {
  const k = getKey(meta.key);
  if (!k) throw new SourceError(`${meta.key} is not set`, { kind: 'missing_key' });
  const q = new URLSearchParams(params).toString();
  try {
    return await getJson(`${BASE}${path}${q ? `?${q}` : ''}`, { headers: { 'X-Finnhub-Token': k } });
  } catch (err) {
    if (err.status === 403 || /don't have access|premium/i.test(err.message)) {
      throw new SourceError(`${path} is not on the free plan (HTTP ${err.status ?? 403})`, { status: err.status, kind: 'premium' });
    }
    throw err;
  }
}

/** One quote. c = last, d = change, dp = percent change, pc = prior close, o/h/l = day range. */
export async function quote(symbol) {
  const q = await call('/quote', { symbol });
  if (!q || typeof q.c !== 'number' || q.c === 0) {
    throw new SourceError(`${symbol}: empty quote`, { kind: 'parse' });
  }
  return {
    symbol,
    last: q.c,
    change: q.d,
    changePct: q.dp,
    open: q.o,
    high: q.h,
    low: q.l,
    prevClose: q.pc,
    asOf: q.t ? new Date(q.t * 1000).toISOString() : null,
  };
}

/** General market news: headline, source, time and link only. No summaries are kept. */
export async function marketNews(limit = 20) {
  const rows = await call('/news', { category: 'general' });
  return (rows || []).slice(0, limit).map((n) => ({
    title: n.headline,
    source: n.source,
    time: n.datetime ? new Date(n.datetime * 1000).toISOString() : null,
    link: n.url,
    related: n.related || '',
  }));
}

export async function companyNews(symbol, from, to, limit = 20) {
  const rows = await call('/company-news', { symbol, from, to });
  return (rows || []).slice(0, limit).map((n) => ({
    title: n.headline,
    source: n.source,
    time: n.datetime ? new Date(n.datetime * 1000).toISOString() : null,
    link: n.url,
  }));
}

export async function earningsCalendar(from, to) {
  const json = await call('/calendar/earnings', { from, to });
  return (json?.earningsCalendar || []).map((e) => ({
    date: e.date,
    symbol: e.symbol,
    hour: e.hour, // bmo = before market open, amc = after market close
    epsEstimate: e.epsEstimate ?? null,
    epsActual: e.epsActual ?? null,
    revenueEstimate: e.revenueEstimate ?? null,
    revenueActual: e.revenueActual ?? null,
  }));
}

export async function filings(symbol, from) {
  const rows = await call('/stock/filings', from ? { symbol, from } : { symbol });
  return (rows || []).slice(0, 20).map((f) => ({ form: f.form, filedDate: f.filedDate, link: f.reportUrl || f.filingUrl }));
}

export async function insiderTransactions(symbol, from) {
  const json = await call('/stock/insider-transactions', from ? { symbol, from } : { symbol });
  return (json?.data || []).slice(0, 20).map((t) => ({
    name: t.name, change: t.change, code: t.transactionCode, date: t.transactionDate, filingDate: t.filingDate,
  }));
}

/** Premium on Finnhub. Kept only so the smoke test can prove it and the calendar can explain itself. */
export async function economicCalendar() {
  const json = await call('/calendar/economic');
  return json?.economicCalendar || [];
}

export async function smoke() {
  const lines = [];
  for (const p of INDEX_PROXIES) {
    const q = await quote(p.symbol);
    lines.push(`${p.symbol} (${p.label} proxy)  ${q.last}  ${q.change >= 0 ? '+' : ''}${q.change} (${q.changePct >= 0 ? '+' : ''}${q.changePct?.toFixed(2)}%)  prior close ${q.prevClose}  as of ${q.asOf}`);
  }
  const news = await marketNews(3);
  lines.push(`Market news items: ${news.length} shown of feed`);
  for (const n of news) lines.push(`  [${n.source}] ${n.title}`);
  const today = new Date().toISOString().slice(0, 10);
  const week = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const earn = await earningsCalendar(today, week);
  lines.push(`Earnings scheduled in the next 7 days: ${earn.length}`);
  try {
    const eco = await economicCalendar();
    lines.push(`Economic calendar: ${eco.length} rows (unexpected: this was premium when checked on 2026-12-16)`);
  } catch (err) {
    lines.push(`Economic calendar: not available on the free plan (${err.message}). MURMUR uses FRED release dates instead.`);
  }
  return lines;
}
