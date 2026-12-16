// The Murmur signal: where is attention rising across independent sources, and is news keeping up?
// It measures attention, not direction, and never suggests a trade.
//
// Definitions (kept deliberately simple and stated on the page):
//   Reddit spike     mentions >= 30 in 24h AND >= 1.8x baseline.
//                    Baseline = MURMUR's own trailing 7-day average once 3+ days are stored,
//                    otherwise ApeWisdom's count from 24 hours earlier.
//   Wikipedia spike  yesterday's pageviews >= 500 AND >= 1.5x the prior 7-day average.
//   News elevated    >= 5 company-news articles in the last 24h (Finnhub).
//   News quiet       <= 1 article in the last 24h.
//   News tone        Alpha Vantage's score when that service is available; shown, never counted.
//   Post-move        the share price already moved 5% or more in the session measured.
//   Divergence       Reddit spike while news is quiet: retail attention ahead of the headlines.
//   Scorecard        at the close, a morning flag "moved" if it finished 3% or more from the prior close.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEWS_TONE_ENABLED } from '../../murmur.config.mjs';
import { soft, SourceError } from './http.mjs';
import { addDays } from './time.mjs';
import * as alphavantage from '../sources/alphavantage.mjs';
import * as edgar from '../sources/edgar.mjs';
import * as finnhub from '../sources/finnhub.mjs';
import * as wikipedia from '../sources/wikipedia.mjs';

export const RULES = {
  redditMinMentions: 30,
  redditRatio: 1.8,
  baselineMinDays: 3,
  wikiMinViews: 500,
  wikiRatio: 1.5,
  newsElevated: 5,
  newsQuiet: 1,
  newsRelevance: 0.3,
  postMovePct: 5,
  scorecardMovePct: 3,
  maxCandidates: 8,
};

// Funds and index products are left out: the signal is about individual names.
const NOT_A_COMPANY = new Set(['SPY', 'QQQ', 'IWM', 'DIA', 'VOO', 'VTI', 'VT', 'TQQQ', 'SQQQ', 'SOXL', 'SOXS', 'SPXL', 'SPXS', 'UVXY', 'VXX', 'GLD', 'SLV', 'TLT', 'SCHD', 'JEPI', 'JEPQ', 'ARKK', 'XLK', 'XLF', 'XLE', 'SMH', 'SOXX', 'IBIT', 'BITO', 'QQQM', 'VGT', 'SPXU', 'TNA', 'TZA', 'USO', 'UNG', 'SPLG', 'VYM', 'RSP']);

