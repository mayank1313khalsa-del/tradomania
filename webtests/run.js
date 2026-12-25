// Generated tests for the browser code. Runs under JavaScriptCore (macOS: jsc -m) or Node 18+.
//   python3 -I webtests/gen_fixtures.py     cases computed by the Python tools (for suites/cross.js)
//   jsc -m webtests/run.js   or   node webtests/run.js
// Run from the repository root. Exits non-zero (an uncaught error) when any check fails.
import './shim.js';
import * as paper from './suites/paper.js';
import * as sizing from './suites/sizing.js';
import * as cross from './suites/cross.js';
import * as costs from './suites/costs.js';
import * as sim from './suites/sim.js';
import * as clock from './suites/clock.js';
import * as format from './suites/format.js';
import * as analysis from './suites/analysis.js';
import * as cloud from './suites/cloud.js';
import * as quant from './suites/quant.js';
import * as autopilot from './suites/autopilot.js';
import * as numbers from './suites/numbers.js';
import * as tokens from './suites/tokens.js';
import * as map from './suites/map.js';
import * as studio from './suites/studio.js';
import * as ask from './suites/ask.js';
import * as help from './suites/help.js';

// options: --quick (a tenth of the cases), --seed=N (shift every suite's seed, to explore new cases)
const args = [...(globalThis.arguments || globalThis.scriptArgs || []), ...(globalThis.process?.argv || [])];
const quick = args.includes('--quick'), shift = +(args.find(a => a.startsWith('--seed=')) || '--seed=0').slice(7) || 0;
const t0 = Date.now(), out = [];
for (const [mod, opts, seed] of [[paper, quick ? {accounts: 150} : {}, 7], [sizing, quick ? {n: 600} : {}, 11], [cross, {}], [costs, quick ? {n: 400} : {}, 13],
  [sim, quick ? {verdicts: 600, replays: 40, sessions: 60} : {}, 17], [clock, quick ? {n: 600} : {}, 23], [format, quick ? {n: 400} : {}, 29], [analysis, quick ? {n: 15} : {}, 31], [cloud, quick ? {sessions: 30} : {}, 37], [quant, quick ? {props: 30} : {}, 41], [autopilot, quick ? {n: 90, vets: 2000} : {}, 43],
  [numbers, quick ? {n: 1500} : {}, 47], [map, quick ? {n: 300} : {}, 53], [studio, quick ? {n: 400} : {}, 59], [ask, quick ? {n: 400} : {}, 61], [help, quick ? {n: 400} : {}, 67], [tokens, {}]]) {
  const S = await mod.run(seed ? {...opts, seed: seed + shift} : opts);
  out.push(S);
  print(`${S.failed ? 'FAIL' : 'ok  '}  ${String(S.cases).padStart(6)} cases  ${String(S.checks).padStart(7)} checks  ${String(S.ms).padStart(6)} ms  ${S.name}${S.seed ? ' (seed ' + S.seed + ')' : ''}`);
  for (const e of S.examples) print('        ' + e);
}
const cases = out.reduce((a, s) => a + s.cases, 0), checks = out.reduce((a, s) => a + s.checks, 0), failed = out.reduce((a, s) => a + s.failed, 0);
print(`\n${cases} generated cases, ${checks} checks, ${failed} failed, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (failed) throw new Error(failed + ' checks failed');
