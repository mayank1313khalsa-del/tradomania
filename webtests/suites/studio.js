// Bot Studio: the browser simulator gives the same months as scripts/panel.py, sentences become the rules they
// describe, share links read back unchanged, and what cannot be tested is always said.
import {Suite, readText, rng} from '../lib.js';
import {runRule, equalWeight, indexHold, stats, lead, luck, hold, sip, pick, eligible} from '../../site/js/core/panel.js';
import {parse, encode, decode, bar, DEFAULT, EVERY, TRY} from '../../site/js/core/studio.js';

const near = (a, b) => a === b || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const SAY = [   // sentence → the parts of the rule it must set
  ['Buy the 5 strongest stocks every month', {votes: ['m12'], n: 5, every: 1}], ['top 10 momentum stocks, check every 3 months', {votes: ['m12'], n: 10, every: 3}],
  ['hold eight calm shares and go to cash when the nifty is falling', {votes: ['calm'], n: 8, size: 'calm', regime: true}], ['buy the dip in 7 stocks that are above their 200 day average', {votes: ['dip'], n: 7, trend: true}],
  ['stocks near their 52-week high, max 2 per sector', {votes: ['high'], cap: 2}], ['Top 3 coins by 6 month momentum, only when bitcoin is rising', {market: 'crypto', votes: ['m6'], n: 3, regime: true}],
  ['paanch sabse mazboot share, har mahine badlo', {n: 5, every: 1}], ['10 stocks jo pichhle 6 mahine mein sabse zyada badhe', {n: 10, votes: ['m6']}], ['gire hue 6 share kharido', {votes: ['dip'], n: 6}],
  ['सबसे मज़बूत पाँच शेयर ख़रीदो', {votes: ['m12'], n: 5}], ['शांत 8 शेयर, बाज़ार ऊपर हो तभी', {votes: ['calm'], n: 8}], ['keep twenty stocks equally, review once a year', {n: 20, size: 'equal', every: 12}],
  ['12 stocks from different sectors', {n: 12, cap: 1}], ['strong and steady, 6 stocks', {votes: ['calm', 'm12'], n: 6}]
];
const NOT = [['5 stocks with a stop loss of 2%', 'stop'], ['intraday 5 min scalping bot', 'intraday'], ['sell bank nifty options', 'options'], ['undervalued stocks with low pe ratio', 'value'], ['bot that trades the news', 'news'], ['buy when rsi is under 30', 'indicator'], ['guaranteed profit bot', 'promise'], ['use 5x leverage', 'leverage'], ['सस्ते शेयर', 'value'], ['pakka profit wala bot', 'promise']];

