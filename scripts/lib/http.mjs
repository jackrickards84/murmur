// Small fetch helpers: timeout, clear errors, and no secrets in any message.
import { redact, userAgent } from './env.mjs';

export class SourceError extends Error {
  constructor(message, { status = null, kind = 'error' } = {}) {
    super(redact(message));
    this.name = 'SourceError';
    this.status = status;
    this.kind = kind; // 'missing_key' | 'network' | 'http' | 'rate_limit' | 'premium' | 'parse' | 'error'
  }
}

function describeNetworkError(err) {
  const cause = err?.cause;
  const code = cause?.code || err?.code || '';
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return 'timed out';
  if (code) return `network error (${code})`;
  return `network error (${redact(cause?.message || err?.message || 'unknown')})`;
}

export async function request(url, { headers = {}, timeoutMs = 20000, method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      body,
      headers: { 'User-Agent': userAgent(), Accept: 'application/json, text/xml, */*', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new SourceError(describeNetworkError(err), { kind: 'network' });
  }
  return res;
}

async function failFromResponse(res) {
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 160).replace(/\s+/g, ' ');
  } catch { /* ignore */ }
  const kind = res.status === 429 ? 'rate_limit' : 'http';
  throw new SourceError(`HTTP ${res.status}${detail ? `: ${detail}` : ''}`, { status: res.status, kind });
}

export async function getJson(url, opts = {}) {
  const res = await request(url, opts);
  if (!res.ok) await failFromResponse(res);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new SourceError(`response was not JSON: ${text.slice(0, 120).replace(/\s+/g, ' ')}`, { kind: 'parse' });
  }
}

export async function getText(url, opts = {}) {
  const res = await request(url, opts);
  if (!res.ok) await failFromResponse(res);
  return res.text();
}

/** Wrap any source call so it returns { ok, data } or { ok:false, error, kind } and never throws. */
export async function soft(source, fn) {
  const startedAt = Date.now();
  try {
    const data = await fn();
    return { source, ok: true, ms: Date.now() - startedAt, data };
  } catch (err) {
    return {
      source,
      ok: false,
      ms: Date.now() - startedAt,
      kind: err?.kind || 'error',
      error: redact(err?.message || String(err)),
    };
  }
}
