# Data sources: what was checked, and when

Checked on 2026-12-16 against each provider's own pages where they could be read, and against live
calls where no key was needed. Free limits change, so re-check before relying on any row.

| Source | Used for | Free limit (checked) | Live test on 2026-12-16 | Fallback |
|---|---|---|---|---|
| US Treasury yield curve | 10Y and 2Y yields (primary: fresher than FRED by a day) | No key | Passed | FRED yields |
| FRED | VIX, WTI oil, release dates; yields as fallback | Free key, 120 requests a minute | Passed | US Treasury for yields |
| Finnhub | Quotes (index, sector and gold ETFs), market and company news, earnings calendar | 60 calls a minute, 30 a second | Passed. Economic calendar confirmed premium (HTTP 403) | RSS for headlines |
| RSS feeds | Headlines: title, source, time, link | No key | Passed: WSJ, MarketWatch, Bloomberg, Yahoo, CNBC (CNBC refuses some networks) | Finnhub market news |
| ApeWisdom | Reddit mention counts | No key, rate limited | Passed (100 tickers) | Mark unavailable |
| Wikipedia pageviews | Attention signal | No key; contact details required; rate limits enforced | Passed from GitHub with a contact email; refused (429) without one | Mark unavailable |
| SEC EDGAR | Filings as corroboration | 10 requests a second; contact email required | Passed | None needed |
| Alpha Vantage NEWS_SENTIMENT | News tone per ticker | 25 requests a day | **Failed: the free key is told this is a premium endpoint.** Switched off | Finnhub company-news counts (coverage, no tone) |
| Anthropic API | Two briefs a day | Paid per token | Waits on the key | Snapshot is saved without a brief |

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
3. **Alpha Vantage's news sentiment is no longer free.** The live test returned a premium-endpoint
   notice for the free key, in both a broad request and the simplest single-ticker request. MURMUR
   now measures news coverage by counting Finnhub company-news articles in the last 24 hours. The
   positive or negative tone label from the plan is not shown. `NEWS_TONE_ENABLED` in
   `murmur.config.mjs` turns it back on if the endpoint reopens.
4. **Gold is shown through the GLD fund.** No free daily gold series was found in the sources used,
   so gold is the GLD quote from Finnhub, labelled as a proxy. Read its change, not its level.
5. **Yields come from the US Treasury first.** In the live test the Treasury's own curve was a day
   fresher than FRED's copy, so it is the primary source and FRED is the fallback.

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
