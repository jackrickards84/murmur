// Alpha Vantage NEWS_SENTIMENT: tone of news coverage per ticker.
// Free key: 25 requests a day. MURMUR budgets at most 10 per snapshot run.
// Docs: https://www.alphavantage.co/documentation/#news-sentiment
// Note: the API can echo the key back inside its rate-limit message, so every message is redacted.
import { getKey } from '../lib/env.mjs';
import { getJson, SourceError } from '../lib/http.mjs';

export const meta = { id: 'alphavantage', name: 'Alpha Vantage news sentiment', required: false, key: 'ALPHAVANTAGE_API_KEY' };

const BASE = 'https://www.alphavantage.co/query';

function avTime(iso) {
  // 20261216T0930 -> ISO
  if (!iso || iso.length < 13) return null;
  return `${iso.slice(0, 4)}-${iso.slice(4, 6)}-${iso.slice(6, 8)}T${iso.slice(9, 11)}:${iso.slice(11, 13)}:00Z`;
}

/**
 * One NEWS_SENTIMENT call.
 * Pass one ticker for a targeted read, or a topic (for example financial_markets) for a broad feed
 * whose per-ticker scores can be aggregated, which stretches the 25-a-day budget much further.
 */
export async function newsSentiment({ ticker, topics, limit = 50, timeFrom } = {}) {
  const k = getKey(meta.key);
  if (!k) throw new SourceError(`${meta.key} is not set`, { kind: 'missing_key' });
  const params = new URLSearchParams({ function: 'NEWS_SENTIMENT', limit: String(limit), sort: 'LATEST', apikey: k });
  if (ticker) params.set('tickers', ticker);
  if (topics) params.set('topics', topics);
  if (timeFrom) params.set('time_from', timeFrom);
  const json = await getJson(`${BASE}?${params}`);
  const notice = json.Information || json.Note;
  if (notice) throw new SourceError(`rate limit or plan notice: ${String(notice).slice(0, 140)}`, { kind: 'rate_limit' });
  if (json['Error Message']) throw new SourceError(String(json['Error Message']).slice(0, 140), { kind: 'http' });
  if (!Array.isArray(json.feed)) throw new SourceError('unexpected response shape (no feed array)', { kind: 'parse' });
  // Keep scores, title, source, time and link. Summaries are dropped on purpose.
  return json.feed.map((a) => ({
    title: a.title,
    source: a.source,
    time: avTime(a.time_published),
    link: a.url,
    overallScore: Number(a.overall_sentiment_score),
    overallLabel: a.overall_sentiment_label,
    tickers: (a.ticker_sentiment || []).map((t) => ({
      ticker: t.ticker,
      relevance: Number(t.relevance_score),
      score: Number(t.ticker_sentiment_score),
      label: t.ticker_sentiment_label,
    })),
  }));
}

/** Average tone per ticker across a feed, weighted by how relevant each article is to that ticker. */
export function aggregateByTicker(feed, { minRelevance = 0.1 } = {}) {
  const acc = new Map();
  for (const a of feed) {
    for (const t of a.tickers) {
      if (!(t.relevance >= minRelevance)) continue;
      const cur = acc.get(t.ticker) || { ticker: t.ticker, articles: 0, weight: 0, sum: 0 };
      cur.articles += 1;
      cur.weight += t.relevance;
      cur.sum += t.score * t.relevance;
      acc.set(t.ticker, cur);
    }
  }
  return [...acc.values()]
    .map((c) => ({ ticker: c.ticker, articles: c.articles, tone: +(c.sum / c.weight).toFixed(3) }))
    .sort((a, b) => b.articles - a.articles);
}

export async function smoke() {
  // One call only: the free key allows 25 a day.
  const feed = await newsSentiment({ topics: 'financial_markets', limit: 50 });
  const agg = aggregateByTicker(feed);
  const lines = [`Articles returned: ${feed.length} (1 of 25 daily requests used)`];
  lines.push(`Tickers with coverage in this feed: ${agg.length}`);
  for (const t of agg.slice(0, 5)) lines.push(`  ${t.ticker.padEnd(6)} ${String(t.articles).padStart(3)} articles, average tone ${t.tone >= 0 ? '+' : ''}${t.tone}`);
  return lines;
}
