// Anthropic API helper. The key is read from MURMUR_ANTHROPIC_KEY and passed explicitly.
// It is never exported as ANTHROPIC_API_KEY. Only the snapshot job calls this: visitors never do.
import { getKey } from './env.mjs';
import { getJson, request, SourceError } from './http.mjs';

export const meta = { id: 'anthropic', name: 'Anthropic API', required: true, key: 'MURMUR_ANTHROPIC_KEY' };

const BASE = 'https://api.anthropic.com/v1';
const VERSION = '2023-06-01';

// Standard list prices in USD per million tokens, checked against
// https://platform.claude.com/docs/en/about-claude/pricing on 2026-12-16.
// Haiku 5.5 uses these rates for prompts up to 100,000 tokens; MURMUR's prompts are far below that.
//
// `request` holds per-model settings that keep the brief cheap. On Sonnet 5.5 and Opus 5.5 thinking is
// always on and counts toward max_tokens, so effort is set low; Sonnet can also skip up-front thinking.
// (Checked against the Sonnet 5.5 and Opus 5.5 migration guides on 2026-12-16.)
export const MODELS = {
  'claude-haiku-5-5': { label: 'Claude Haiku 5.5', inputPerMTok: 0.1, outputPerMTok: 0.5, request: {} },
  'claude-sonnet-5-5': {
    label: 'Claude Sonnet 5.5', inputPerMTok: 2, outputPerMTok: 10,
    request: { thinking: { type: 'between_tools' }, output_config: { effort: 'low' } },
  },
  'claude-opus-5-5': { label: 'Claude Opus 5.5', inputPerMTok: 4, outputPerMTok: 20, request: { output_config: { effort: 'low' } } },
};

function headers() {
  const k = getKey(meta.key);
  if (!k) throw new SourceError(`${meta.key} is not set`, { kind: 'missing_key' });
  return { 'x-api-key': k, 'anthropic-version': VERSION, 'content-type': 'application/json' };
}

/** Free call (no tokens): confirms the key works and which model ids exist. */
export async function listModels() {
  const json = await getJson(`${BASE}/models?limit=100`, { headers: headers() });
  return (json.data || []).map((m) => ({ id: m.id, name: m.display_name }));
}

export function costUsd(model, usage) {
  const p = MODELS[model];
  if (!p || !usage) return null;
  const input = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0);
  return +((input * p.inputPerMTok + (usage.output_tokens || 0) * p.outputPerMTok) / 1e6).toFixed(6);
}

/** One Messages call. Returns text, token usage and cost. */
export async function message({ model, system, user, maxTokens = 2000 }) {
  const base = { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] };
  const extras = MODELS[model]?.request || {};
  const send = (body) => request(`${BASE}/messages`, { method: 'POST', headers: headers(), timeoutMs: 180000, body: JSON.stringify(body) });

  let res = await send({ ...base, ...extras });
  let json = await res.json().catch(() => null);
  // A 400 means the request was rejected before any tokens were used. If the cost-saving settings are
  // the cause (they differ by model), send the plain request once instead.
  if (res.status === 400 && Object.keys(extras).length) {
    res = await send(base);
    json = await res.json().catch(() => null);
  }
  if (!res.ok) {
    throw new SourceError(`HTTP ${res.status}: ${json?.error?.message || 'request failed'}`, { status: res.status, kind: res.status === 429 ? 'rate_limit' : 'http' });
  }
  const text = (json.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return { model: json.model, text, usage: json.usage, stopReason: json.stop_reason, costUsd: costUsd(model, json.usage) };
}

export async function smoke() {
  const models = await listModels();
  const ids = new Set(models.map((m) => m.id));
  const lines = [`Key accepted. Models visible to this key: ${models.length} (this check uses no tokens)`];
  for (const want of Object.keys(MODELS)) {
    const exact = ids.has(want);
    const dated = models.find((m) => m.id.startsWith(`${want}-`));
    lines.push(`  ${want.padEnd(20)} ${exact ? 'available' : dated ? `available as ${dated.id}` : 'NOT FOUND'}`);
  }
  return lines;
}
