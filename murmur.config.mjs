// One place for the settings a person might want to change.

// The model that writes the two daily briefs. This is the single setting: change it here and nowhere else.
// Options: 'claude-haiku-5-5' | 'claude-sonnet-5-5' | 'claude-opus-5-5'
export const BRIEF_MODEL = 'claude-sonnet-5-5';

// Hard ceiling on one call's output (the model's thinking counts toward it), which caps what a call can cost.
// At Sonnet 5.5 prices the worst case is about 4 cents a call.
export const BRIEF_MAX_TOKENS = 4000;

// Where published snapshots live. The site reads them through its own /data/ path.
export const REPO = { owner: 'jackrickards84', name: 'murmur', dataBranch: 'data' };

// Index proxies: the free quote plan covers US-listed ETFs, not the indices themselves.
export const INDICES = [
  { symbol: 'SPY', label: 'S&P 500', proxy: 'SPY ETF' },
  { symbol: 'QQQ', label: 'Nasdaq 100', proxy: 'QQQ ETF' },
  { symbol: 'DIA', label: 'Dow Jones Industrial', proxy: 'DIA ETF' },
  { symbol: 'IWM', label: 'Russell 2000', proxy: 'IWM ETF' },
];

// S&P 500 sectors through the Select Sector SPDR ETFs.
export const SECTORS = [
  { symbol: 'XLK', name: 'Information Technology' },
  { symbol: 'XLV', name: 'Health Care' },
  { symbol: 'XLF', name: 'Financials' },
  { symbol: 'XLY', name: 'Consumer Discretionary' },
  { symbol: 'XLC', name: 'Communication Services' },
  { symbol: 'XLI', name: 'Industrials' },
  { symbol: 'XLP', name: 'Consumer Staples' },
  { symbol: 'XLE', name: 'Energy' },
  { symbol: 'XLU', name: 'Utilities' },
  { symbol: 'XLRE', name: 'Real Estate' },
  { symbol: 'XLB', name: 'Materials' },
];

// Gold has no free daily series in the sources used, so it is shown through the GLD ETF and labelled as a proxy.
export const GOLD_PROXY = { symbol: 'GLD', label: 'Gold', proxy: 'GLD ETF' };

// Live strip: six quotes a minute against Finnhub's 60-a-minute limit, shared by every visitor.
export const STRIP = ['SPY', 'QQQ', 'DIA', 'IWM', 'NVDA', 'AAPL'];

// Snapshot windows on the New York clock (24h). Scheduled runs outside a window do nothing.
export const WINDOWS = {
  open: { from: '08:30', to: '11:30' },
  close: { from: '16:10', to: '19:30' },
};

export const DISCLAIMER =
  'For research and informational purposes only. Not investment advice. Social signal measures attention, not direction.';

export const FRED_NOTICE =
  'This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.';

// News tone (Alpha Vantage NEWS_SENTIMENT). On 2026-12-16 the free key was told this is a premium endpoint,
// so it is switched off and no requests are spent on it. Set to true to try again if that changes.
export const NEWS_TONE_ENABLED = false;
