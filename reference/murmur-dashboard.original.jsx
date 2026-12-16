import React, { useState, useEffect } from "react";

// ═══════════════════════════════════════════════════════════════
// SAMPLE DATA — shaped like the real sources
// ═══════════════════════════════════════════════════════════════

// ── S&P 500 historical series (sample; production pulls Finnhub candles) ──
const SPX_SERIES = {
  "1D": {
    label: "Today", axis: ["09:30", "11:00", "12:30", "14:00", "15:30"],
    open: 5619.85,
    pts: [5619.85, 5615.20, 5622.40, 5631.10, 5627.75, 5634.90, 5629.40, 5638.20, 5644.05, 5639.60, 5647.30, 5641.20],
  },
  "1W": {
    label: "5 days", axis: ["Thu", "Fri", "Mon", "Tue", "Wed"],
    open: 5588.40,
    pts: [5588.40, 5596.10, 5581.25, 5573.90, 5602.35, 5618.70, 5609.15, 5624.80, 5633.50, 5619.90, 5636.40, 5641.20],
  },
  "1M": {
    label: "1 month", axis: ["Aug 4", "Aug 11", "Aug 18", "Aug 25", "Sep 1"],
    open: 5502.10,
    pts: [5502.10, 5478.60, 5521.35, 5545.80, 5519.40, 5563.25, 5588.90, 5561.40, 5597.75, 5612.30, 5590.85, 5641.20],
  },
};

const INDICES = [
  { label: "S&P 500", value: "5,641.20", chg: 0.38, pts: "+21.35" },
  { label: "Nasdaq Composite", value: "18,904.55", chg: 0.61, pts: "+114.82" },
  { label: "Dow Jones Industrial", value: "41,230.15", chg: 0.15, pts: "+61.70" },
  { label: "Russell 2000", value: "2,238.90", chg: -0.22, pts: "-4.94" },
];

const GAUGES = [
  { label: "10Y Treasury", value: "4.12%", chg: "+3 bps", dir: "up" },
  { label: "2Y Treasury", value: "3.94%", chg: "+1 bp", dir: "up" },
  { label: "CBOE VIX", value: "14.80", chg: "-0.60", dir: "down" },
  { label: "Dollar Index", value: "101.35", chg: "-0.18%", dir: "down" },
  { label: "WTI Crude", value: "71.40", chg: "+1.10%", dir: "up" },
  { label: "Gold", value: "2,485.00", chg: "+0.40%", dir: "up" },
];

const SECTORS = [
  { name: "Information Technology", pct: 0.9 },
  { name: "Health Care", pct: 0.6 },
  { name: "Consumer Discretionary", pct: 0.4 },
  { name: "Financials", pct: 0.2 },
  { name: "Industrials", pct: 0.1 },
  { name: "Energy", pct: -0.3 },
  { name: "Utilities", pct: -0.4 },
  { name: "Real Estate", pct: -0.5 },
];
const SECTOR_MAX = 1.0;

const ECON = [
  { time: "08:30", event: "Initial jobless claims", est: "230K", act: "227K", done: true },
  { time: "08:30", event: "GDP, Q2 second estimate", est: "2.8%", act: "2.9%", done: true },
  { time: "10:00", event: "Pending home sales", est: "+0.5%", act: "—", done: false },
  { time: "13:00", event: "Williams (FOMC) remarks", est: "—", act: "—", done: false },
  { time: "FRI", event: "Core PCE price index", est: "2.6%", act: "—", done: false, key: true },
];

const BREADTH = [
  { label: "Advancing", value: "318" },
  { label: "Declining", value: "182" },
  { label: "New highs", value: "94" },
  { label: "New lows", value: "23" },
];

const MOOD = [
  { label: "CNN Fear & Greed", value: "62", sub: "Greed" },
  { label: "CBOE Put/Call", value: "0.88", sub: "Neutral" },
  { label: "AAII Bullish", value: "41%", sub: "Avg. 33%" },
  { label: "% Above 200DMA", value: "68%", sub: "Broad participation" },
];

const MOVERS = [
  { ticker: "SOUN", name: "SoundHound AI", chg: 14.2 },
  { ticker: "IONQ", name: "IonQ", chg: 9.7 },
  { ticker: "CVNA", name: "Carvana", chg: 6.1 },
  { ticker: "PLUG", name: "Plug Power", chg: -7.4 },
  { ticker: "LUMN", name: "Lumen Technologies", chg: -5.2 },
];

const HEADLINES = [
  { src: "Reuters", t: "Fed minutes signal patience as inflation cools toward target", time: "07:42" },
  { src: "Bloomberg", t: "Small caps outperform as rate-cut odds firm for the quarter", time: "08:15" },
  { src: "CNBC", t: "Healthcare names draw attention amid M&A speculation", time: "08:51" },
  { src: "WSJ", t: "AI infrastructure spending shows no sign of slowing, executives say", time: "09:04" },
];

