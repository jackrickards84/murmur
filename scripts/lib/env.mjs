// Loads .env into process.env (if the file exists) and provides redaction.
// Rules: never print a key, never log a key, never put a key in an error message.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const SECRET_NAMES = [
  'FRED_API_KEY',
  'FINNHUB_API_KEY',
  'ALPHAVANTAGE_API_KEY',
  'MURMUR_ANTHROPIC_KEY',
];

let loaded = false;

/** Read KEY=value lines from .env. Existing environment variables win (CI sets real ones). */
export function loadEnv(file = '.env') {
  if (loaded) return;
  loaded = true;
  const path = resolve(process.cwd(), file);
  if (!existsSync(path)) return;
  for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const name = line.slice(0, eq).trim().replace(/^export\s+/, '');
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    // Guardrail: the Anthropic key must stay under its MURMUR_ name.
    if (name === 'ANTHROPIC_API_KEY') continue;
    if (process.env[name] === undefined || process.env[name] === '') process.env[name] = value;
  }
}

/** Returns the key, or null when it is missing. Never throws, never prints. */
export function getKey(name) {
  loadEnv();
  const v = process.env[name];
  return v && v.trim() ? v.trim() : null;
}

/** "set" / "missing" only. Safe to print. */
export function keyStatus(name) {
  return getKey(name) ? 'set' : 'missing';
}

/** Remove every known secret value from a string before it is printed or saved. */
export function redact(text) {
  loadEnv();
  let out = String(text ?? '');
  for (const name of SECRET_NAMES) {
    const v = process.env[name];
    if (v && v.length >= 6) out = out.split(v).join('[redacted]');
  }
  // Belt and braces: strip key-looking query parameters even if the value is unknown.
  out = out.replace(/([?&](?:api_key|apikey|token|key)=)[^&\s"']+/gi, '$1[redacted]');
  return out;
}

/** Contact string for User-Agent headers (SEC EDGAR and Wikimedia ask for one). */
export function contact() {
  loadEnv();
  const email = (process.env.MURMUR_CONTACT_EMAIL || '').trim();
  return email || null;
}

export function userAgent() {
  const c = contact();
  return c ? `MURMUR student project ${c}` : 'MURMUR student project (contact not configured)';
}
