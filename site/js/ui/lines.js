// One line chart for growth over time, on a doubling scale, with a crosshair that names every value.
import {esc} from '../core/util.js';
const wide = () => innerWidth < 640 ? 350 : 720, H = 300, L = 8, R = 78, T = 10, B = 26;
export const dayName = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});
/** series: [{name, col, pts: [[date, value], ...], dash}], all on the same dates; the last one is drawn on top. */
export function lines(series, fmt, label, h = H) {
  const W = wide(), n = series[0].pts.length, all = series.flatMap(s => s.pts.map(p => p[1])).filter(v => v > 0), lo0 = Math.min(...all), hi0 = Math.max(...all), base = series[0].pts.find(p => p[1] > 0)[1];
  let lo = Math.floor(Math.log2(lo0 / base) - 1e-9), hi = Math.ceil(Math.log2(hi0 / base) + 1e-9), st = 1; if (hi - lo > 6) st = Math.ceil((hi - lo) / 6); if (hi === lo) hi++;
  const X = i => L + i / Math.max(1, n - 1) * (W - L - R), Y = v => T + (hi - Math.log2(v / base)) / (hi - lo) * (h - T - B);
  const grid = []; for (let p = lo; p <= hi; p += st) grid.push(`<line x1="${L}" x2="${W - R}" y1="${Y(base * 2 ** p)}" y2="${Y(base * 2 ** p)}" stroke="var(--line)"/><text x="${W - R + 6}" y="${Y(base * 2 ** p) + 4}">${esc(fmt(base * 2 ** p))}</text>`);
  const ys = series[0].pts.map((p, i) => [p[0].slice(0, 4), i]).filter(([y], i, a) => i && y !== a[i - 1][0]), skip = Math.ceil(ys.length / (W < 500 ? 4 : 7));
  const path = s => { let pen = 'M', d = ''; s.pts.forEach((p, i) => { if (!(p[1] > 0)) return; d += pen + X(i).toFixed(1) + ' ' + Y(p[1]).toFixed(1); pen = 'L'; }); return d; };
  return `<div class="lines" data-lines><div class="lkey">${series.map(s => `<span><i style="background:${s.col}"></i>${esc(s.name)}</span>`).join('')}</div><svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(label)}">${grid.join('')}
    ${ys.filter((_, i) => i % skip === 0).map(([y, i]) => `<text x="${X(i)}" y="${h - 6}" text-anchor="middle">${y}</text>`).join('')}${series.map(s => `<path class="ln" style="stroke:${s.col}${s.dash ? ';stroke-dasharray:5 4' : ''}" d="${path(s)}"/>`).join('')}<line class="cross" y1="${T}" y2="${h - B}" stroke="var(--text3)" hidden/></svg><div class="ltip" hidden></div></div>`;
}
export function bindLines(box, series, fmt) {
  const svg = box.querySelector('svg'), W = svg.viewBox.baseVal.width, tip = box.querySelector('.ltip'), cross = box.querySelector('.cross'), n = series[0].pts.length;
  const at = e => {
    const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (n - 1)))), px = L + i / Math.max(1, n - 1) * (W - L - R);
    cross.removeAttribute('hidden'); cross.setAttribute('x1', px); cross.setAttribute('x2', px); tip.hidden = false;
    tip.innerHTML = `<b>${esc(dayName(series[0].pts[i][0]))}</b>${series.map(s => `<div>${esc(s.name)}: ${s.pts[i][1] > 0 ? esc(fmt(s.pts[i][1])) : '–'}</div>`).join('')}`;
    const left = px / W * r.width; tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, left > r.width / 2 ? left - tip.offsetWidth - 10 : left + 10)) + 'px'; tip.style.top = '40px';
  };
  svg.addEventListener('pointermove', at); svg.addEventListener('pointerdown', at);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('hidden', ''); });
}