// ── Sentiment layer (secondary) ──
const CANDIDATES = [
  { ticker: "AVAH", name: "Aveanna Healthcare", sector: "Home health", tier: "strong", movedAlready: false,
    mentions: 340, bullish: 78, trends: 190, price: 1.2,
    sources: { reddit: true, stocktwits: true, trends: true } },
  { ticker: "HIMS", name: "Hims & Hers Health", sector: "Telehealth", tier: "strong", movedAlready: false,
    mentions: 210, bullish: 71, trends: 160, price: 2.1,
    sources: { reddit: true, stocktwits: true, trends: true } },
  { ticker: "CELH", name: "Celsius Holdings", sector: "Beverages", tier: "building", movedAlready: false,
    mentions: 120, bullish: 61, trends: 45, price: 0.4,
    sources: { reddit: true, stocktwits: true, trends: false } },
  { ticker: "RXRX", name: "Recursion Pharmaceuticals", sector: "Biotech", tier: "building", movedAlready: false,
    mentions: 95, bullish: 54, trends: 70, price: -0.8,
    sources: { reddit: true, stocktwits: false, trends: true } },
  { ticker: "SOUN", name: "SoundHound AI", sector: "Software", tier: "chasing", movedAlready: true,
    mentions: 260, bullish: 66, trends: 140, price: 14.2,
    sources: { reddit: true, stocktwits: true, trends: true } },
  { ticker: "BTAI", name: "BioXcel Therapeutics", sector: "Biotech", tier: "noise", movedAlready: false,
    mentions: 180, bullish: 49, trends: 8, price: 0.3,
    sources: { reddit: true, stocktwits: false, trends: false } },
];

// ── Broader market narratives (Part III) ──
const THEMES = [
  {
    theme: "AI capex and bubble concerns",
    frame: "Whether infrastructure spending is justified by revenue or running ahead of it.",
    tickers: ["NVDA", "MSFT", "ORCL", "VRT"],
    reads: [
      { src: "Reuters", t: "Hyperscaler capital expenditure guidance and data centre buildout" },
      { src: "FT", t: "Analysts question depreciation schedules on AI hardware" },
      { src: "Reddit", t: "r/investing — recurring debate on capex versus realised revenue" },
    ],
    q: "AI capex bubble debate",
  },
  {
    theme: "Rate path and duration",
    frame: "How cut expectations are repricing across the curve ahead of PCE.",
    tickers: ["TLT", "XLU", "XLRE", "IWM"],
    reads: [
      { src: "Bloomberg", t: "Futures-implied odds shift as inflation data softens" },
      { src: "WSJ", t: "Long-duration assets and the sensitivity of rate-linked sectors" },
      { src: "Reddit", t: "r/stocks — positioning discussion around the next FOMC meeting" },
    ],
    q: "Fed rate cut expectations 2026",
  },
  {
    theme: "GLP-1 and healthcare demand",
    frame: "Weight-loss drug demand reshaping adjacent healthcare and consumer names.",
    tickers: ["LLY", "NVO", "HIMS", "AVAH"],
    reads: [
      { src: "CNBC", t: "Supply constraints easing as manufacturing capacity expands" },
      { src: "STAT", t: "Payer coverage decisions and their effect on volume forecasts" },
      { src: "Reddit", t: "r/stocks — telehealth distribution as the second-order trade" },
    ],
    q: "GLP-1 drugs market impact",
  },
  {
    theme: "Small-cap rotation",
    frame: "Whether breadth is genuinely broadening beyond mega-cap leadership.",
    tickers: ["IWM", "RSP", "MDY"],
    reads: [
      { src: "Barron's", t: "Equal-weight versus cap-weight performance divergence" },
      { src: "Reuters", t: "Russell 2000 participation and the rate-cut linkage" },
      { src: "Reddit", t: "r/investing — rotation calls and prior false starts" },
    ],
    q: "small cap rotation 2026",
  },
];

const SOURCE_LABELS = { reddit: "Reddit", stocktwits: "StockTwits", trends: "Trends" };
const TIER_META = {
  strong:   { label: "Three-source", cls: "t-strong" },
  building: { label: "Two-source",   cls: "t-build"  },
  chasing:  { label: "Post-move",    cls: "t-late"   },
  noise:    { label: "Single-source", cls: "t-noise" },
};

const FALLBACK_BRIEF = {
  headline: "Constructive tape ahead of Friday's PCE print",
  brief: "Equities are broadly higher with technology and health care leading, while energy and rate-sensitive sectors lag. A subdued VIX and positive breadth indicate orderly risk appetite, though a firmer 10-year yield limits the advance.",
  watch: "Friday's core PCE reading is the week's principal catalyst for rate expectations.",
};

// ═══════════════════════════════════════════════════════════════
// AI SYNTHESIS
// ═══════════════════════════════════════════════════════════════
async function callClaude(system, user) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 1000, system, messages: [{ role: "user", content: user }] }),
  });
  const data = await res.json();
  const text = data.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text.replace(/```json/g, "").replace(/```/g, "").trim());
}

async function synthesizeBrief() {
  const macro = { indices: INDICES, rates_commodities: GAUGES, sectors: SECTORS, calendar: ECON, breadth: BREADTH, sentiment_gauges: MOOD };
  const system =
    "You write the market summary for an institutional research dashboard. Work only from the sample data supplied. " +
    "Tone: measured, factual, analytical. No hype, no advice, no exclamation. Write as a research desk would.";
  const user =
    "Return ONLY JSON, no fences: {\"headline\": string (<=9 words), \"brief\": string (2-3 sentences connecting index action, " +
    "yields, sector leadership and breadth), \"watch\": string (<=22 words naming the key catalyst)}.\n\n" + JSON.stringify(macro);
  return callClaude(system, user);
}

