// Builds the one Claude call per snapshot and checks what comes back.
// The model receives only the saved data. It describes; it never advises.
import { BRIEF_MAX_TOKENS, BRIEF_MODEL } from '../../murmur.config.mjs';
import { message } from './anthropic.mjs';

const SYSTEM = [
  'You write the daily market brief for MURMUR, an educational market-pulse dashboard for students and young professionals.',
  'Rules:',
  '1. Use only the data in the user message. Do not add outside facts, numbers, names, dates or events.',
  '2. Describe observed activity only. Never advise. Do not use the words buy, sell, hold, target, recommend, opportunity, undervalued or overvalued. Say rose, fell, gained, declined, led, lagged.',
  '3. Plain English a first-year business student can follow. Measured and factual. No hype, no exclamation marks, no predictions.',
  '4. If a data block is marked unavailable, leave it out. Never guess a value.',
  '5. Index figures are ETF proxies (SPY, QQQ, DIA, IWM). Refer to them as the index they stand for.',
  '6. Social chatter measures attention, not direction. Never imply chatter predicts a price move.',
  '7. Return one JSON object that matches the schema exactly. No markdown, no code fences, no commentary.',
].join('\n');

const OPEN_SCHEMA = `{
  "headline": string,            // at most 10 words
  "summary": string,             // 2 to 3 sentences linking index moves, rates and sector leadership as of the prior close
  "catalyst": string,            // at most 25 words: the main scheduled release or reported driver found in the data
  "watch": [                     // 2 or 3 items, most important first
    { "title": string, "why": string }   // title at most 8 words; why at most 28 words in plain English
  ],
  "themes": [                    // 2 to 4 recurring storylines found in the headlines
    { "theme": string, "frame": string, "headlineIds": [string] }  // theme at most 6 words; frame at most 24 words; 2 to 4 ids from the headlines list
  ],
  "chatter": [                   // one entry per ticker in the "chatter" data, in the same order; an empty array if there is none
    { "ticker": string, "note": string, "caution": string }   // note at most 24 words on what the counts show; caution at most 16 words on what they cannot show
  ]
}`;

const CLOSE_SCHEMA = `{
  "headline": string,            // at most 10 words
  "summary": string,             // 2 to 3 sentences on what the session did: index moves versus the open, sector winners and losers, rates
  "catalyst": string,            // at most 25 words: what the data suggests drove the session
  "changes": [string],           // 2 or 3 items, each at most 24 words: what differed from the morning brief
  "watch": [                     // 2 or 3 items for the next session, drawn from the calendar and headlines
    { "title": string, "why": string }
  ],
  "themes": [
    { "theme": string, "frame": string, "headlineIds": [string] }
  ],
  "chatter": [                   // one entry per ticker in the "chatter" data, in the same order; an empty array if there is none
    { "ticker": string, "note": string, "caution": string }   // note at most 24 words on what the counts show; caution at most 16 words on what they cannot show
  ]
}`;

/** Trim a snapshot down to what the model needs. Smaller input, lower cost. */
export function briefInput(snapshot, openSnapshot = null) {
  const block = (b, map) => (b?.ok ? map(b) : 'unavailable');
  const input = {
    mode: snapshot.mode,
    date: snapshot.date,
    indices: block(snapshot.indices, (b) => b.items.map((i) => ({
      index: i.label, last: i.last, changePct: i.changePct, changeFromOpenPct: i.changeFromOpenPct, asOf: b.asOf,
    }))),
    sectors: block(snapshot.sectors, (b) => b.items.map((s) => ({ sector: s.name, changePct: s.changePct }))),
    rates: block(snapshot.rates, (b) => b.items.map((r) => ({ name: r.label, value: r.value, unit: r.unit, change: r.change, asOf: r.date }))),
    calendar: block(snapshot.calendar, (b) => ({
      today: b.today.map((r) => r.name),
      upcoming: b.upcoming.map((r) => ({ date: r.date, name: r.name })),
      earningsToday: (b.earnings || []).map((e) => e.symbol),
    })),
    headlines: block(snapshot.headlines, (b) => b.items.map((h) => ({ id: h.id, source: h.source, title: h.title }))),
  };
  if (snapshot.signal?.ok) {
    input.chatter = snapshot.signal.flags.map((f) => ({
      ticker: f.ticker,
      name: f.name,
      tier: f.tierLabel,
      redditMentions: f.metrics.mentions,
      redditVsBaseline: f.metrics.mentionsRatio,
      wikipediaVsBaseline: f.metrics.wikiRatio,
      newsArticles24h: f.metrics.newsArticles,
      newsTone: f.metrics.newsToneLabel,
      priceChangePct: f.metrics.priceChangePct,
      priceSession: f.metrics.priceSession,
      loudChatterQuietNews: f.divergence,
      recentFilings: f.filings.map((x) => x.form),
    }));
  }
  if (snapshot.scorecard?.ok) input.morningFlagsScored = snapshot.scorecard.items;
  if (openSnapshot?.brief) {
    input.morningBrief = {
      headline: openSnapshot.brief.headline,
      summary: openSnapshot.brief.summary,
      watch: openSnapshot.brief.watch,
    };
  }
  return input;
}

