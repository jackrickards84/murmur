// Fails if any key value, or anything shaped like a key, appears in tracked files or git history.
// Run before every push: npm run check:secrets
import { execFileSync } from 'node:child_process';
import { getKey, loadEnv, SECRET_NAMES } from './lib/env.mjs';

loadEnv();

function git(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  } catch (err) {
    return err.stdout || '';
  }
}

const problems = [];

// 1. .env must be ignored and must never have been committed.
if (!git(['check-ignore', '.env']).trim()) problems.push('.env is not git-ignored');
if (git(['log', '--all', '--oneline', '--', '.env']).trim()) problems.push('.env appears in git history');
if (git(['ls-files', '.env']).trim()) problems.push('.env is tracked');

// 2. Exact key values, checked without ever printing them.
const history = git(['log', '--all', '-p', '--no-color']);
const tracked = git(['grep', '-I', '-n', '', '--', '.']);
for (const name of SECRET_NAMES) {
  const v = getKey(name);
  if (!v || v.length < 8) continue;
  if (history.includes(v)) problems.push(`${name} value found in git history`);
  if (tracked.includes(v)) problems.push(`${name} value found in tracked files`);
}

// 3. Key-shaped strings, in case a key was pasted that is not in this machine's .env.
const shapes = [
  { label: 'Anthropic key', re: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { label: 'key assigned in a file', re: /(?:FRED_API_KEY|FINNHUB_API_KEY|ALPHAVANTAGE_API_KEY|MURMUR_ANTHROPIC_KEY)\s*[=:]\s*["']?[A-Za-z0-9_-]{12,}/ },
  { label: 'key in a URL', re: /[?&](?:api_key|apikey|token)=[A-Za-z0-9_-]{12,}/ },
];
for (const { label, re } of shapes) {
  if (re.test(history)) problems.push(`${label} pattern found in git history`);
  if (re.test(tracked)) problems.push(`${label} pattern found in tracked files`);
}

const commits = git(['rev-list', '--all', '--count']).trim() || '0';
const known = SECRET_NAMES.filter((n) => getKey(n)).length;
if (problems.length) {
  console.log(`SECRET CHECK FAILED (${commits} commits scanned)`);
  for (const p of problems) console.log(`  - ${p}`);
  console.log('Stop: do not push. If a key was committed, rotate it.');
  process.exitCode = 1;
} else {
  console.log(`Secret check passed: ${commits} commits and all tracked files scanned, ${known} of ${SECRET_NAMES.length} key values compared, no key found.`);
}