async function synthesizeDiscovery() {
  const payload = CANDIDATES.map((c) => ({
    ticker: c.ticker, name: c.name, sector: c.sector, mention_spike_pct: c.mentions,
    stocktwits_bullish_pct: c.bullish, google_trends_spike_pct: c.trends,
    price_change_today_pct: c.price, sources_firing: Object.keys(c.sources).filter((k) => c.sources[k]),
    price_already_moved: c.movedAlready,
  }));
  const system =
    "You analyse retail social chatter for a research dashboard. Method: the meaningful pattern is CONVERGENCE — multiple " +
    "independent sources (Reddit mentions, StockTwits sentiment, Google Trends search) rising together BEFORE price moves. " +
    "Elevated mentions AFTER a price move is participation, not anticipation. A single source rising alone is weak evidence. " +
    "Tone: measured and sceptical. Describe observed activity; never recommend.";
  const user =
    "For each ticker return an assessment. ONLY a JSON array, no fences. Each element: {\"ticker\": string, " +
    "\"theme\": string (<=11 words, the apparent narrative), \"read\": one of \"strong\"|\"building\"|\"weak\"|\"chasing\", " +
    "\"why\": string (<=20 words), \"caution\": string (<=16 words)}.\n\n" + JSON.stringify(payload);
  const arr = await callClaude(system, user);
  const map = {};
  arr.forEach((r) => { map[r.ticker] = r; });
  return map;
}

function sourceLinks(t) {
  return [
    { label: "StockTwits", url: `https://stocktwits.com/symbol/${t}` },
    { label: "Reddit", url: `https://www.reddit.com/search/?q=%24${t}` },
    { label: "News", url: `https://news.google.com/search?q=${encodeURIComponent(t + " stock")}` },
  ];
}

// ═══════════════════════════════════════════════════════════════
// COMPONENTS
// ═══════════════════════════════════════════════════════════════
function Shim({ w, h }) {
  return <span className="shim" style={{ width: w, height: h || "10px" }} />;
}

function MarketSummary({ data, loading, error }) {
  if (loading) {
    return (
      <div className="summary">
        <div className="sum-tag">Market summary</div>
        <div className="sum-load"><Shim w="52%" h="15px" /><Shim w="94%" /><Shim w="88%" /><Shim w="64%" /></div>
      </div>
    );
  }
  const d = error ? FALLBACK_BRIEF : data;
  return (
    <div className="summary">
      <div className="sum-tag">Market summary{error ? " — cached" : ""}</div>
      <h3 className="sum-head">{d.headline}</h3>
      <p className="sum-body">{d.brief}</p>
      <p className="sum-watch"><span className="sum-watch-k">Key catalyst</span>{d.watch}</p>
    </div>
  );
}

function SpxChart() {
  const [range, setRange] = useState("1D");
  const s = SPX_SERIES[range];
  const pts = s.pts;
  const last = pts[pts.length - 1];
  const chg = last - s.open;
  const chgPct = (chg / s.open) * 100;

  const W = 620, H = 150, PT = 12, PB = 22, PL = 0, PR = 54;
  const lo = Math.min(...pts, s.open), hi = Math.max(...pts, s.open);
  const pad = (hi - lo) * 0.18 || 1;
  const yMin = lo - pad, yMax = hi + pad;
  const x = (i) => PL + (i / (pts.length - 1)) * (W - PL - PR);
  const y = (v) => PT + (1 - (v - yMin) / (yMax - yMin)) * (H - PT - PB);

  const line = pts.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(pts.length - 1).toFixed(1)},${(H - PB).toFixed(1)} L${x(0).toFixed(1)},${(H - PB).toFixed(1)} Z`;
  const openY = y(s.open);
  const ticks = [yMax - pad * 0.5, (yMax + yMin) / 2, yMin + pad * 0.5];
  const pos = chg >= 0;
  const stroke = pos ? "#3E9E5F" : "#C0453E";
  const fillId = pos ? "spxUp" : "spxDn";

  return (
    <div className="blk">
      <div className="blk-h chart-h">
        <span>S&amp;P 500 — index level</span>
        <span className="rng">
          {["1D", "1W", "1M"].map((r) => (
            <button key={r} className={"rng-b" + (r === range ? " on" : "")} onClick={() => setRange(r)}>{r}</button>
          ))}
        </span>
      </div>

      <div className="chart-top">
        <span className="ch-last">{last.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        <span className={"ch-chg " + (chg >= 0 ? "up" : "down")}>
          {chg >= 0 ? "+" : ""}{chg.toFixed(2)} ({chg >= 0 ? "+" : ""}{chgPct.toFixed(2)}%)
        </span>
        <span className="ch-rng">{s.label}</span>
      </div>

      <div className="chart-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} className="chart" preserveAspectRatio="none" role="img"
             aria-label={`S&P 500 over ${s.label}, ${chgPct >= 0 ? "up" : "down"} ${Math.abs(chgPct).toFixed(2)} percent`}>
          <defs>
            <linearGradient id="spxUp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3E9E5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#3E9E5F" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="spxDn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C0453E" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#C0453E" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map((t, i) => (
            <g key={i}>
              <line x1="0" y1={y(t)} x2={W - PR} y2={y(t)} stroke="#262626" strokeWidth="1" />
              <text x={W - PR + 8} y={y(t) + 3.5} className="ch-ax">
                {t.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </text>
            </g>
          ))}

          <line x1="0" y1={openY} x2={W - PR} y2={openY} stroke="#4A4A4A" strokeWidth="1" strokeDasharray="3 3" />

          <path d={area} fill={`url(#${fillId})`} />
          <path d={line} fill="none" stroke={stroke} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <circle cx={x(pts.length - 1)} cy={y(last)} r="2.8" fill={stroke} />
        </svg>
        <div className="ch-xaxis">
          {s.axis.map((a) => <span key={a}>{a}</span>)}
        </div>
      </div>
    </div>
  );
}

function SectorBar({ s }) {
  const w = Math.min(Math.abs(s.pct) / SECTOR_MAX, 1) * 50;
  const pos = s.pct >= 0;
  return (
    <div className="sec-row">
      <span className="sec-name">{s.name}</span>
      <span className="sec-track">
        <span className="sec-mid" />
        <span className={"sec-bar " + (pos ? "pos" : "neg")} style={pos ? { left: "50%", width: w + "%" } : { right: "50%", width: w + "%" }} />
      </span>
      <span className={"sec-pct " + (pos ? "up" : "down")}>{(pos ? "+" : "") + s.pct.toFixed(2)}</span>
    </div>
  );
}