// Words the brief may not contain. "target" is checked only in its price sense so "inflation target" passes.
const BANNED = /\b(buy|buys|buying|sell|sells|selling|recommend\w*|undervalued|overvalued|price targets?|target price|must[- ]own|top picks?)\b/i;

function strings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

/** Returns null when the brief is clean, or the offending word. */
export function languageProblem(brief) {
  for (const s of strings(brief)) {
    const m = s.match(BANNED);
    if (m) return m[0];
    if (s.includes('!')) return '!';
  }
  return null;
}

function parseJson(text) {
  const cleaned = text.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('model did not return a JSON object');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function shape(brief, mode, headlineIds, tickers) {
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const out = {
    headline: str(brief.headline),
    summary: str(brief.summary),
    catalyst: str(brief.catalyst),
    watch: (Array.isArray(brief.watch) ? brief.watch : []).slice(0, 3)
      .map((w) => ({ title: str(w?.title), why: str(w?.why) })).filter((w) => w.title && w.why),
    themes: (Array.isArray(brief.themes) ? brief.themes : []).slice(0, 4)
      .map((t) => ({
        theme: str(t?.theme),
        frame: str(t?.frame),
        headlineIds: (Array.isArray(t?.headlineIds) ? t.headlineIds : []).filter((id) => headlineIds.has(id)).slice(0, 4),
      })).filter((t) => t.theme && t.frame),
  };
  out.chatter = (Array.isArray(brief.chatter) ? brief.chatter : [])
    .map((c) => ({ ticker: str(c?.ticker).toUpperCase(), note: str(c?.note), caution: str(c?.caution) }))
    .filter((c) => c.ticker && c.note && tickers.has(c.ticker));
  if (mode === 'close') out.changes = (Array.isArray(brief.changes) ? brief.changes : []).map(str).filter(Boolean).slice(0, 3);
  if (!out.headline || !out.summary) throw new Error('brief is missing its headline or summary');
  return out;
}

/** Build the prompt for a snapshot. Exported so the model comparison can reuse the exact same input. */
export function buildPrompt(snapshot, openSnapshot = null) {
  const schema = snapshot.mode === 'close' ? CLOSE_SCHEMA : OPEN_SCHEMA;
  const label = snapshot.mode === 'close' ? 'Close Recap (after the 4:00 PM ET close)' : 'Open Brief (before the 9:30 AM ET open)';
  const user = [
    `Write the ${label} for ${snapshot.date}.`,
    'Return only JSON in this shape:',
    schema,
    'Data (the only facts you may use):',
    JSON.stringify(briefInput(snapshot, openSnapshot)),
  ].join('\n\n');
  return { system: SYSTEM, user };
}

/**
 * One call. Returns { brief, ai } where brief is null if the call failed or the language check did.
 * There is no retry: the budget is one call per snapshot.
 */
export async function writeBrief(snapshot, openSnapshot = null, model = BRIEF_MODEL) {
  const { system, user } = buildPrompt(snapshot, openSnapshot);
  const ai = { model, ok: false, billed: false, usage: null, costUsd: null, error: null };
  try {
    const res = await message({ model, system, user, maxTokens: BRIEF_MAX_TOKENS });
    ai.billed = true;
    ai.usage = { inputTokens: res.usage?.input_tokens ?? null, outputTokens: res.usage?.output_tokens ?? null };
    ai.costUsd = res.costUsd;
    if (res.stopReason === 'max_tokens') throw new Error('the model ran out of room before finishing the brief');
    const ids = new Set((snapshot.headlines?.items || []).map((h) => h.id));
    const tickers = new Set((snapshot.signal?.flags || []).map((f) => f.ticker));
    const brief = shape(parseJson(res.text), snapshot.mode, ids, tickers);
    const bad = languageProblem(brief);
    if (bad) {
      ai.error = `language check failed on "${bad}"; brief withheld`;
      return { brief: null, ai, raw: res.text };
    }
    ai.ok = true;
    return { brief, ai, raw: res.text };
  } catch (err) {
    ai.error = err.message;
    return { brief: null, ai, raw: null };
  }
}
