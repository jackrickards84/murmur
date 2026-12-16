import React, { useEffect, useMemo, useRef, useState } from 'react';
import './styles.css';
import { GLOSSARY, RATE_TERMS, termForRelease } from './glossary.js';
import { dayLabel, dir, num, nyClock, nyTime, nyToday, rateChange, rateValue, shortDate, signed } from './format.js';

// The page reads saved snapshot files and one cached quotes function. Nothing here calls an AI model
// or any third-party service, and no key ever reaches the browser.
export const DISCLAIMER =
  'For research and informational purposes only. Not investment advice. Social signal measures attention, not direction.';
const FRED_NOTICE = 'This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.';

async function loadJson(path) {
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || '';
    if (type.includes('text/html')) return null; // a missing file can fall through to the app shell
    return await res.json();
  } catch {
    return null;
  }
}

// ── teaching layer ──────────────────────────────────────────────
function Term({ k, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const g = GLOSSARY[k];
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  if (!g) return children;
  return (
    <button
      type="button" ref={ref} className="term-btn" aria-expanded={open}
      onClick={() => setOpen((v) => !v)} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
      onBlur={() => setOpen(false)} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
    >
      {children}
      {open && <span className="tip" role="tooltip"><b>{g.term}</b>{g.def}</span>}
    </button>
  );
}

function Block({ title, aside, ok = true, what, note, children }) {
  return (
    <div className="blk">
      <div className="blk-h"><span>{title}</span>{aside ? <small>{aside}</small> : null}</div>
      {ok ? children : <div className="unavail"><b>Unavailable.</b> {what || 'This source'} could not be reached for this snapshot. Everything else on the page is unaffected.</div>}
      {ok && note ? <div className="blk-note">{note}</div> : null}
    </div>
  );
}

// ── live strip ──────────────────────────────────────────────────
function LiveStrip({ live }) {
  const quotes = live?.quotes || [];
  const state = !live ? 'Loading' : live.ok === false ? 'Unavailable' : live.marketOpen ? 'Live' : 'Market closed';
  const sub = !live ? 'fetching prices' : live.ok === false ? 'live prices could not be reached'
    : live.marketOpen ? `refreshes each minute · ${nyTime(live.fetchedAt)} ET` : `last prices · ${nyTime(live.fetchedAt)} ET`;
  return (
    <div className="strip" aria-label="Live price strip">
      <div className="ls-tag">
        <b><i className={`ls-dot${live?.ok !== false && live?.marketOpen ? '' : ' off'}`} />{state.toUpperCase()}</b>
        <span>{sub}</span>
      </div>
      {quotes.map((q) => (
        <div className="ls" key={q.symbol}>
          <span className="ls-s">{q.symbol}</span>
          <span className="ls-v">{num(q.last)}</span>
          <span className={`ls-c ${dir(q.changePct)}`}>{signed(q.changePct, 2, '%')}</span>
        </div>
      ))}
    </div>
  );
}

// ── part one: market overview ───────────────────────────────────
function Summary({ snap }) {
  const b = snap.brief;
  const tag = snap.mode === 'close' ? 'Close recap' : 'Open brief';
  if (!b) {
    return (
      <div className="summary">
        <div className="sum-tag">{tag}</div>
        <h2 className="sum-head">The written brief is unavailable for this snapshot</h2>
        <p className="sum-body">The market data below was still saved and is shown as normal. The brief is written once per snapshot, so it will return with the next one.</p>
      </div>
    );
  }
  return (
    <div className="summary">
      <div className="sum-tag">{tag} · {dayLabel(snap.date)}</div>
      <h2 className="sum-head">{b.headline}</h2>
      <p className="sum-body">{b.summary}</p>
      {b.catalyst ? <p className="sum-watch"><span className="sum-k">Key catalyst</span>{b.catalyst}</p> : null}
      <div className="sum-meta">Written once by AI from the saved data on this page. It describes what happened; it is not advice.</div>
    </div>
  );
}

function Watch({ snap }) {
  const items = snap.brief?.watch || [];
  if (!items.length) return null;
  return (
    <Block title={snap.mode === 'close' ? 'What to watch next session' : 'What to watch today'} aside="ranked, in plain English">
      <ol className="watch">
        {items.map((w, i) => (
          <li key={w.title}>
            <span className="w-n">{String(i + 1).padStart(2, '0')}</span>
            <div><div className="w-t">{w.title}</div><div className="w-y">{w.why}</div></div>
          </li>
        ))}
      </ol>
    </Block>
  );
}

function Changes({ snap }) {
  const items = snap.brief?.changes || [];
  if (snap.mode !== 'close' || !items.length) return null;
  return (
    <Block title="What changed since the morning brief">
      <ul className="changes">{items.map((c) => <li key={c}>{c}</li>)}</ul>
    </Block>
  );
}

function Range({ i }) {
  if (![i.low, i.high, i.open, i.last].every((v) => typeof v === 'number') || i.high <= i.low) return <span />;
  const pos = (v) => `${Math.max(0, Math.min(100, ((v - i.low) / (i.high - i.low)) * 100))}%`;
  return (
    <span className="rng" title={`Day range ${num(i.low)} to ${num(i.high)} · open ${num(i.open)} · last ${num(i.last)}`}>
      <i className="r-o" style={{ left: pos(i.open) }} /><i className="r-l" style={{ left: pos(i.last) }} />
    </span>
  );
}

function Indices({ snap }) {
  const b = snap.indices;
  const close = snap.mode === 'close';
  return (
    <Block
      title={<Term k="etf">Major indices</Term>} ok={b?.ok} what="Index quotes"
      aside={b?.ok ? (close ? `session ending ${nyTime(b.asOf)} ET` : 'prior close') : null}
      note="Shown through ETF proxies (SPY, QQQ, DIA, IWM), so levels are fund prices, not index points. The bar marks the day’s range: grey tick is the open, teal tick is the last price."
    >
      <div>
        <div className="idx-r idx-hd"><span>Index</span><span>Last</span><span>{close ? 'Day' : 'Change'}</span><span>{close ? 'Vs open' : ''}</span><span style={{ textAlign: 'left' }}>Day range</span></div>
        {(b?.items || []).map((i) => (
          <div key={i.symbol} className="idx-r">
            <span className="idx-n">{i.label}<small>{i.proxy}</small></span>
            <span className="idx-v">{num(i.last)}</span>
            <span className={`idx-c ${dir(i.changePct)}`}>{signed(i.changePct, 2, '%')}</span>
            <span className={`idx-p ${dir(i.changeFromOpenPct)}`}>{close ? signed(i.changeFromOpenPct, 2, '%') : ''}</span>
            <Range i={i} />
          </div>
        ))}
      </div>
    </Block>
  );
}

function Rates({ snap }) {
  const b = snap.rates;
  return (
    <Block
      title="Rates & commodities" ok={b?.ok} what="Rates data" aside="end of day"
      note={b?.note || 'End-of-day values, so each tile shows its own date. Yields from the US Treasury; VIX (CBOE) and oil (EIA) via FRED.'}
    >
      <div className="gauge-grid">
        {(b?.items || []).map((r) => (
          <div key={r.id} className="gauge">
            <span className="g-l"><Term k={RATE_TERMS[r.id]}>{r.label}</Term></span>
            <span className="g-v">{rateValue(r)}</span>
            <span className={`g-c ${dir(r.change)}`}>{r.unit === '%' ? <Term k="bps">{rateChange(r)}</Term> : rateChange(r)}</span>
            <span className="g-d">as of {shortDate(r.date)} · {r.attribution}</span>
          </div>
        ))}
      </div>
    </Block>
  );
}

function Sectors({ snap }) {
  const b = snap.sectors;
  const items = b?.items || [];
  const max = Math.max(0.5, ...items.map((s) => Math.abs(s.changePct || 0)));
  return (
    <Block
      title={<Term k="sector">Sector performance</Term>} ok={b?.ok} what="Sector quotes"
      aside={snap.mode === 'close' ? 'winners and losers today' : 'prior session'}
      note="How to read it: the three best sectors are teal, the three weakest are red, the rest are muted. Eleven sector funds, one session."
    >
      <div className="sectors">
        {items.map((s, idx) => {
          const pos = (s.changePct || 0) >= 0;
          const w = `${(Math.abs(s.changePct || 0) / max) * 50}%`;
          const cls = idx < 3 ? 'lead' : idx >= items.length - 3 ? 'lag' : '';
          return (
            <div className="sec-row" key={s.symbol}>
              <span className="sec-name">{s.name}</span>
              <span className="sec-track">
                <span className="sec-mid" />
                <span className={`sec-bar ${cls}`} style={pos ? { left: '50%', width: w } : { right: '50%', width: w }} />
              </span>
              <span className={`sec-pct ${dir(s.changePct)}`}>{signed(s.changePct, 2)}</span>
            </div>
          );
        })}
      </div>
    </Block>
  );
}

function Calendar({ snap }) {
  const b = snap.calendar;
  const row = (r, key) => {
    const k = termForRelease(r.name);
    return (
      <div key={`${r.date}-${r.name}`} className={`econ-r${key ? ' econ-key' : ''}`}>
        <span className="e-t">{key ? 'TODAY' : shortDate(r.date).toUpperCase()}</span>
        <span className="e-e">{k ? <Term k={k}>{r.name}</Term> : r.name}</span>
      </div>
    );
  };
  return (
    <Block
      title="Economic calendar" ok={b?.ok} what="The release calendar"
      note={<>Release dates from FRED. <Term k="estimate">Consensus estimates</Term> are not shown because no free source provides them.</>}
    >
      <div>
        <div className="econ-sub">{snap.mode === 'close' ? 'Released today' : 'Due today'}</div>
        {b?.today?.length ? b.today.map((r) => row(r, true)) : <div className="econ-r"><span className="e-t">—</span><span className="e-s">No major release scheduled.</span></div>}
        <div className="econ-sub">{snap.mode === 'close' ? 'Tomorrow’s setup and the week ahead' : 'Coming up'}</div>
        {b?.upcoming?.length ? b.upcoming.map((r) => row(r, false)) : <div className="econ-r"><span className="e-t">—</span><span className="e-s">Nothing major in the next week.</span></div>}
        {b?.earnings?.length ? (
          <>
            <div className="econ-sub"><Term k="earnings">Earnings</Term> today</div>
            <div className="earn">{b.earnings.map((e) => <span key={e.symbol}>{e.symbol}</span>)}</div>
          </>
        ) : null}
      </div>
    </Block>
  );
}

function Headlines({ snap }) {
  const b = snap.headlines;
  return (
    <Block
      title="Headlines" ok={b?.ok} what="The headline feeds" aside={snap.mode === 'close' ? 'from the session' : 'latest'}
      note="Title, source and time only. Each links to the publisher; some articles sit behind a paywall."
    >
      <div>
        {(b?.items || []).slice(0, 14).map((h) => (
          <a key={h.id} className="nw" href={h.link} target="_blank" rel="noopener noreferrer">
            <span className="nw-m"><span className="nw-s">{h.source}</span><span className="nw-t">{nyClock(h.time)} ET</span></span>
            <span className="nw-h">{h.title}</span>
          </a>
        ))}
      </div>
    </Block>
  );
}

// ── part two: the murmur signal ─────────────────────────────────
const SOURCE_LABELS = { reddit: 'Reddit mentions', wikipedia: 'Wikipedia views', news: 'News coverage' };

function FlagCard({ f, note }) {
  const m = f.metrics;
  const lit = f.sourcesFiring || 0;
  return (
    <article className={`sig t-${f.tier}`}>
      <div className="sig-top">
        <div className="sig-id">
          <span className="sig-tkr">{f.ticker}</span>
          <span className="sig-name">{f.name}</span>
          {f.divergence ? <span><span className="badge"><Term k="divergence">Loud chatter, quiet news</Term></span></span> : null}
        </div>
        <div className="sig-tier">
          <span className="tier-lab">{f.tier === 'post' ? <Term k="postmove">{f.tierLabel}</Term> : <Term k="convergence">{f.tierLabel}</Term>}</span>
          <span className="tier-meter">{[0, 1, 2].map((i) => <span key={i} className={`tm ${i < lit ? 'on' : ''}`} />)}</span>
        </div>
      </div>

      <div className="sig-metrics">
        <div className="m"><span className="m-v">{m.mentionsRatio ? `${num(m.mentionsRatio, 1)}×` : '—'}</span><span className="m-l"><Term k="mentions">Reddit mentions</Term> vs {m.mentionsBaselineKind} ({m.mentions})</span></div>
        <div className="m"><span className="m-v">{m.wikiRatio ? `${num(m.wikiRatio, 1)}×` : '—'}</span><span className="m-l"><Term k="pageviews">Wikipedia views</Term> vs 7-day average</span></div>
        <div className="m"><span className="m-v">{m.newsArticles ?? '—'}</span><span className="m-l">News articles, 24h{m.newsToneLabel ? <> · <Term k="tone">{m.newsToneLabel}</Term></> : ''}</span></div>
        <div className="m"><span className={`m-v ${dir(m.priceChangePct)}`}>{signed(m.priceChangePct, 2, '%')}</span><span className="m-l">Price, {m.priceSession}</span></div>
        <div className="m m-src">
          {Object.keys(SOURCE_LABELS).map((k) => (
            <span key={k} className={`src ${f.sources[k] === true ? 'src-on' : ''} ${f.sources[k] === null ? 'src-na' : ''}`} title={f.sources[k] === null ? 'Source unavailable for this snapshot' : f.sources[k] ? 'Rising' : 'Not rising'}>
              {SOURCE_LABELS[k]}{f.sources[k] === null ? ' (unavailable)' : ''}
            </span>
          ))}
        </div>
      </div>

      <div className="sig-ai">
        {note ? (<><p className="ai-why">{note.note}</p>{note.caution ? <p className="ai-caut">{note.caution}</p> : null}</>)
          : <p className="ai-caut">{f.reading === 'participation' ? 'Chatter rose after the price had already moved: participation, not anticipation.' : 'Counts only. No written note for this name in this snapshot.'}</p>}
        {f.filings?.length ? (
          <div className="sig-fil">Recent SEC filings: {f.filings.map((x, i) => (
            <span key={x.link}>{i ? ', ' : ''}<a href={x.link} target="_blank" rel="noopener noreferrer">{x.form} ({shortDate(x.filed)})</a></span>
          ))}</div>
        ) : null}
      </div>

      <div className="sig-links">
        {f.links.map((l) => <a key={l.label} className="lk" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>)}
      </div>
    </article>
  );
}

function Scorecard({ snap }) {
  const sc = snap.scorecard;
  if (snap.mode !== 'close') return null;
  if (!sc?.ok) return <Block title="Scorecard: did the morning flags move?" ok={false} what={sc?.error || 'The scorecard'} />;
  const rec = sc.record;
  return (
    <div className="sig-top-row">
      <div className="callout amber">
        <span className="co-n">{sc.total ? `${sc.moved} of ${sc.total}` : '0'}</span>
        <span className="co-l">morning flags finished {sc.threshold}% or more from the prior close.{rec && rec.days > 1 ? ` Running record: ${rec.moved} of ${rec.total} over ${rec.days} sessions.` : ''}</span>
      </div>
      <Block title="Scorecard: did the morning flags move?" note={`${sc.note} One session is a very small sample; the running record is what matters.`}>
        <div>
          <div className="sc-r sc-hd"><span>Ticker</span><span>Morning tier</span><span className="sc-n">From open</span><span className="sc-n">Day move</span><span className="sc-n">Result</span></div>
          {sc.items.length ? sc.items.map((i) => (
            <div className="sc-r" key={i.ticker}>
              <span className="mono">{i.ticker}</span>
              <span>{i.tierLabel}{i.divergence ? ' · quiet news' : ''}</span>
              <span className={`sc-n ${dir(i.fromOpenPct)}`}>{signed(i.fromOpenPct, 2, '%')}</span>
              <span className={`sc-n ${dir(i.dayMovePct)}`}>{signed(i.dayMovePct, 2, '%')}</span>
              <span className={`sc-res ${i.moved ? 'mv' : 'nm'}`}>{i.result}</span>
            </div>
          )) : <div className="unavail">The Open Brief flagged no names today, so there was nothing to score.</div>}
        </div>
      </Block>
    </div>
  );
}

function Signal({ snap }) {
  const s = snap.signal;
  const notes = useMemo(() => Object.fromEntries((snap.brief?.chatter || []).map((c) => [c.ticker, c])), [snap]);
  const r = s?.rules;
  return (
    <section className="signal">
      <div className="sig-note">
        <b>Attention, not direction.</b> Names below are ones where retail chatter is rising against their own <Term k="baseline">baseline</Term>.
        The more independent sources rising together, the stronger the <Term k="convergence">convergence</Term>. Chatter that follows a completed
        price move is labelled participation, not anticipation. Nothing here is a recommendation.
      </div>

      <Scorecard snap={snap} />

      {!s?.ok ? (
        <Block title="Murmur signal" ok={false} what="Reddit mention counts" />
      ) : s.flags.length ? (
        <div className="sig-grid">{s.flags.map((f) => <FlagCard key={f.ticker} f={f} note={notes[f.ticker]} />)}</div>
      ) : (
        <Block title="Murmur signal"><div className="unavail"><b>Quiet.</b> No name cleared the spike rule in this snapshot. That is a normal result, not an error.</div></Block>
      )}

      {s?.ok && r ? (
        <div className="howto">
          <div className="blk-h"><span>How to read this, and what it cannot show</span><small>{s.universe} names screened</small></div>
          <ul>
            <li><b>Reddit spike:</b> at least {r.redditMinMentions} mentions in 24 hours and {r.redditRatio}× the baseline. {s.baselineNote}</li>
            <li><b>Wikipedia spike:</b> at least {r.wikiMinViews} views yesterday and {r.wikiRatio}× the prior 7-day average.</li>
            <li><b>News coverage:</b> “rising” means {r.newsElevated} or more company-news articles in 24 hours; “quiet” means {r.newsQuiet} or fewer. This is a fixed bar, so large companies clear it most days.</li>
            <li><b>Post-move:</b> the price had already moved {r.postMovePct}% or more, so the chatter is treated as participation.</li>
            <li><b>Tiers:</b> three sources rising is Three-source, two is Two-source, one is Single-source. An unavailable source cannot count.</li>
            <li><b>Caveats:</b> mention counts come from one small unofficial service, samples are small, and attention has no reliable link to which way a price goes next.</li>
          </ul>
        </div>
      ) : null}
    </section>
  );
}

// ── part three: narratives ──────────────────────────────────────
function Narratives({ snap }) {
  const themes = snap.brief?.themes || [];
  const byId = useMemo(() => Object.fromEntries((snap.headlines?.items || []).map((h) => [h.id, h])), [snap]);
  return (
    <section className="themes">
      <div className="thm-note">
        Storylines that recur across today’s headlines, grouped by AI from the saved headline list only. Each links to the publisher’s article.
      </div>
      {themes.length ? (
        <div className="thm-grid">
          {themes.map((t) => (
            <article className="thm" key={t.theme}>
              <h3 className="thm-t">{t.theme}</h3>
              <p className="thm-f">{t.frame}</p>
              <div className="thm-reads">
                {t.headlineIds.map((id) => byId[id]).filter(Boolean).map((h) => (
                  <a key={h.id} className="thm-r" href={h.link} target="_blank" rel="noopener noreferrer">
                    <span className="thm-src">{h.source}</span><span className="thm-txt">{h.title}</span>
                  </a>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Block title="Market narratives" ok={false} what="The narrative grouping (it needs the written brief)" />
      )}
    </section>
  );
}

function PartBar({ n, title, desc, cls = '' }) {
  return (
    <div className={`part-bar ${cls}`}>
      <span className="part-n">{n}</span>
      <span className="part-tt"><span className="part-t">{title}</span><span className="part-d">{desc}</span></span>
    </div>
  );
}

// ── app ─────────────────────────────────────────────────────────
export default function App() {
  const [snaps, setSnaps] = useState({ open: null, close: null });
  const [status, setStatus] = useState('loading');
  const [mode, setMode] = useState(null);
  const [live, setLive] = useState(null);

  // Snapshots: loaded on arrival, then checked again every 10 minutes and whenever the tab comes back
  // into view, so a page left open from morning picks up the Close Recap without a reload.
  // These are small static files, so the checks cost nothing and never trigger an AI call.
  const newestSeen = useRef('');
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [open, close] = await Promise.all([loadJson('/data/latest-open.json'), loadJson('/data/latest-close.json')]);
      if (!alive) return;
      const newest = [open, close].filter(Boolean).sort((a, b) => (b.generatedAt || '').localeCompare(a.generatedAt || ''))[0];
      if (!newest) {
        if (!newestSeen.current) setStatus('empty');
        return; // a failed re-check keeps whatever is already on screen
      }
      if (newest.generatedAt === newestSeen.current) return;
      newestSeen.current = newest.generatedAt;
      setSnaps({ open, close });
      setMode(newest.mode);
      setStatus('ready');
    };
    load();
    const timer = setInterval(load, 10 * 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  // Live strip: one small request a minute to the site's own cached function.
  useEffect(() => {
    let alive = true;
    let timer;
    const tick = async () => {
      const q = await loadJson('/api/quotes');
      if (!alive) return;
      setLive(q && Array.isArray(q.quotes) ? q : { ok: false, quotes: [] });
      timer = setTimeout(tick, q?.marketOpen ? 60_000 : 5 * 60_000);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const snap = mode ? snaps[mode] : null;
  const stale = snap && snap.date !== nyToday();
  const okSources = snap?.sources || [];

  return (
    <div className="term">
      <header className="hdr">
        <div className="hdr-l">
          <span className="logo">MURMUR</span>
          <span className="logo-sub">Market pulse for students and young professionals</span>
        </div>
        <div className="hdr-r">
          {snap ? <span className="stamp">{dayLabel(snap.date)} · saved {nyTime(snap.generatedAt)} ET</span> : null}
          <div className="toggle" role="group" aria-label="Choose snapshot">
            <button type="button" className={`tg${mode === 'open' ? ' on' : ''}`} disabled={!snaps.open} onClick={() => setMode('open')} aria-pressed={mode === 'open'}>Open Brief</button>
            <button type="button" className={`tg${mode === 'close' ? ' on' : ''}`} disabled={!snaps.close} onClick={() => setMode('close')} aria-pressed={mode === 'close'}>Close Recap</button>
          </div>
        </div>
      </header>

      <LiveStrip live={live} />
      <div className="disc" role="note">{DISCLAIMER}</div>

      {status === 'loading' ? <div className="empty"><h2>Loading the latest snapshot</h2></div> : null}

      {status === 'empty' ? (
        <div className="empty">
          <h2>No snapshot has been published yet</h2>
          <p>MURMUR saves two snapshots each trading day: an Open Brief at about 9:00 AM ET and a Close Recap at about 4:30 PM ET. The first one will appear here after the next scheduled run.</p>
        </div>
      ) : null}

      {snap ? (
        <>
          {stale ? <div className="notice">Showing the most recent saved session, {dayLabel(snap.date)}. Markets are closed or today’s first snapshot has not run yet.</div> : null}
          {snap.earlyClose ? <div className="notice">Early close today (1:00 PM ET): {snap.earlyClose}.</div> : null}

          <PartBar n="01" title="Market Overview" desc={snap.mode === 'close' ? 'What the session did, and how it differed from the morning' : 'Where things stood at the prior close, and what matters today'} />
          <section className="market">
            <div className="mkt-grid">
              <div className="col-main">
                <Summary snap={snap} />
                <Changes snap={snap} />
                <Watch snap={snap} />
                <Indices snap={snap} />
                <Rates snap={snap} />
                <Sectors snap={snap} />
              </div>
              <div className="col-side">
                <Calendar snap={snap} />
                <Headlines snap={snap} />
              </div>
            </div>
          </section>

          <PartBar n="02" cls="part-two" title="Murmur Signal" desc={snap.mode === 'close' ? 'Scorecard: did the morning flags move, and which were noise' : 'Names where chatter is building across sources'} />
          <Signal snap={snap} />

          <PartBar n="03" cls="part-three" title="Market Narratives" desc="The storylines running through today’s headlines" />
          <Narratives snap={snap} />
        </>
      ) : null}

      <footer className="ftr">
        <div className="ftr-row"><span className="ftr-k">Disclaimer</span><span>{DISCLAIMER}</span></div>
        <div className="ftr-row"><span className="ftr-k">How it works</span><span>Two snapshots are saved each trading day and this page only reads them. The AI brief is written once per snapshot from the saved data. Opening this page never runs an AI model.</span></div>
        {okSources.length ? (
          <div className="ftr-row"><span className="ftr-k">Sources</span>
            <span className="srcs">{okSources.map((s) => <span key={s.id + s.name} className={s.ok ? 's-ok' : 's-no'} title={s.ok ? 'Succeeded for this snapshot' : 'Unavailable for this snapshot'}>{s.name}{s.ok ? '' : ' (unavailable)'}</span>)}</span>
          </div>
        ) : null}
        <div className="ftr-row"><span className="ftr-k">Data</span><span>Quotes and news from Finnhub. Yields from the US Treasury. VIX, oil and release dates from FRED. Headlines from publisher RSS feeds. Mention counts from ApeWisdom. Pageviews from Wikimedia. Filings from SEC EDGAR. {FRED_NOTICE}</span></div>
      </footer>
    </div>
  );
}