// Wikipedia article titles for names that come up often. Anything else falls back to the cleaned company name.
const WIKI_TITLES = {
  NVDA: 'Nvidia', AMD: 'AMD', MU: 'Micron Technology', TSLA: 'Tesla, Inc.', AAPL: 'Apple Inc.', MSFT: 'Microsoft',
  AMZN: 'Amazon (company)', GOOGL: 'Alphabet Inc.', GOOG: 'Alphabet Inc.', META: 'Meta Platforms', NFLX: 'Netflix',
  PLTR: 'Palantir Technologies', INTC: 'Intel', AVGO: 'Broadcom', ORCL: 'Oracle Corporation', ADBE: 'Adobe Inc.',
  CRM: 'Salesforce', COIN: 'Coinbase', MSTR: 'Strategy Inc.', HOOD: 'Robinhood Markets', SOFI: 'SoFi', GME: 'GameStop',
  AMC: 'AMC Theatres', RDDT: 'Reddit', UBER: 'Uber', DIS: 'The Walt Disney Company', BA: 'Boeing', F: 'Ford Motor Company',
  GM: 'General Motors', NKE: 'Nike, Inc.', SBUX: 'Starbucks', WMT: 'Walmart', TGT: 'Target Corporation', COST: 'Costco',
  JPM: 'JPMorgan Chase', BAC: 'Bank of America', GS: 'Goldman Sachs', V: 'Visa Inc.', PYPL: 'PayPal', SHOP: 'Shopify',
  SNOW: 'Snowflake Inc.', CRWD: 'CrowdStrike', NET: 'Cloudflare', SMCI: 'Supermicro', ARM: 'Arm Holdings', TSM: 'TSMC',
  ASML: 'ASML Holding', QCOM: 'Qualcomm', DELL: 'Dell Technologies', IBM: 'IBM', CSCO: 'Cisco', LLY: 'Eli Lilly and Company',
  NVO: 'Novo Nordisk', PFE: 'Pfizer', MRNA: 'Moderna', UNH: 'UnitedHealth Group', HIMS: 'Hims & Hers Health', XOM: 'ExxonMobil',
  CVX: 'Chevron Corporation', OXY: 'Occidental Petroleum', RIVN: 'Rivian', LCID: 'Lucid Motors', NIO: 'Nio Inc.',
  BABA: 'Alibaba Group', SPCE: 'Virgin Galactic', RKLB: 'Rocket Lab', ASTS: 'AST SpaceMobile', IONQ: 'IonQ', SOUN: 'SoundHound',
  CVNA: 'Carvana', DKNG: 'DraftKings', ABNB: 'Airbnb', SNAP: 'Snap Inc.', PINS: 'Pinterest', SPOT: 'Spotify', ROKU: 'Roku, Inc.',
  CELH: 'Celsius Holdings', CMG: 'Chipotle Mexican Grill', LULU: 'Lululemon', OKLO: 'Oklo Inc.', BRK: 'Berkshire Hathaway',
  'BRK.B': 'Berkshire Hathaway', UNP: 'Union Pacific Railroad', T: 'AT&T', VZ: 'Verizon', KO: 'The Coca-Cola Company', PEP: 'PepsiCo',
};

function readJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}