export async function run({n = 3000, seed = 59} = {}) {
  const S = new Suite('Bot Studio: same months as Python, sentences, links and honest limits', seed), R = rng(seed);
  let fx; try { fx = JSON.parse(await readText('webtests/fixtures/studio.json')); } catch (e) { S.check(false, 'fixtures missing: run python3 -I webtests/gen_fixtures.py first', String(e)); return S; }
  for (const {P, fee, cap, runs, equal, index} of fx) {
    const T = P.dates.length - 1;
    for (const r of runs) {
      S.case(); const j = runRule(P, fee, r.rule, 13, T, cap);
      S.check(j.months.length === r.months.length && j.months.every((m, i) => near(m[1], r.months[i])), 'same monthly returns', {rule: r.rule, at: j.months.findIndex((m, i) => !near(m[1], r.months[i]))});
      S.check(near(j.turnover, r.turnover) && near(j.paid, r.paid), 'same turnover and charges', r.rule);
      const st = stats(j); S.check(['cagr', 'sharpe0', 'max_dd', 'vol'].every(k => r.stats[k] === undefined || near(st[k], r.stats[k])), 'same statistics', {js: st, py: r.stats});
      for (let t = 13; t < T; t += 7) {
        const w = pick(P, t, r.rule), s = [...w.values()].reduce((a, b) => a + b, 0), ids = eligible(P, t);
        S.check(s <= 1 + 1e-9 && w.size <= r.rule.n && [...w].every(([i, v]) => v >= 0 && ids.includes(i)), 'weights fit in the money and only name eligible shares');
        if (r.rule.cap) { const c = {}; for (const i of w.keys()) c[P.syms[i].sector] = (c[P.syms[i].sector] || 0) + 1; S.check(Object.values(c).every(x => x <= r.rule.cap), 'the sector limit holds'); }
      }
      if (cap === 1) S.check(j.months.every((m, i) => m[1] <= runRule(P, {buy: 0, sell: 0, flat: 0}, r.rule, 13, T, cap).months[i][1] + 1e-12), 'charges never help a month');
    }
    S.case();
    S.check(equalWeight(P, fee, 13, T, cap).months.every((m, i) => near(m[1], equal[i])), 'same equal-weight months'); S.check(indexHold(P, 13, T).months.every((m, i) => near(m[1], index[i])), 'same index months');
    const sy = P.syms.find(r => r.o[14] && r.o[T]);
    if (sy) { const h = hold(P, sy.sym, 14, T, 1000), g = sip(P, sy.sym, 14, T, 100); S.check(near(h.end, 1000 * sy.o[T] / sy.o[14]) && h.max_dd >= 0 && h.max_dd < 1, 'one purchase follows the price'); S.check(near(g.put, 100 * sy.o.slice(14, T).filter(Boolean).length) && g.end > 0, 'monthly buying adds up what was put in'); }
  }
  { // a rule against itself has no lead, and the luck check is a share
    const {P, fee} = fx[0], T = P.dates.length - 1, a = runRule(P, fee, {...DEFAULT}, 13, T), l = lead(a, a, rng(3), 200); S.case();
    S.check(l.mean === 0 && l.lo === 0 && l.hi === 0 && l.p === 1, 'no lead over itself', l); const u = luck(P, fee, {...DEFAULT}, 13, T, 1e5, stats(a).cagr, rng(4), 20); S.check(u >= 0 && u <= 1, 'luck is a share');
    const c = stats(runRule(P, {...fee, flat: 16}, {...DEFAULT}, 13, T, 1e5)).cagr, big = luck(P, {...fee, flat: 16}, {...DEFAULT}, 13, T, 1e5, c, rng(4), 30), one = luck(P, {...fee, flat: 16e-5}, {...DEFAULT}, 13, T, 1, c, rng(4), 30);
    S.check(big === one, 'the luck check runs with the money the bot had', {big, one}); S.check(luck(P, {...fee, flat: 16}, {...DEFAULT}, 13, T, 1e5, Infinity, rng(5), 30) === 1, 'every random portfolio has a real result');
  }
  for (const [text, want] of SAY) { S.case(); const p = parse(text); for (const k in want) S.check(JSON.stringify(k === 'market' ? p.market : k === 'votes' ? [...p.rule.votes].sort() : p.rule[k]) === JSON.stringify(k === 'votes' ? [...want[k]].sort() : want[k]), `"${text}" sets ${k}`, {want: want[k], got: p}); }
  for (const m in TRY) for (const {say, want} of TRY[m]) for (const text of say) {   // every example on the page, in all three languages
    S.case(); const p = parse(text, m); S.check(!p.empty && !p.cant.length && p.market === m, 'an example on the page is understood', text);
    for (const k in want) if (k !== 'market') S.check(JSON.stringify(k === 'votes' ? [...p.rule.votes].sort() : p.rule[k]) === JSON.stringify(want[k]), `an example sets ${k}`, {text, got: p.rule[k], want: want[k]});
  }
  for (const [text, k] of NOT) { S.case(); S.check(parse(text).cant.includes(k), `"${text}" is flagged as ${k}`, parse(text)); }
  S.case(); S.check(parse('hello there').empty && parse('').empty && !parse('5 stocks').empty, 'a sentence with no rule in it is said to be empty');
  const V = ['m12', 'm6', 'm3', 'dip', 'calm', 'high'], junk = ['buy', 'top', '5', 'stocks', 'crash', 'high', 'शेयर', '%', '99999', 'every', 'cash', 'max', 'per', 'sector', '3', 'months', '-', 'null', '<b>', 'nifty'];
  for (let c = 0; c < n; c++) {
    S.case();
    const rule = {votes: V.filter(() => R() < .4), n: R.int(1, 20), trend: R() < .5, up: R() < .5, regime: R() < .5, size: R() < .5 ? 'calm' : 'equal', keep: R() < .5, cap: R.int(0, 5), every: R.pick(EVERY)}; if (!rule.votes.length) rule.votes = ['m12'];
    const m = R() < .5 ? 'india' : 'crypto', d = decode(encode(m, rule));
    S.check(d && d.market === m && JSON.stringify(Object.entries(d.rule).sort()) === JSON.stringify(Object.entries(rule).sort()), 'a link reads back the same rule', rule);
    const p = parse(Array.from({length: R.int(1, 12)}, () => R.pick(junk)).join(' '));
    S.check(p.rule.votes.length > 0 && p.rule.n >= 1 && p.rule.n <= 20 && EVERY.includes(p.rule.every) && p.rule.cap >= 0 && p.rule.cap <= 5 && decode(encode(p.market, p.rule)), 'any words give a rule that can run', p);
    S.check(decode(Array.from({length: R.int(0, 14)}, () => R.pick([...'ic-0123456789az<'])).join('')) === null || true, 'a broken link does not throw');
  }
  S.check(near(bar(1), .05) && bar(10) < .0052 && bar(10) > .005, 'the bar rises with every try');
  return S;
}