function ThemeCard({ t }) {
  const news = `https://news.google.com/search?q=${encodeURIComponent(t.q)}`;
  const reddit = `https://www.reddit.com/search/?q=${encodeURIComponent(t.q)}&sort=relevance`;
  return (
    <article className="thm">
      <div className="thm-h">
        <h4 className="thm-t">{t.theme}</h4>
        <span className="thm-tk">{t.tickers.join(" · ")}</span>
      </div>
      <p className="thm-f">{t.frame}</p>
      <div className="thm-reads">
        {t.reads.map((r, i) => (
          <div key={i} className="thm-r">
            <span className="thm-src">{r.src}</span>
            <span className="thm-txt">{r.t}</span>
          </div>
        ))}
      </div>
      <div className="thm-links">
        <a className="lk" href={news} target="_blank" rel="noopener noreferrer">Coverage</a>
        <a className="lk" href={reddit} target="_blank" rel="noopener noreferrer">Discussion</a>
      </div>
    </article>
  );
}

function SignalRow({ c, synth, loading, error }) {
  const meta = TIER_META[c.tier];
  const n = Object.values(c.sources).filter(Boolean).length;
  return (
    <article className={"sig " + meta.cls}>
      <div className="sig-top">
        <div className="sig-id">
          <span className="sig-tkr">{c.ticker}</span>
          <span className="sig-name">{c.name}</span>
          <span className="sig-sec">{c.sector}</span>
        </div>
        <div className="sig-tier">
          <span className="tier-lab">{meta.label}</span>
          <span className="tier-meter">
            {[0, 1, 2].map((i) => <span key={i} className={"tm " + (i < n ? "on" : "")} />)}
          </span>
        </div>
      </div>

      <div className="sig-metrics">
        <div className="m"><span className="m-v">+{c.mentions}%</span><span className="m-l">Mentions 24h</span></div>
        <div className="m"><span className="m-v">{c.trends >= 0 ? "+" : ""}{c.trends}%</span><span className="m-l">Search volume</span></div>
        <div className="m"><span className="m-v">{c.bullish}%</span><span className="m-l">Bullish tags</span></div>
        <div className="m"><span className={"m-v " + (c.movedAlready ? "flag" : "")}>{c.price >= 0 ? "+" : ""}{c.price}%</span><span className="m-l">Price today</span></div>
        <div className="m m-src">
          {Object.keys(SOURCE_LABELS).map((k) => (
            <span key={k} className={"src " + (c.sources[k] ? "src-on" : "")}>{SOURCE_LABELS[k]}</span>
          ))}
        </div>
      </div>

      {loading && <div className="sig-ai"><Shim w="66%" /><Shim w="90%" /></div>}
      {!loading && error && <div className="sig-ai sig-err">Assessment unavailable. Metrics above are unaffected.</div>}
      {!loading && !error && synth && (
        <div className="sig-ai">
          <p className="ai-theme">{synth.theme}</p>
          <p className="ai-why"><span className={"verdict v-" + (synth.read || "weak")}>{synth.read}</span>{synth.why}</p>
          <p className="ai-caut">{synth.caution}</p>
        </div>
      )}

      <div className="sig-links">
        {sourceLinks(c.ticker).map((l) => (
          <a key={l.label} className="lk" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>
        ))}
      </div>
    </article>
  );
}

