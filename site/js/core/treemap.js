// The stock map: tile layout, tile size and colour strength. No page code, so webtests can run it.
/** Squarified treemap: [{v}] into {x, y, w, h}; returns rects in the order of `items`. Values must be positive. */
export function treemap(items, x, y, w, h) {
  const out = new Array(items.length), total = items.reduce((a, b) => a + b.v, 0);
  if (!(total > 0) || w <= 0 || h <= 0) return items.map(() => ({x, y, w: 0, h: 0}));
  const k = w * h / total, q = items.map((it, i) => ({i, a: it.v * k})).sort((a, b) => b.a - a.a || a.i - b.i);
  const worst = (row, s, side) => { const m = s * s, l = side * side; return Math.max(l * row[0].a / m, m / (l * row[row.length - 1].a)); };
  while (q.length) {
    const side = Math.min(w, h), row = [q.shift()];
    let s = row[0].a;
    while (q.length && worst([...row, q[0]], s + q[0].a, side) <= worst(row, s, side)) { s += q[0].a; row.push(q.shift()); }
    const d = q.length ? s / side : (w >= h ? w : h);
    let o = 0;
    for (const r of row) {
      const len = r.a / s * side;
      out[r.i] = w >= h ? {x, y: y + o, w: d, h: len} : {x: x + o, y, w: len, h: d};
      o += len;
    }
    if (w >= h) { x += d; w -= d; } else { y += d; h -= d; }
  }
  return out;
}
/** Tile size: the square root of traded value, so one giant does not hide the rest. */
export const weight = r => Math.sqrt(Math.max(1, r.tv || 1));
/** Strength of a move, -1 to 1, against a span that is normal for the period. */
export const heat = (v, key) => v == null ? 0 : Math.max(-1, Math.min(1, v / {r1: .12, r6: .35, r12: .6}[key]));