function cleanName(name) {
  return String(name || '')
    .replace(/&amp;/g, '&')
    .replace(/\b(Inc\.?|Corp\.?|Corporation|Holdings?|Ltd\.?|PLC|Co\.?|Company|Class [A-C]|Common Stock|Group)\b/gi, '')
    .replace(/[,.]+\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const round = (n, d = 2) => (typeof n === 'number' && Number.isFinite(n) ? +n.toFixed(d) : null);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function toneLabel(score) {
  if (typeof score !== 'number' || Number.isNaN(score)) return null;
  if (score <= -0.35) return 'negative';
  if (score <= -0.15) return 'leaning negative';
  if (score < 0.15) return 'neutral';
  if (score < 0.35) return 'leaning positive';
  return 'positive';
}

const TIERS = {
  three: 'Three-source',
  two: 'Two-source',
  single: 'Single-source',
  post: 'Post-move',
};

/** Store today's mention counts and return each ticker's baseline from earlier days. */
function mentionHistory(outDir, date, rows) {
  const dir = join(outDir, 'history');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'mentions.json');
  const hist = readJson(path, {});
  const prior = Object.keys(hist).filter((d) => d < date).sort().slice(-7);
  const baseline = (ticker) => {
    const vals = prior.map((d) => hist[d][ticker]).filter((v) => typeof v === 'number');
    return vals.length >= RULES.baselineMinDays ? { value: mean(vals), days: vals.length } : null;
  };
  hist[date] = Object.fromEntries(rows.map((r) => [r.ticker, r.mentions]));
  const keep = Object.keys(hist).sort().slice(-14);
  writeFileSync(path, `${JSON.stringify(Object.fromEntries(keep.map((k) => [k, hist[k]])))}\n`);
  return { baseline, daysStored: prior.length };
}

function avTimeFrom(hoursAgo = 24) {
  const d = new Date(Date.now() - hoursAgo * 3600e3);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

function links(ticker, wikiTitle) {
  const out = [
    { label: 'Reddit search', url: `https://www.reddit.com/search/?q=%24${encodeURIComponent(ticker)}` },
    { label: 'News', url: `https://news.google.com/search?q=${encodeURIComponent(`${ticker} stock`)}` },
    { label: 'SEC filings', url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(ticker)}&type=&dateb=&owner=include&count=40` },
  ];
  if (wikiTitle) out.push({ label: 'Wikipedia', url: `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle.replaceAll(' ', '_'))}` });
  return out;
}

/**
 * Compute the signal for one snapshot.
 * `mentions` is the soft() result of apewisdom.topMentions(). Every other source is optional:
 * a source that fails is recorded as unavailable and simply cannot count toward a tier.
 */
export async function computeSignal({ date, mode, mentions, outDir, disabled = new Set() }) {
  const sources = [];
  const guard = (id, fn) => soft(id, async () => {
    if (disabled.has(id)) throw new SourceError('disabled for this run', { kind: 'disabled' });
    return fn();
  });

  if (!mentions?.ok) {
    return {
      signal: { ok: false, error: `Reddit mention counts unavailable: ${mentions?.error || 'no data'}`, rules: RULES, flags: [] },
      sources,
    };
  }

  // 1. Candidates: names whose Reddit mentions spiked against their baseline.
  const rows = mentions.data.filter((r) => !NOT_A_COMPANY.has(r.ticker));
  const { baseline, daysStored } = mentionHistory(outDir, date, mentions.data);
  const candidates = rows
    .map((r) => {
      const own = baseline(r.ticker);
      const base = own ? own.value : r.mentions24hAgo;
      const ratio = base && base > 0 ? r.mentions / base : null;
      return {
        ...r,
        baseline: round(base, 1),
        baselineKind: own ? `${own.days}-day average` : '24 hours earlier',
        ratio: round(ratio, 2),
      };
    })
    .filter((r) => r.mentions >= RULES.redditMinMentions && r.ratio !== null && r.ratio >= RULES.redditRatio)
    .sort((a, b) => b.ratio * Math.log10(b.mentions) - a.ratio * Math.log10(a.mentions))
    .slice(0, RULES.maxCandidates);

  // 2. For each candidate: Wikipedia attention, news coverage and tone, price move, recent filings.
  const status = { wikipedia: { ok: 0, fail: 0, error: null }, news: { ok: 0, fail: 0, error: null }, alphavantage: { ok: 0, fail: 0, error: null }, finnhub: { ok: 0, fail: 0, error: null }, edgar: { ok: 0, fail: 0, error: null } };
  const tally = (id, r) => { if (r.ok) status[id].ok += 1; else { status[id].fail += 1; status[id].error = r.error; } return r; };
  const since = addDays(date, -5);
  const flags = [];

  for (const c of candidates) {
    const wikiTitle = WIKI_TITLES[c.ticker] || cleanName(c.name) || null;
    // Sequential on purpose: polite to the free services, and Alpha Vantage allows only a few calls a minute.
    const wiki = wikiTitle ? tally('wikipedia', await guard('wikipedia', () => wikipedia.pageviews(wikiTitle, 8))) : { ok: false };
    const coverage = tally('news', await guard('finnhub', () => finnhub.companyNews(c.ticker, addDays(date, -1), date, 250)));
    const news = !NEWS_TONE_ENABLED ? { ok: false }
      : status.alphavantage.fail > 0 && status.alphavantage.ok === 0
      ? { ok: false, error: status.alphavantage.error } // first call failed (limit, key or plan): do not burn more requests
      : tally('alphavantage', await guard('alphavantage', () => alphavantage.newsSentiment({ ticker: c.ticker, limit: 50, timeFrom: avTimeFrom(24) })));
    const quote = tally('finnhub', await guard('finnhub', () => finnhub.quote(c.ticker)));
    const filed = status.edgar.fail > 0 && status.edgar.ok === 0
      ? { ok: false }
      : tally('edgar', await guard('edgar', () => edgar.recentFilings(c.ticker, { forms: ['8-K', '4', '10-Q', '10-K', 'SC 13D', 'SC 13G'], since, limit: 4 })));

    // Wikipedia
    let wikiViews = null, wikiBase = null, wikiRatio = null, wikiFiring = null;
    if (wiki.ok && wiki.data.length >= 4) {
      const last = wiki.data.at(-1);
      const prior = wiki.data.slice(0, -1).map((d) => d.views);
      wikiViews = last.views;
      wikiBase = round(mean(prior), 0);
      wikiRatio = wikiBase ? round(wikiViews / wikiBase, 2) : null;
      wikiFiring = wikiViews >= RULES.wikiMinViews && wikiRatio !== null && wikiRatio >= RULES.wikiRatio;
    }

    // News coverage (Finnhub company news, last 24 hours) and tone (Alpha Vantage, when available)
    let newsArticles = null, newsTone = null, newsFiring = null;
    if (coverage.ok) {
      const cutoff = Date.now() - 24 * 3600e3;
      newsArticles = coverage.data.filter((a) => a.time && Date.parse(a.time) >= cutoff).length;
      newsFiring = newsArticles >= RULES.newsElevated;
    }
    if (news.ok) {
      const relevant = news.data
        .map((a) => a.tickers.find((t) => t.ticker === c.ticker))
        .filter((t) => t && t.relevance >= RULES.newsRelevance);
      const w = relevant.reduce((sum, t) => sum + t.relevance, 0);
      newsTone = w ? round(relevant.reduce((sum, t) => sum + t.score * t.relevance, 0) / w, 3) : null;
    }

    const priceChangePct = quote.ok ? round(quote.data.changePct, 2) : null;
    const moved = priceChangePct !== null && Math.abs(priceChangePct) >= RULES.postMovePct;
    const sourceState = { reddit: true, wikipedia: wikiFiring, news: newsFiring };
    const firing = Object.values(sourceState).filter((v) => v === true).length;
    const tier = moved ? 'post' : firing >= 3 ? 'three' : firing === 2 ? 'two' : 'single';
    const divergence = newsArticles !== null && newsArticles <= RULES.newsQuiet;

    flags.push({
      ticker: c.ticker,
      name: cleanName(c.name) || c.ticker,
      tier,
      tierLabel: TIERS[tier],
      sources: sourceState, // true = rising, false = not rising, null = source unavailable
      sourcesFiring: firing,
      divergence,
      reading: moved ? 'participation' : 'anticipation', // chatter after a completed move is participation
      metrics: {
        mentions: c.mentions,
        mentionsBaseline: c.baseline,
        mentionsBaselineKind: c.baselineKind,
        mentionsRatio: c.ratio,
        redditRank: c.rank,
        wikiViews,
        wikiBaseline: wikiBase,
        wikiRatio,
        newsArticles,
        newsTone,
        newsToneLabel: toneLabel(newsTone),
        priceChangePct,
        priceSession: mode === 'open' ? 'prior session' : 'today',
      },
      filings: filed.ok ? filed.data.filings.map((f) => ({ form: f.form, filed: f.filed, link: f.link })) : [],
      links: links(c.ticker, wiki.ok ? wikiTitle : null),
    });
  }

  const order = { three: 0, two: 1, single: 2, post: 3 };
  flags.sort((a, b) => order[a.tier] - order[b.tier] || b.metrics.mentionsRatio - a.metrics.mentionsRatio);

  const names = { wikipedia: 'Wikipedia pageviews', news: 'Finnhub company news', alphavantage: 'Alpha Vantage news tone', finnhub: 'Finnhub quotes (signal)', edgar: 'SEC EDGAR' };
  for (const [id, s] of Object.entries(status)) {
    if (s.ok + s.fail === 0) continue;
    sources.push({ id: `signal:${id}`, name: names[id], ok: s.ok > 0, ms: null, error: s.ok > 0 ? null : s.error, calls: s.ok + s.fail });
  }

  return {
    signal: {
      ok: true,
      rules: RULES,
      universe: rows.length,
      baselineDaysStored: daysStored,
      baselineNote: daysStored >= RULES.baselineMinDays
        ? `Mentions are compared with MURMUR's own ${Math.min(daysStored, 7)}-day average.`
        : `MURMUR has ${daysStored} day${daysStored === 1 ? '' : 's'} of its own history, so mentions are compared with the count 24 hours earlier until 3 days are stored.`,
      available: { reddit: true, wikipedia: status.wikipedia.ok > 0, news: status.news.ok > 0, tone: status.alphavantage.ok > 0, price: status.finnhub.ok > 0, filings: status.edgar.ok > 0 },
      flags,
    },
    sources,
  };
}

