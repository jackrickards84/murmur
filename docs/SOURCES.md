# Data sources: what was checked, and when

Checked on 2026-12-16 against each provider's own pages where they could be read, and against live
calls where no key was needed. Free limits change, so re-check before relying on any row.

| Source | Used for | Free limit (checked) | Status on 2026-12-16 | Fallback |
|---|---|---|---|---|
| FRED | 10Y and 2Y yields, VIX, WTI oil, release dates | Free key, 120 requests a minute | Terms read; live test waits on the key | US Treasury curve for yields |
| US Treasury yield curve | Fallback for yields | No key | Live: passed | None needed |
| Finnhub | Quotes (SPY, QQQ, DIA, IWM), news, earnings calendar, filings, insider transactions | 60 calls a minute, 30 a second | Limits read; live test waits on the key | RSS for headlines |
| RSS feeds | Headlines: title, source, time, link | No key | Live: WSJ, MarketWatch, Bloomberg, Yahoo passed; CNBC refused (403) | Finnhub market news |
| Alpha Vantage NEWS_SENTIMENT | News tone per ticker | 25 requests a day | Limit read; live test waits on the key | Mark unavailable |
| ApeWisdom | Reddit mention counts | No key, rate limited | Live: passed (100 tickers) | Mark unavailable |
| Wikipedia pageviews | Attention signal | No key; rate limits enforced since 2026 | Live: refused with 429 from the build machine | Mark unavailable |
| SEC EDGAR | Filings as corroboration | 10 requests a second; contact email required | Policy read; live test waits on a contact email | Finnhub filings |
| Anthropic API | Two briefs a day | Paid per token | Prices read; live test waits on the key | Snapshot is saved without a brief |

## Findings that change the plan

1. **Finnhub's economic calendar is a premium endpoint.** The free plan does not include it, so MURMUR
   builds the calendar from FRED release dates. FRED knows when a release is due but carries no
   consensus estimates, so the calendar shows release names and dates, and actual values only where
   FRED publishes the series. The "estimates" column from the plan cannot be filled from a free source.
2. **Netlify's free plan is now credit based** for accounts created on or after 2025-09-04: 300 credits
   a month, and each production deploy costs 15. Two snapshot commits every weekday would mean about
   44 deploys and 660 credits a month, more than double the allowance, and the site is paused when
   credits run out. So snapshots must not trigger a deploy. MURMUR stores snapshots on a separate
   `data` branch that Netlify does not build, and the site reads them through its own `/data/` path.
3. **Alpha Vantage's `tickers` filter narrows results rather than batching them**, so one request per
   ticker would burn the daily allowance. MURMUR makes one broad request per run and aggregates tone
   per ticker from it, then spends a few targeted requests on flagged names.
4. **Gold has no confirmed free daily series yet.** The plan lists gold beside 10Y, 2Y, VIX and oil.
   Those four come from FRED; gold is planned as the GLD ETF quote from Finnhub, labelled as a proxy,
   and will be confirmed once the keys are available.

## Terms to be aware of (for Jack to judge)

- **FRED.** The API terms require this notice wherever the data is shown: "This product uses the FRED®
  API but is not endorsed or certified by the Federal Reserve Bank of St. Louis." VIX is a CBOE series
  that FRED labels as copyrighted with citation required, so it is shown as "Source: CBOE via FRED".
  FRED's general terms also discourage storing its content; MURMUR saves only the handful of values
  in each snapshot. Yields can come straight from the US Treasury instead if that is a concern.
- **Finnhub.** Third-party summaries describe the free plan as personal, non-commercial use. Finnhub's
  own terms page could not be read during the build, so whether quotes may be shown on a public
  educational site is unconfirmed. MURMUR is free and non-commercial, shows delayed-tolerant ETF
  quotes, and never redistributes raw data. Worth an email to Finnhub before promoting the site widely.
- **Alpha Vantage.** The licence is for personal, non-commercial use. MURMUR shows derived tone
  scores, not the feed.
- **Dow Jones (WSJ, MarketWatch) RSS.** Their terms limit RSS content to individual, non-commercial
  use. MURMUR shows the headline, source, time and a link back, never article text.
- **Wikimedia.** Asks for a descriptive User-Agent with contact details and enforces rate limits.
  Pageview data is CC0.
- **SEC EDGAR.** Public domain. Automated clients must declare a User-Agent with a contact email and
  stay under 10 requests a second.
- **ApeWisdom.** Unofficial and run by a small operator. No published terms were found for the API.
  MURMUR shows counts only and links to Reddit search; it never calls Reddit or shows posts.
- **Reddit.** Not used. No Reddit API calls and no scraping.

## Model prices (USD per million tokens, standard API)

| Model | Input | Output |
|---|---|---|
| Claude Haiku 5.5 (prompts up to 100,000 tokens) | $0.10 | $0.50 |
| Claude Sonnet 5.5 | $2 | $10 |
| Claude Opus 5.5 | $4 | $20 |

## GitHub Actions

Scheduled workflows are free on public repositories, run on UTC, can start late at busy times, and are
switched off after 60 days without repository activity. The job checks the New York clock itself, and
its own snapshot commits keep the repository active.
