// Teaching layer: one or two plain lines per term, shown on hover or tap.

export const GLOSSARY = {
  etf: { term: 'ETF proxy', def: 'An exchange-traded fund that tracks an index. MURMUR shows the fund (for example SPY for the S&P 500) because free data covers funds, not the indices themselves.' },
  yield: { term: 'Yield', def: 'The yearly return a bond pays, as a percent. When bond prices fall, yields rise.' },
  t10: { term: '10-year Treasury yield', def: 'The interest rate on 10-year US government debt. It influences mortgage rates and how investors value shares.' },
  t2: { term: '2-year Treasury yield', def: 'The interest rate on 2-year US government debt. It moves with expectations for Federal Reserve rate decisions.' },
  bps: { term: 'Basis point', def: 'One hundredth of a percentage point. A move from 4.50% to 4.53% is 3 basis points.' },
  vix: { term: 'VIX', def: 'A measure of how much movement options traders expect in the S&P 500 over the next month. Higher readings mean more expected swings.' },
  wti: { term: 'WTI crude', def: 'West Texas Intermediate, the main US oil price benchmark, in dollars per barrel.' },
  gold: { term: 'Gold proxy', def: 'Gold is shown through the GLD fund, which holds gold. Its price is a fraction of an ounce, so read the change, not the level.' },
  sector: { term: 'Sector', def: 'A group of companies in the same line of business, such as energy or health care. Sector moves show where the day’s gains and losses were concentrated.' },
  breadth: { term: 'Breadth', def: 'How many shares are rising compared with falling. Broad gains are considered sturdier than gains driven by a few large companies.' },
  cpi: { term: 'CPI', def: 'Consumer Price Index: the main monthly measure of inflation for household goods and services.' },
  pce: { term: 'PCE', def: 'Personal Consumption Expenditures price index: the inflation measure the Federal Reserve watches most closely.' },
  ppi: { term: 'PPI', def: 'Producer Price Index: inflation measured at the wholesale level, before goods reach shoppers.' },
  jobs: { term: 'Employment Situation', def: 'The monthly jobs report: how many jobs were added and the unemployment rate. Often the most market-moving release of the month.' },
  claims: { term: 'Jobless claims', def: 'The weekly count of people filing for unemployment benefits. A timely read on layoffs.' },
  gdp: { term: 'GDP', def: 'Gross Domestic Product: the total value of goods and services produced. The broadest measure of economic growth.' },
  fomc: { term: 'FOMC', def: 'The Federal Open Market Committee, the group at the Federal Reserve that sets interest rates.' },
  retail: { term: 'Retail sales', def: 'Monthly spending at stores and online. A direct read on consumer demand.' },
  estimate: { term: 'Consensus estimate', def: 'The average forecast from economists or analysts before a release. Markets react to the gap between the estimate and the actual number.' },
  earnings: { term: 'Earnings', def: 'A company’s quarterly report of profit and revenue. Shares often move on how results compare with expectations.' },
  attention: { term: 'Attention', def: 'How much people are talking about or looking up a name. Attention can rise before or after a price move, and says nothing about direction.' },
  convergence: { term: 'Convergence', def: 'Several independent sources rising together for the same name. One source rising alone is weak evidence.' },
  divergence: { term: 'Divergence', def: 'Chatter is loud while news coverage is quiet: retail attention is running ahead of the headlines.' },
  postmove: { term: 'Post-move', def: 'The share price already moved sharply before the chatter rose. That is participation in a move, not anticipation of one.' },
  tone: { term: 'News tone', def: 'A score for whether recent articles about a company read positive or negative. It describes coverage, not the company’s prospects.' },
  mentions: { term: 'Reddit mentions', def: 'How many times a ticker was mentioned across investing communities in 24 hours, counted by ApeWisdom.' },
  pageviews: { term: 'Wikipedia pageviews', def: 'How many people opened the company’s Wikipedia article. A simple gauge of public curiosity.' },
  form8k: { term: 'Form 8-K', def: 'A filing companies must make with the SEC when something significant happens, such as a deal or an executive change.' },
  form4: { term: 'Form 4', def: 'A filing that reports when company insiders trade the company’s own shares.' },
  baseline: { term: 'Baseline', def: 'What is normal for that name. A spike only means something compared with the usual level.' },
};

// Calendar release names -> glossary keys.
const RELEASE_TERMS = [
  [/consumer price index/i, 'cpi'],
  [/producer price index/i, 'ppi'],
  [/personal income and outlays/i, 'pce'],
  [/employment situation/i, 'jobs'],
  [/unemployment insurance weekly claims/i, 'claims'],
  [/gross domestic product/i, 'gdp'],
  [/fomc|economic projections/i, 'fomc'],
  [/retail and food services/i, 'retail'],
];

export function termForRelease(name) {
  const hit = RELEASE_TERMS.find(([re]) => re.test(name || ''));
  return hit ? hit[1] : null;
}

// Rate ids -> glossary keys.
export const RATE_TERMS = { DGS10: 't10', DGS2: 't2', VIXCLS: 'vix', DCOILWTICO: 'wti', GLD: 'gold' };
