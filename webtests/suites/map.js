// The stock map's layout: every tile gets an area in proportion to its value, inside the frame, with no overlap.
import {Suite, rng} from '../lib.js';
import {treemap, heat, weight} from '../../site/js/core/treemap.js';

export async function run({n = 1500, seed = 53} = {}) {
  const S = new Suite('Stock map: tile areas, bounds and no overlaps', seed), R = rng(seed);
  for (let c = 0; c < n; c++) {
    S.case();
    const k = 1 + Math.floor(R() * 40), items = Array.from({length: k}, () => ({v: .01 + R() ** 3 * 1000}));
    const W = 40 + R() * 1200, H = 40 + R() * 800, X = R() * 50, Y = R() * 50;
    const r = treemap(items, X, Y, W, H), total = items.reduce((a, b) => a + b.v, 0), e = 1e-6 * (W + H);
    S.check(r.length === k && r.every(Boolean), 'one tile for each item');
    S.check(r.every((t, i) => Math.abs(t.w * t.h - items[i].v / total * W * H) < 1e-6 * W * H), 'area is in proportion to value');
    S.check(r.every(t => t.x >= X - e && t.y >= Y - e && t.x + t.w <= X + W + e && t.y + t.h <= Y + H + e), 'tiles stay in the frame');
    let hit = false;
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) { const a = r[i], b = r[j]; if (a.x + a.w > b.x + e && b.x + b.w > a.x + e && a.y + a.h > b.y + e && b.y + b.h > a.y + e) hit = true; }
    S.check(!hit, 'tiles do not overlap');
  }
  S.case();
  S.check(heat(null, 'r1') === 0 && heat(9, 'r12') === 1 && heat(-9, 'r6') === -1 && heat(.06, 'r1') === .5, 'colour strength is bounded and signed');
  S.check(weight({tv: 0}) === 1 && weight({tv: 400}) === 20, 'tile size is the square root of traded value');
  return S;
}
