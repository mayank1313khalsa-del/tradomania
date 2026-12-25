// The Tradomania Five data (site/data/five.json, written by scripts/five.py).
import {dataUrl} from './data.js';
export {treemap, weight, heat} from './treemap.js';

let p = null;
export function loadFive() {
  p ||= fetch(dataUrl('five.json') + '?t=' + Math.floor(Date.now() / 36e5)).then(r => { if (!r.ok) throw new Error('five.json HTTP ' + r.status); return r.json(); });
  p.catch(() => { p = null; });
  return p;
}
