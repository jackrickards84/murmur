// Runs every smoke test in turn and prints a summary.
// Pass source ids to run a subset: node scripts/smoke/all.mjs rss apewisdom
import { runSmoke, SOURCES } from './_run.mjs';

const wanted = process.argv.slice(2);
const ids = wanted.length ? wanted.filter((id) => SOURCES[id]) : Object.keys(SOURCES);

const results = [];
for (const id of ids) {
  results.push(await runSmoke(id));
  console.log('');
}

console.log('Summary');
for (const r of results) {
  console.log(`  ${r.status.padEnd(11)} ${r.name}${r.ok ? '' : `  (${r.kind}: ${r.error})`}`);
}
const requiredFailed = results.filter((r) => r.required && !r.ok);
const optionalDown = results.filter((r) => !r.required && !r.ok);
console.log(`\n${results.filter((r) => r.ok).length} of ${results.length} passed. Required failing: ${requiredFailed.length}. Optional unavailable: ${optionalDown.length}.`);
process.exitCode = requiredFailed.length ? 1 : 0;
