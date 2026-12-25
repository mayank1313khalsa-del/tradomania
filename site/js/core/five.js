// The files scripts/five.py writes: five.json (the bot and its test) and history-<market>.json (the monthly panel).
import {dataUrl} from './data.js';
export {treemap, weight, heat} from './treemap.js';

const cache = {};
function load(f) {
  cache[f] ||= fetch(dataUrl(f) + '?t=' + Math.floor(Date.now() / 36e5)).then(r => { if (!r.ok) throw new Error(f + ' HTTP ' + r.status); return r.json(); });
  cache[f].catch(() => { delete cache[f]; });
  return cache[f];
}
export const loadFive = () => load('five.json');
/** Company results by scripts/results.py: {built_at, syms: {SYM: {y, q, cur}}}. */
export const loadResults = () => load('results.json');
export const loadHistory = market => load(`history-${market === 'crypto' ? 'crypto' : 'india'}.json`);