/** At the close: check each morning flag against what the share actually did today. */
export async function scoreFlags({ openSnapshot, disabled = new Set() }) {
  const sources = [];
  const flags = openSnapshot?.signal?.ok ? openSnapshot.signal.flags : null;
  if (!flags) {
    return { scorecard: { ok: false, error: 'No Open Brief flags were saved for today, so there is nothing to score.' }, sources };
  }
  if (!flags.length) {
    return { scorecard: { ok: true, items: [], moved: 0, total: 0, threshold: RULES.scorecardMovePct, note: 'The Open Brief flagged no names today.' }, sources };
  }
  const items = [];
  let okCount = 0, lastError = null;
  for (const f of flags) {
    const q = await soft('finnhub', async () => {
      if (disabled.has('finnhub')) throw new SourceError('disabled for this run', { kind: 'disabled' });
      return finnhub.quote(f.ticker);
    });
    if (q.ok) okCount += 1; else lastError = q.error;
    const dayMovePct = q.ok ? round(q.data.changePct, 2) : null;
    const fromOpenPct = q.ok && q.data.open ? round(((q.data.last - q.data.open) / q.data.open) * 100, 2) : null;
    const moved = dayMovePct === null ? null : Math.abs(dayMovePct) >= RULES.scorecardMovePct;
    items.push({
      ticker: f.ticker,
      name: f.name,
      tier: f.tier,
      tierLabel: f.tierLabel,
      divergence: f.divergence,
      dayMovePct,
      fromOpenPct,
      moved,
      result: moved === null ? 'price unavailable' : moved ? 'moved' : 'little change',
    });
  }
  sources.push({ id: 'scorecard:finnhub', name: 'Finnhub quotes (scorecard)', ok: okCount > 0, ms: null, error: okCount > 0 ? null : lastError });
  const scored = items.filter((i) => i.moved !== null);
  return {
    scorecard: {
      ok: true,
      threshold: RULES.scorecardMovePct,
      total: scored.length,
      moved: scored.filter((i) => i.moved).length,
      note: `A flag counts as "moved" if the share finished ${RULES.scorecardMovePct}% or more from its prior close, in either direction. Attention is not direction.`,
      items,
    },
    sources,
  };
}

/** Running record of how often flags were followed by a move. Built up one close at a time. */
export function recordScorecard(outDir, date, scorecard) {
  if (!scorecard?.ok || !scorecard.total) return null;
  const dir = join(outDir, 'history');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'scorecard.json');
  const hist = existsSync(path) ? readJson(path, []) : [];
  const next = hist.filter((h) => h.date !== date);
  next.push({ date, total: scorecard.total, moved: scorecard.moved });
  next.sort((a, b) => a.date.localeCompare(b.date));
  writeFileSync(path, `${JSON.stringify(next)}\n`);
  const total = next.reduce((s, h) => s + h.total, 0);
  const moved = next.reduce((s, h) => s + h.moved, 0);
  return { days: next.length, total, moved };
}