// ═══════════════════════════════════════════════════════════════
// APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [brief, setBrief] = useState(null);
  const [bLoad, setBLoad] = useState(true);
  const [bErr, setBErr] = useState(false);
  const [synth, setSynth] = useState({});
  const [dLoad, setDLoad] = useState(true);
  const [dErr, setDErr] = useState(false);
  const [stamp, setStamp] = useState(null);

  async function run() {
    setBLoad(true); setDLoad(true); setBErr(false); setDErr(false);
    const [b, d] = await Promise.allSettled([synthesizeBrief(), synthesizeDiscovery()]);
    if (b.status === "fulfilled") setBrief(b.value); else setBErr(true);
    setBLoad(false);
    if (d.status === "fulfilled") setSynth(d.value); else setDErr(true);
    setDLoad(false);
    setStamp(new Date());
  }
  useEffect(() => { run(); }, []);

  const busy = bLoad || dLoad;
  const time = stamp ? stamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }) : "--:--";

  return (
    <div className="term">
      <style>{CSS}</style>

      <header className="hdr">
        <div className="hdr-l">
          <span className="logo">MURMUR</span>
          <span className="logo-sub">Market Intelligence Terminal</span>
        </div>
        <div className="hdr-r">
          <span className="chip-sample">Sample data</span>
          <span className="clock">{busy ? "UPDATING" : time + " ET"}</span>
          <button className="btn" onClick={run} disabled={busy}>{busy ? "Working" : "Refresh"}</button>
        </div>
      </header>

      {/* ════════ PART ONE — MARKET ════════ */}
      <div className="part-bar">
        <span className="part-n">I</span>
        <span className="part-t">Market Overview</span>
        <span className="part-d">Index levels, rates, sector performance and economic releases</span>
      </div>

      <section className="market">
        <div className="mkt-grid">
          <div className="col-main">
            <MarketSummary data={brief} loading={bLoad} error={bErr} />

            <SpxChart />

            <div className="blk">
              <div className="blk-h">Major indices</div>
              <div className="idx-tbl">
                {INDICES.map((i) => (
                  <div key={i.label} className="idx-r">
                    <span className="idx-n">{i.label}</span>
                    <span className="idx-v">{i.value}</span>
                    <span className={"idx-p " + (i.chg >= 0 ? "up" : "down")}>{i.pts}</span>
                    <span className={"idx-c " + (i.chg >= 0 ? "up" : "down")}>{i.chg >= 0 ? "+" : ""}{i.chg.toFixed(2)}%</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="blk">
              <div className="blk-h">Rates &amp; commodities</div>
              <div className="gauge-grid">
                {GAUGES.map((g) => (
                  <div key={g.label} className="gauge">
                    <span className="g-l">{g.label}</span>
                    <span className="g-v">{g.value}</span>
                    <span className={"g-c " + g.dir}>{g.chg}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="blk">
              <div className="blk-h">S&amp;P 500 sector performance</div>
              <div className="sectors">{SECTORS.map((s) => <SectorBar key={s.name} s={s} />)}</div>
            </div>
          </div>

          <div className="col-side">
            <div className="blk">
              <div className="blk-h">Economic calendar</div>
              <div className="econ">
                <div className="econ-hd"><span>Time</span><span>Release</span><span>Est.</span><span>Act.</span></div>
                {ECON.map((e, i) => (
                  <div key={i} className={"econ-r" + (e.key ? " econ-key" : "") + (e.done ? " econ-done" : "")}>
                    <span className="e-t">{e.time}</span>
                    <span className="e-e">{e.event}</span>
                    <span className="e-s">{e.est}</span>
                    <span className="e-a">{e.act}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="blk">
              <div className="blk-h">Market breadth — NYSE</div>
              <div className="breadth">
                {BREADTH.map((b) => (
                  <div key={b.label} className="br"><span className="br-v">{b.value}</span><span className="br-l">{b.label}</span></div>
                ))}
              </div>
            </div>

            <div className="blk">
              <div className="blk-h">Sentiment gauges</div>
              <div className="mood">
                {MOOD.map((m) => (
                  <div key={m.label} className="mood-r">
                    <span className="mo-l">{m.label}</span>
                    <span className="mo-v">{m.value}</span>
                    <span className="mo-s">{m.sub}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="blk">
              <div className="blk-h">Session movers</div>
              <div className="movers">
                {MOVERS.map((m) => (
                  <div key={m.ticker} className="mv">
                    <span className="mv-t">{m.ticker}</span>
                    <span className="mv-n">{m.name}</span>
                    <span className={"mv-c " + (m.chg >= 0 ? "up" : "down")}>{m.chg >= 0 ? "+" : ""}{m.chg}%</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="blk">
              <div className="blk-h">Headlines</div>
              <div className="news">
                {HEADLINES.map((h, i) => (
                  <div key={i} className="nw">
                    <span className="nw-m"><span className="nw-s">{h.src}</span><span className="nw-t">{h.time}</span></span>
                    <span className="nw-h">{h.t}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ════════ DIVIDER ════════ */}
      <div className="divide" />

      {/* ════════ PART TWO — SENTIMENT ════════ */}
      <div className="part-bar part-two">
        <span className="part-n">II</span>
        <span className="part-t">Social Signal</span>
        <span className="part-d">Unverified retail chatter — supplementary research input, not market data</span>
      </div>

      <section className="signal">
        <div className="sig-note">
          Names below are ranked by <em>convergence</em>: independent sources rising together before price reacts.
          Elevated chatter following a completed move is treated as participation rather than anticipation.
          Nothing in this section is a recommendation.
        </div>
        <div className="sig-grid">
          {CANDIDATES.map((c) => (
            <SignalRow key={c.ticker} c={c} synth={synth[c.ticker]} loading={dLoad} error={dErr} />
          ))}
        </div>
      </section>

      <div className="part-bar part-three">
        <span className="part-n">III</span>
        <span className="part-t">Market Narratives</span>
        <span className="part-d">Broader themes driving positioning — background reading beyond individual names</span>
      </div>

      <section className="themes">
        <div className="thm-note">
          Recurring debates shaping how the market is being framed. Each links to current coverage and open discussion.
        </div>
        <div className="thm-grid">
          {THEMES.map((t) => <ThemeCard key={t.theme} t={t} />)}
        </div>
      </section>

      <footer className="ftr">
        <div className="ftr-row"><span className="ftr-k">Methodology</span><span>Social signal measures attention, not direction. Academic literature associates search and mention volume with interest and uncertainty rather than subsequent return direction.</span></div>
        <div className="ftr-row"><span className="ftr-k">Data</span><span>All figures shown are sample data for a design prototype. Source links are live.</span></div>
        <div className="ftr-row"><span className="ftr-k">Disclaimer</span><span>For research and informational purposes only. Not investment advice.</span></div>
      </footer>
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Roboto+Condensed:wght@400;500;700&family=Roboto+Mono:wght@400;500&family=Inter:wght@400;500;600&display=swap');

.term{
  --bg:#0D0D0D; --p1:#141414; --p2:#1A1A1A; --p3:#242424;
  --ln:#333333; --ln-soft:#262626;
  --tx:#DEDEDE; --tx2:#949494; --tx3:#6A6A6A;
  --steel:#7D7D7D; --steel-lt:#9A9A9A; --amber:#C08B3E; --amber-dim:#8A6530;
  --up:#3E9E5F; --dn:#C0453E;
  background:var(--bg); color:var(--tx);
  font-family:'Inter',system-ui,sans-serif; font-size:13px; line-height:1.45;
  min-height:100vh; padding:0 0 0; box-sizing:border-box;
}
.term *{box-sizing:border-box;}
.idx-v,.idx-p,.idx-c,.g-v,.g-c,.sec-pct,.e-t,.e-s,.e-a,.br-v,.mo-v,.mv-t,.mv-c,.sig-tkr,.m-v,.clock,.nw-t{
  font-family:'Roboto Mono',monospace; font-variant-numeric:tabular-nums;}
.up{color:var(--up);} .down{color:var(--dn);}

/* header */
.hdr{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;
  padding:12px clamp(12px,3vw,28px);border-bottom:1px solid var(--ln);background:var(--p1);}
.hdr-l{display:flex;align-items:baseline;gap:12px;}
.logo{font-family:'Roboto Condensed';font-weight:700;font-size:20px;letter-spacing:2.5px;color:var(--tx);}
.logo-sub{font-size:11.5px;color:var(--tx3);letter-spacing:.4px;}
.hdr-r{display:flex;align-items:center;gap:12px;}
.chip-sample{font-size:10px;color:var(--amber);border:1px solid var(--amber-dim);padding:2px 7px;letter-spacing:.5px;}
.clock{font-size:12px;color:var(--tx2);}
.btn{font-family:'Inter';font-size:12px;font-weight:500;color:var(--tx);background:var(--p3);
  border:1px solid var(--ln);padding:5px 14px;cursor:pointer;}
.btn:hover:not(:disabled){border-color:var(--steel);}
.btn:disabled{opacity:.5;cursor:default;}
.btn:focus-visible{outline:2px solid var(--steel);outline-offset:1px;}

/* part bars */
.part-bar{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;
  padding:14px clamp(12px,3vw,28px) 12px;border-bottom:1px solid var(--ln);background:var(--p1);}
.part-n{font-family:'Roboto Condensed';font-size:12px;font-weight:700;color:var(--steel);
  border:1px solid var(--ln);padding:1px 8px;letter-spacing:1px;}
.part-t{font-family:'Roboto Condensed';font-size:17px;font-weight:700;letter-spacing:1.2px;}
.part-d{font-size:11.5px;color:var(--tx3);}
.part-two{background:#15130F;border-bottom-color:var(--amber-dim);}
.part-two .part-n{color:var(--amber);border-color:var(--amber-dim);}
.part-two .part-t{color:var(--amber);}

/* market */
.market{padding:16px clamp(12px,3vw,28px) 22px;}
.mkt-grid{display:grid;grid-template-columns:1fr;gap:16px;}
@media(min-width:1000px){.mkt-grid{grid-template-columns:1.65fr 1fr;align-items:start;}}
.col-main,.col-side{display:flex;flex-direction:column;gap:14px;}

.blk{background:var(--p1);border:1px solid var(--ln-soft);}
.blk-h{font-family:'Roboto Condensed';font-size:12px;font-weight:500;letter-spacing:1px;
  color:var(--tx2);padding:8px 12px;border-bottom:1px solid var(--ln-soft);background:var(--p2);}

/* summary */
.summary{background:var(--p2);border:1px solid var(--ln);border-left:2px solid var(--steel);padding:14px 16px;}
.sum-tag{font-family:'Roboto Condensed';font-size:11px;letter-spacing:1.2px;color:var(--steel);margin-bottom:7px;}
.sum-head{font-family:'Roboto Condensed';font-size:17px;font-weight:700;margin:0 0 8px;letter-spacing:.3px;}
.sum-body{font-size:13.5px;color:var(--tx);margin:0 0 9px;max-width:76ch;line-height:1.6;}
.sum-watch{font-size:12.5px;color:var(--tx2);margin:0;max-width:76ch;}
.sum-watch-k{font-family:'Roboto Condensed';font-size:11px;letter-spacing:.8px;color:var(--tx3);
  border-right:1px solid var(--ln);padding-right:9px;margin-right:9px;}
.sum-load{display:flex;flex-direction:column;gap:8px;}

/* chart */
.chart-h{display:flex;justify-content:space-between;align-items:center;gap:10px;}
.rng{display:flex;gap:0;}
.rng-b{font-family:'Roboto Mono',monospace;font-size:10.5px;color:var(--tx3);background:transparent;
  border:1px solid var(--ln);border-right:none;padding:2px 10px;cursor:pointer;letter-spacing:.3px;}
.rng-b:last-child{border-right:1px solid var(--ln);}
.rng-b:hover{color:var(--tx);}
.rng-b.on{color:var(--tx);background:var(--p3);border-color:var(--steel);}
.rng-b.on + .rng-b{border-left-color:var(--steel);}
.rng-b:focus-visible{outline:2px solid var(--steel);outline-offset:1px;}
.chart-top{display:flex;align-items:baseline;gap:12px;padding:11px 12px 0;}
.ch-last{font-family:'Roboto Mono',monospace;font-size:19px;font-weight:500;font-variant-numeric:tabular-nums;}
.ch-chg{font-family:'Roboto Mono',monospace;font-size:12.5px;font-variant-numeric:tabular-nums;}
.ch-rng{font-size:11px;color:var(--tx3);margin-left:auto;}
.chart-wrap{padding:4px 12px 10px;}
.chart{width:100%;height:150px;display:block;}
.ch-ax{font-family:'Roboto Mono',monospace;font-size:9px;fill:var(--tx3);}
.ch-xaxis{display:flex;justify-content:space-between;padding:2px 54px 0 0;
  font-family:'Roboto Mono',monospace;font-size:9.5px;color:var(--tx3);}

/* indices */
.idx-tbl{padding:2px 0;}
.idx-r{display:grid;grid-template-columns:1fr auto 78px 74px;gap:10px;align-items:baseline;
  padding:8px 12px;border-bottom:1px solid var(--ln-soft);}
.idx-r:last-child{border-bottom:none;}
.idx-n{font-size:13px;color:var(--tx);}
.idx-v{font-size:14px;font-weight:500;}
.idx-p{font-size:12px;text-align:right;}
.idx-c{font-size:12.5px;text-align:right;}

/* gauges */
.gauge-grid{display:grid;grid-template-columns:repeat(2,1fr);}
@media(min-width:560px){.gauge-grid{grid-template-columns:repeat(3,1fr);}}
.gauge{display:flex;flex-direction:column;gap:2px;padding:9px 12px;border-right:1px solid var(--ln-soft);border-bottom:1px solid var(--ln-soft);}
.g-l{font-size:11px;color:var(--tx3);}
.g-v{font-size:14px;font-weight:500;}
.g-c{font-size:11.5px;}
.g-c.up{color:var(--up);} .g-c.down{color:var(--dn);}

/* sectors */
.sectors{padding:10px 12px;display:flex;flex-direction:column;gap:7px;}
.sec-row{display:grid;grid-template-columns:150px 1fr 52px;align-items:center;gap:12px;}
.sec-name{font-size:12px;color:var(--tx2);}
.sec-track{position:relative;height:9px;background:var(--p3);}
.sec-mid{position:absolute;left:50%;top:0;bottom:0;width:1px;background:var(--ln);}
.sec-bar{position:absolute;top:0;height:100%;}
.sec-bar.pos{background:var(--up);} .sec-bar.neg{background:var(--dn);}
.sec-pct{font-size:11.5px;text-align:right;}

/* econ */
.econ{padding:0 0 4px;}
.econ-hd,.econ-r{display:grid;grid-template-columns:44px 1fr 48px 48px;gap:8px;align-items:baseline;padding:7px 12px;}
.econ-hd{font-family:'Roboto Condensed';font-size:10px;letter-spacing:.8px;color:var(--tx3);border-bottom:1px solid var(--ln-soft);}
.econ-hd span:nth-child(3),.econ-hd span:nth-child(4){text-align:right;}
.econ-r{border-bottom:1px solid var(--ln-soft);}
.econ-r:last-child{border-bottom:none;}
.e-t{font-size:11.5px;color:var(--steel);}
.e-e{font-size:12.5px;}
.e-s,.e-a{font-size:11.5px;text-align:right;color:var(--tx2);}
.econ-done .e-e{color:var(--tx3);}
.econ-done .e-a{color:var(--tx);}
.econ-key{background:rgba(192,139,62,.05);}
.econ-key .e-t,.econ-key .e-e{color:var(--amber);}

/* breadth */
.breadth{display:grid;grid-template-columns:repeat(4,1fr);}
.br{display:flex;flex-direction:column;gap:1px;padding:10px 8px;text-align:center;border-right:1px solid var(--ln-soft);}
.br:last-child{border-right:none;}
.br-v{font-size:15px;font-weight:500;}
.br-l{font-size:10.5px;color:var(--tx3);}

/* mood */
.mood-r{display:grid;grid-template-columns:1fr auto auto;gap:10px;align-items:baseline;padding:8px 12px;border-bottom:1px solid var(--ln-soft);}
.mood-r:last-child{border-bottom:none;}
.mo-l{font-size:12px;color:var(--tx2);}
.mo-v{font-size:13.5px;font-weight:500;}
.mo-s{font-size:10.5px;color:var(--tx3);width:96px;text-align:right;}

/* movers */
.mv{display:grid;grid-template-columns:50px 1fr 58px;gap:8px;align-items:baseline;padding:7px 12px;border-bottom:1px solid var(--ln-soft);}
.mv:last-child{border-bottom:none;}
.mv-t{font-size:12.5px;font-weight:500;}
.mv-n{font-size:11.5px;color:var(--tx3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.mv-c{font-size:12px;text-align:right;}

/* news */
.nw{display:flex;flex-direction:column;gap:2px;padding:8px 12px;border-bottom:1px solid var(--ln-soft);}
.nw:last-child{border-bottom:none;}
.nw-m{display:flex;gap:8px;align-items:baseline;}
.nw-s{font-family:'Roboto Condensed';font-size:10px;letter-spacing:.6px;color:var(--steel);}
.nw-t{font-size:10px;color:var(--tx3);}
.nw-h{font-size:12.5px;line-height:1.4;}

/* divider */
.divide{height:1px;background:var(--ln);margin:6px 0 0;}

/* ── signal section ── */
.signal{padding:16px clamp(12px,3vw,28px) 26px;background:linear-gradient(180deg,rgba(192,139,62,.03),transparent 340px);}
.sig-note{font-size:12.5px;color:var(--tx2);max-width:92ch;line-height:1.65;
  border-left:2px solid var(--amber-dim);padding:2px 0 2px 12px;margin-bottom:16px;}
.sig-note em{color:var(--tx);font-style:italic;}

.sig-grid{display:grid;grid-template-columns:1fr;gap:12px;}
@media(min-width:820px){.sig-grid{grid-template-columns:repeat(2,1fr);}}
@media(min-width:1360px){.sig-grid{grid-template-columns:repeat(3,1fr);}}

.sig{background:var(--p1);border:1px solid var(--ln-soft);border-top:2px solid var(--ln);
  padding:12px 14px 10px;display:flex;flex-direction:column;}
.t-strong{border-top-color:var(--amber);}
.t-build{border-top-color:var(--amber-dim);}
.t-late{border-top-color:var(--steel);}
.t-noise{border-top-color:var(--ln);}

.sig-top{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;}
.sig-id{display:flex;flex-direction:column;min-width:0;}
.sig-tkr{font-size:17px;font-weight:500;letter-spacing:.8px;}
.sig-name{font-size:11.5px;color:var(--tx2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.sig-sec{font-size:10.5px;color:var(--tx3);}
.sig-tier{text-align:right;flex:none;}
.tier-lab{font-family:'Roboto Condensed';font-size:10.5px;letter-spacing:.7px;color:var(--tx3);display:block;margin-bottom:4px;}
.t-strong .tier-lab{color:var(--amber);}
.t-build .tier-lab{color:var(--amber-dim);}
.t-late .tier-lab{color:var(--steel);}
.tier-meter{display:flex;gap:2px;justify-content:flex-end;}
.tm{width:13px;height:3px;background:var(--p3);}
.t-strong .tm.on{background:var(--amber);}
.t-build .tm.on{background:var(--amber-dim);}
.t-late .tm.on{background:var(--steel);}
.t-noise .tm.on{background:var(--tx3);}

.sig-metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:11px 0 9px;
  padding:9px 0;border-top:1px solid var(--ln-soft);border-bottom:1px solid var(--ln-soft);}
.m{display:flex;flex-direction:column;gap:1px;}
.m-v{font-size:13px;font-weight:500;}
.m-v.flag{color:var(--steel);}
.m-l{font-size:9.5px;color:var(--tx3);}
.m-src{grid-column:1 / -1;flex-direction:row;gap:5px;margin-top:5px;}
.src{font-size:10px;color:var(--tx3);border:1px solid var(--ln);padding:1px 7px;}
.src-on{color:var(--tx);border-color:var(--steel);}

.sig-ai{flex:1;display:flex;flex-direction:column;gap:6px;}
.ai-theme{font-family:'Roboto Condensed';font-size:13.5px;font-weight:500;margin:0;line-height:1.35;letter-spacing:.2px;}
.ai-why{font-size:12px;color:var(--tx2);margin:0;line-height:1.5;}
.verdict{font-family:'Roboto Condensed';font-size:10px;letter-spacing:.7px;padding:1px 6px;margin-right:7px;text-transform:uppercase;}
.v-strong{background:rgba(192,139,62,.16);color:var(--amber);}
.v-building{background:rgba(138,101,48,.18);color:var(--amber-dim);}
.v-weak{background:var(--p3);color:var(--tx3);}
.v-chasing{background:rgba(122,140,160,.14);color:var(--steel);}
.ai-caut{font-size:11px;color:var(--tx3);margin:0;font-style:italic;}
.sig-err{font-size:11.5px;color:var(--tx3);}

.sig-links{display:flex;gap:6px;margin-top:10px;padding-top:9px;border-top:1px solid var(--ln-soft);}
.lk{font-size:10.5px;color:var(--tx2);text-decoration:none;border:1px solid var(--ln);padding:2px 9px;}
.lk:hover{border-color:var(--amber-dim);color:var(--tx);}
.lk:focus-visible{outline:2px solid var(--amber);outline-offset:1px;}

/* shimmer */
.shim{display:block;background:linear-gradient(90deg,var(--p2) 0%,var(--p3) 50%,var(--p2) 100%);
  background-size:200% 100%;animation:sh 1.4s ease-in-out infinite;}
@keyframes sh{0%{background-position:200% 0;}100%{background-position:-200% 0;}}
@media(prefers-reduced-motion:reduce){.shim{animation:none;}}

/* themes — part III */
.part-three{background:var(--p2);border-bottom-color:var(--ln);}
.part-three .part-n{color:var(--steel-lt);border-color:var(--ln);}
.part-three .part-t{color:var(--tx);}
.themes{padding:16px clamp(12px,3vw,28px) 26px;}
.thm-note{font-size:12.5px;color:var(--tx2);max-width:92ch;line-height:1.65;
  border-left:2px solid var(--steel);padding:2px 0 2px 12px;margin-bottom:16px;}
.thm-grid{display:grid;grid-template-columns:1fr;gap:12px;}
@media(min-width:820px){.thm-grid{grid-template-columns:repeat(2,1fr);}}
@media(min-width:1360px){.thm-grid{grid-template-columns:repeat(4,1fr);}}
.thm{background:var(--p1);border:1px solid var(--ln-soft);border-top:2px solid var(--steel);
  padding:12px 14px 10px;display:flex;flex-direction:column;}
.thm-h{margin-bottom:6px;}
.thm-t{font-family:'Roboto Condensed';font-size:14.5px;font-weight:700;margin:0 0 3px;letter-spacing:.3px;}
.thm-tk{font-family:'Roboto Mono',monospace;font-size:10px;color:var(--tx3);letter-spacing:.4px;}
.thm-f{font-size:12px;color:var(--tx2);margin:0 0 10px;line-height:1.5;}
.thm-reads{flex:1;display:flex;flex-direction:column;border-top:1px solid var(--ln-soft);}
.thm-r{display:flex;flex-direction:column;gap:1px;padding:7px 0;border-bottom:1px solid var(--ln-soft);}
.thm-r:last-child{border-bottom:none;}
.thm-src{font-family:'Roboto Condensed';font-size:9.5px;letter-spacing:.7px;color:var(--steel-lt);}
.thm-txt{font-size:11.5px;color:var(--tx2);line-height:1.4;}
.thm-links{display:flex;gap:6px;margin-top:9px;padding-top:9px;border-top:1px solid var(--ln-soft);}

/* footer */
.ftr{border-top:1px solid var(--ln);background:var(--p1);padding:14px clamp(12px,3vw,28px) 20px;
  display:flex;flex-direction:column;gap:6px;}
.ftr-row{display:grid;grid-template-columns:96px 1fr;gap:12px;align-items:baseline;
  font-size:11.5px;color:var(--tx3);max-width:110ch;line-height:1.55;}
.ftr-k{font-family:'Roboto Condensed';font-size:10.5px;letter-spacing:.9px;color:var(--tx2);}
`;
