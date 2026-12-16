// SEC EDGAR: recent company filings (8-K, Form 4 and others) as corroboration. Free, no key.
// Fair access: at most 10 requests a second and a declared User-Agent with a contact email.
// https://www.sec.gov/os/accessing-edgar-data
import { contact, userAgent } from '../lib/env.mjs';
import { getJson, SourceError } from '../lib/http.mjs';

export const meta = { id: 'edgar', name: 'SEC EDGAR', required: false, key: null };

function headers() {
  if (!contact()) {
    throw new SourceError('MURMUR_CONTACT_EMAIL is not set; SEC requires a contact email in the User-Agent', { kind: 'missing_key' });
  }
  return { 'User-Agent': userAgent(), 'Accept-Encoding': 'gzip, deflate' };
}

let tickerMap = null;

/** Ticker -> zero-padded 10-digit CIK, from the SEC's own mapping file. */
export async function cikFor(ticker) {
  if (!tickerMap) {
    const json = await getJson('https://www.sec.gov/files/company_tickers.json', { headers: headers() });
    tickerMap = new Map(Object.values(json).map((r) => [String(r.ticker).toUpperCase(), { cik: String(r.cik_str).padStart(10, '0'), name: r.title }]));
  }
  return tickerMap.get(ticker.toUpperCase()) || null;
}

/** Recent filings for a ticker, newest first. Links point to the SEC's own pages. */
export async function recentFilings(ticker, { forms = null, since = null, limit = 10 } = {}) {
  const hit = await cikFor(ticker);
  if (!hit) throw new SourceError(`${ticker}: no CIK found`, { kind: 'parse' });
  const json = await getJson(`https://data.sec.gov/submissions/CIK${hit.cik}.json`, { headers: headers() });
  const r = json?.filings?.recent;
  if (!r?.form) throw new SourceError(`${ticker}: unexpected response shape`, { kind: 'parse' });
  const cikInt = String(Number(hit.cik));
  const rows = r.form.map((form, i) => ({
    form,
    filed: r.filingDate[i],
    link: `https://www.sec.gov/Archives/edgar/data/${cikInt}/${r.accessionNumber[i].replaceAll('-', '')}/${r.primaryDocument[i]}`,
  }));
  return {
    ticker: ticker.toUpperCase(),
    company: hit.name,
    filings: rows
      .filter((f) => (!forms || forms.includes(f.form)) && (!since || f.filed >= since))
      .slice(0, limit),
  };
}

export async function smoke() {
  const res = await recentFilings('AAPL', { limit: 4 });
  const lines = [`${res.ticker} (${res.company}): ${res.filings.length} most recent filings`];
  for (const f of res.filings) lines.push(`  ${f.filed}  ${f.form}`);
  return lines;
}
