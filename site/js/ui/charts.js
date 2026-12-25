// Canvas charts: interactive candlesticks with draggable plan lines, area lines, the
// Time Machine fan, histograms and the equity curve. Theme-aware, DPR-sharp, touch-friendly.
import {money, hm, esc, dp, num} from '../core/util.js';
import {reduced} from './dom.js';

const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const colors = () => ({em: css('--em'), rd: css('--rd'), cy: css('--cy'), vi: css('--vi'), am: css('--am'), text: css('--text'), text2: css('--text2'), text3: css('--text3'), line: css('--line'), line2: css('--line2'), bg2: css('--bg2'), surface: css('--surface')});
const alpha = (hex, a) => { if (!hex.startsWith('#')) return hex; const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const FONT = '11.5px Inter, system-ui, sans-serif';

class Base {
  constructor(el) {
    this.el = el; el.classList.add('chart');
    el.innerHTML = '<canvas></canvas><div class="tip" role="status"></div>';
    this.cv = el.querySelector('canvas'); this.tip = el.querySelector('.tip'); this.g = this.cv.getContext('2d');
    this.ro = new ResizeObserver(() => { cancelAnimationFrame(this.rz); this.rz = requestAnimationFrame(() => this.resize()); }); this.ro.observe(el);   // next frame: no resize loop
    this.p = null; this.raf = 0; this.k = 1;
  }
  resize() { const r = this.el.getBoundingClientRect(), d = devicePixelRatio || 1; if (!r.width) return; this.w = r.width; this.h = r.height; this.cv.width = r.width * d; this.cv.height = r.height * d; this.g.setTransform(d, 0, 0, d, 0, 0); this.draw(); }
  animateIn(ms = 900) { if (reduced()) { this.k = 1; this.draw(); return; } const t0 = performance.now(); cancelAnimationFrame(this.raf); const step = t => { this.k = Math.min(1, (t - t0) / ms); this.k = 1 - (1 - this.k) ** 3; this.draw(); if (this.k < 1) this.raf = requestAnimationFrame(step); }; this.k = 0; this.raf = requestAnimationFrame(step); }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); cancelAnimationFrame(this.rz); }
  showTip(html, x, y) { this.tip.innerHTML = html; this.tip.classList.add('on'); const tw = this.tip.offsetWidth, th = this.tip.offsetHeight; this.tip.style.left = Math.min(Math.max(4, x + 12), this.w - tw - 4) + 'px'; this.tip.style.top = Math.max(4, Math.min(y - th - 10, this.h - th - 4)) + 'px'; }
  hideTip() { this.tip.classList.remove('on'); }
}

// ---------------------------------------------------------------- candlesticks
/** opts: {bars:[[o,h,l,c]], times:[minute] , vols?, cur, tz, OR:{hi,lo}, lines:[{key,v,label,color,drag}], marks:[{i,v,color}], onDrag(key,v), onDragEnd} */
export class Candles extends Base {
  constructor(el, opts) { super(el); this.set(opts); this.bind(); this.animateIn(1100); }
  set(o) { this.o = {...this.o, ...o}; this.draw(); }
  scale() {
    const {bars, lines = [], OR} = this.o, padR = 86, padB = 22, padT = 10;
    let lo = Infinity, hi = -Infinity;
    for (const b of bars) { lo = Math.min(lo, b[2]); hi = Math.max(hi, b[1]); }
    for (const l of lines) if (l.v > 0) { lo = Math.min(lo, l.v); hi = Math.max(hi, l.v); }
    if (OR) { lo = Math.min(lo, OR.lo); hi = Math.max(hi, OR.hi); }
    const pad = (hi - lo) * 0.08 || hi * 0.01 || 1; lo -= pad; hi += pad;
    const n = Math.max(bars.length, 24), cw = (this.w - padR) / n;
    return {lo, hi, padR, padB, padT, cw, n, X: i => i * cw + cw / 2, Y: v => padT + (hi - v) / (hi - lo) * (this.h - padT - padB), V: y => hi - (y - padT) / (this.h - padT - padB) * (hi - lo)};
  }
  draw() {
    if (!this.w || !this.o?.bars) return;
    const g = this.g, C = colors(), {bars, times = [], vols, OR, lines = [], marks = [], cur} = this.o, s = this.scale();
    g.clearRect(0, 0, this.w, this.h);
    // grid
    g.strokeStyle = C.line; g.lineWidth = 1; g.font = FONT; g.fillStyle = C.text3;
    for (let i = 0; i <= 4; i++) { const v = s.lo + (s.hi - s.lo) * i / 4, y = s.Y(v); g.beginPath(); g.moveTo(0, y); g.lineTo(this.w - s.padR, y); g.stroke(); g.fillText(fmtP(v), this.w - s.padR + 6, y + 4); }
    if (OR) { g.fillStyle = alpha(C.cy, .08); g.fillRect(0, s.Y(OR.hi), this.w - s.padR, s.Y(OR.lo) - s.Y(OR.hi)); const ol = this.o.orLabel || 'Opening range', ow = g.measureText(ol).width; g.fillStyle = alpha(C.bg2, .82); g.fillRect(2, s.Y(OR.hi) - 17, ow + 8, 15); g.fillStyle = C.cy; g.fillText(ol, 6, s.Y(OR.hi) - 5); }
    // volume
    if (vols && vols.length) { const mv = Math.max(...vols) || 1; g.fillStyle = alpha(C.text3, .25); bars.forEach((b, i) => { const h = vols[i] / mv * (this.h * .16); g.fillRect(s.X(i) - s.cw * .35, this.h - s.padB - h, Math.max(1, s.cw * .7), h); }); }
    const show = Math.ceil(bars.length * this.k);
    for (let i = 0; i < show; i++) {
      const [o, h, l, c] = bars[i], up = c >= o, col = up ? C.em : C.rd, x = s.X(i);
      g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(x, s.Y(h)); g.lineTo(x, s.Y(l)); g.stroke();
      const y1 = s.Y(Math.max(o, c)), y2 = s.Y(Math.min(o, c));
      g.fillStyle = up ? alpha(col, .85) : col; g.fillRect(x - s.cw * .34, y1, Math.max(1, s.cw * .68), Math.max(1, y2 - y1));
    }
    for (const l of lines) {
      if (!(l.v > 0)) continue;
      const y = s.Y(l.v), col = C[l.color] || l.color || C.text;
      g.strokeStyle = col; g.lineWidth = l.drag ? 1.6 : 1.2; g.setLineDash(l.dash === false ? [] : [6, 5]);
      g.beginPath(); g.moveTo(0, y); g.lineTo(this.w - s.padR, y); g.stroke(); g.setLineDash([]);
      // the price in a tag inside the right-hand gutter, the name above the line at the plot's edge
      const txt = fmtP(l.v); g.font = '600 11.5px Inter, system-ui'; const tw = Math.min(g.measureText(txt).width + 12, s.padR - 2);
      g.fillStyle = col; roundRect(g, this.w - tw - 1, y - 10, tw, 20, 6); g.fill();
      g.fillStyle = l.color === 'text' ? C.bg2 : '#04101a'; g.fillText(txt, this.w - tw + 5, y + 4);
      if (l.label) {   // on a soft backing so candles behind it do not hide the words
        g.font = '600 11px Inter, system-ui'; g.textAlign = 'right';
        const lx = this.w - s.padR - (l.drag ? 26 : 6), tw = g.measureText(l.label).width;
        g.fillStyle = alpha(C.bg2, .82); g.fillRect(lx - tw - 4, y - 17, tw + 8, 15);
        g.fillStyle = col; g.fillText(l.label, lx, y - 5); g.textAlign = 'left';
      }
      g.font = FONT;
      if (l.drag) { g.fillStyle = col; g.beginPath(); g.arc(this.w - s.padR - 14, y, 6, 0, 7); g.fill(); g.strokeStyle = C.bg2; g.lineWidth = 2; g.stroke(); }
    }
    for (const m of marks) { if (m.i == null || m.i >= show) continue; g.strokeStyle = C[m.color] || C.text; g.lineWidth = 2; g.beginPath(); g.arc(s.X(m.i), s.Y(m.v), 6, 0, 7); g.stroke(); }
    // time axis
    g.fillStyle = C.text3; g.font = FONT;
    if (times.length) { g.fillText(hm(times[0]), 2, this.h - 6); g.textAlign = 'right'; g.fillText(hm(times[times.length - 1] + 5), this.w - s.padR, this.h - 6); g.textAlign = 'left'; }
    if (this.cross != null && this.cross < bars.length) { const x = s.X(this.cross); g.strokeStyle = C.line2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, this.h - s.padB); g.stroke(); }
    function fmtP(v) { if (cur === 'PTS') return num(v, 2); return money(v, cur === 'USDT' ? 'USD' : cur || 'INR', {d: dp(v)}).replace('$', cur === 'USDT' ? '' : '$'); }
  }
  bind() {
    const cv = this.cv; let drag = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
    cv.addEventListener('pointerdown', e => {
      const {x, y} = pos(e), s = this.scale();
      const hit = (this.o.lines || []).filter(l => l.drag && l.v > 0).map(l => ({l, d: Math.abs(s.Y(l.v) - y)})).sort((a, b) => a.d - b.d)[0];
      if (hit && hit.d < 18) { drag = hit.l.key; cv.setPointerCapture(e.pointerId); e.preventDefault(); this.el.style.touchAction = 'none'; }
      void x;
    });
    cv.addEventListener('pointermove', e => {
      const {x, y} = pos(e), s = this.scale();
      if (drag) { const v = s.V(y); this.o.onDrag && this.o.onDrag(drag, v); return; }
      const i = Math.floor(x / s.cw);
      const b = this.o.bars[i];
      if (b && x < this.w - s.padR) {
        this.cross = i; this.draw();
        const t = this.o.times?.[i];
        this.showTip(`<b>${t != null ? hm(t) : ''}${this.o.tz ? ' ' + esc(this.o.tz) : ''}</b><br>O ${fmt(b[0])} · H ${fmt(b[1])}<br>L ${fmt(b[2])} · C <b>${fmt(b[3])}</b>${this.o.vols?.[i] != null ? '<br>Vol ' + Math.round(this.o.vols[i]).toLocaleString('en-IN') : ''}`, x, y);
      } else { this.cross = null; this.hideTip(); this.draw(); }
      const near = (this.o.lines || []).some(l => l.drag && Math.abs(s.Y(l.v) - y) < 18);
      cv.style.cursor = near ? 'ns-resize' : 'crosshair';
    });
    const end = () => { if (drag) { this.o.onDragEnd && this.o.onDragEnd(drag); drag = null; this.el.style.touchAction = ''; } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => { this.cross = null; this.hideTip(); this.draw(); });
    const fmt = v => v == null ? '–' : (+v).toLocaleString('en-IN', {maximumFractionDigits: dp(v)});
  }
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// ---------------------------------------------------------------- area / line
/** opts: {values, base (dashed line), color ('em'|'rd'|'cy'), labels: [first,last], fmt} */
export class Area extends Base {
  constructor(el, opts) { super(el); this.o = opts; this.bindTip(); this.animateIn(1000); }
  set(o) { this.o = {...this.o, ...o}; this.draw(); }
  draw() {
    const {values: a = [], base, color = 'cy', labels, fmt = v => v.toLocaleString('en-IN', {maximumFractionDigits: dp(v)})} = this.o; if (!this.w || a.length < 2) return;
    const g = this.g, C = colors(), col = C[color] || color;
    let lo = Math.min(...a, base ?? Infinity), hi = Math.max(...a, base ?? -Infinity); const pad = (hi - lo) * .12 || 1; lo -= pad; hi += pad;
    const padR = this.o.padR ?? 64, X = i => i / (a.length - 1) * (this.w - padR), Y = v => 8 + (hi - v) / (hi - lo) * (this.h - 30);
    this.s = {X, Y, padR};
    g.clearRect(0, 0, this.w, this.h);
    const n = Math.max(2, Math.ceil(a.length * this.k));
    const grad = g.createLinearGradient(0, 0, 0, this.h); grad.addColorStop(0, alpha(col, .28)); grad.addColorStop(1, alpha(col, 0));
    g.beginPath(); for (let i = 0; i < n; i++) g[i ? 'lineTo' : 'moveTo'](X(i), Y(a[i])); g.lineTo(X(n - 1), this.h); g.lineTo(0, this.h); g.fillStyle = grad; g.fill();
    g.beginPath(); for (let i = 0; i < n; i++) g[i ? 'lineTo' : 'moveTo'](X(i), Y(a[i])); g.strokeStyle = col; g.lineWidth = 2.2; g.lineJoin = 'round'; g.stroke();
    if (base != null) { g.setLineDash([4, 4]); g.strokeStyle = C.text3; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(base)); g.lineTo(this.w - padR, Y(base)); g.stroke(); g.setLineDash([]); }
    const last = a[n - 1]; g.fillStyle = col; g.beginPath(); g.arc(X(n - 1), Y(last), 4, 0, 7); g.fill();
    if (this.k === 1 && !reduced()) { g.strokeStyle = alpha(col, .35); g.lineWidth = 6; g.beginPath(); g.arc(X(n - 1), Y(last), 7, 0, 7); g.stroke(); }
    g.font = FONT; g.fillStyle = C.text3;
    g.fillText(fmt(Math.max(...a)), this.w - padR + 6, Y(Math.max(...a)) + 4); g.fillText(fmt(Math.min(...a)), this.w - padR + 6, Y(Math.min(...a)) + 4);
    if (labels) { g.fillText(labels[0], 2, this.h - 6); g.textAlign = 'right'; g.fillText(labels[1], this.w - padR, this.h - 6); g.textAlign = 'left'; }
    if (this.hover != null) { const i = this.hover; g.strokeStyle = C.line2; g.beginPath(); g.moveTo(X(i), 0); g.lineTo(X(i), this.h - 20); g.stroke(); g.fillStyle = C.text; g.beginPath(); g.arc(X(i), Y(a[i]), 4, 0, 7); g.fill(); }
  }
  bindTip() {
    this.cv.addEventListener('pointermove', e => {
      const a = this.o.values || [], r = this.cv.getBoundingClientRect(), x = e.clientX - r.left; if (!this.s || a.length < 2) return;
      const i = Math.max(0, Math.min(a.length - 1, Math.round(x / (this.w - this.s.padR) * (a.length - 1)))); this.hover = i; this.draw();
      const lab = this.o.tipLabel ? this.o.tipLabel(i) : ''; const f = this.o.fmt || (v => v.toLocaleString('en-IN', {maximumFractionDigits: dp(v)}));
      this.showTip(`${lab ? esc(lab) + '<br>' : ''}<b>${f(a[i])}</b>`, x, e.clientY - r.top);
    });
    this.cv.addEventListener('pointerleave', () => { this.hover = null; this.hideTip(); this.draw(); });
  }
}

// ---------------------------------------------------------------- Time Machine fan
/** opts: {minutes, p5,p25,p50,p75,p95, paths:[[...]], entry, stop, target, cur, tz} */
export class Fan extends Base {
  constructor(el, opts) { super(el); this.o = opts; this.animateIn(reduced() ? 0 : 2200); }
  set(o) { this.o = {...this.o, ...o}; this.animateIn(1400); }
  draw() {
    const o = this.o; if (!this.w || !o?.p50?.length) return;
    const g = this.g, C = colors(), n = o.p50.length, risk = o.entry - o.stop, padR = 92;
    const lo = Math.min(o.stop - risk * 1.1, ...o.p5), hi = Math.max(o.target + risk * .6, ...o.p95);
    const X = i => 6 + i / (n - 1) * (this.w - padR - 6), Y = v => 12 + (hi - v) / (hi - lo || 1) * (this.h - 34);
    g.clearRect(0, 0, this.w, this.h);
    const band = (a, b, al) => { g.beginPath(); a.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](X(i), Y(v))); for (let i = n - 1; i >= 0; i--) g.lineTo(X(i), Y(b[i])); g.closePath(); g.fillStyle = alpha(C.cy, al); g.fill(); };
    band(o.p95, o.p5, .07); band(o.p75, o.p25, .12);
    const line = (v, c, l) => { g.strokeStyle = c; g.setLineDash([5, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(this.w - padR, Y(v)); g.stroke(); g.setLineDash([]); g.fillStyle = c; g.font = '600 11.5px Inter, system-ui'; g.fillText(l, this.w - padR + 6, Y(v) - 2); g.font = FONT; g.fillText(v.toLocaleString('en-IN', {maximumFractionDigits: dp(v)}), this.w - padR + 6, Y(v) + 11); };
    line(o.target, C.em, o.labels?.target || 'Target'); line(o.entry, C.text2, o.labels?.entry || 'Entry'); line(o.stop, C.rd, o.labels?.stop || 'Stop');
    const k = Math.max(1, Math.ceil(n * this.k));
    g.save(); g.beginPath(); g.rect(0, 0, this.w - padR, this.h); g.clip();
    for (const p of o.paths || []) {
      let i = 0, hit = 0; g.beginPath(); g.moveTo(X(0), Y(o.entry));
      for (; i < Math.min(k, p.length); i++) { const v = Math.min(Math.max(p[i], o.stop), o.target); g.lineTo(X(i), Y(v)); if (p[i] <= o.stop) { hit = -1; break; } if (p[i] >= o.target) { hit = 1; break; } }
      g.strokeStyle = hit > 0 ? alpha(C.em, .55) : hit < 0 ? alpha(C.rd, .5) : alpha(C.text2, .22); g.lineWidth = 1; g.stroke();
      if (hit) { g.fillStyle = hit > 0 ? C.em : C.rd; g.beginPath(); g.arc(X(i), Y(hit > 0 ? o.target : o.stop), 2.6, 0, 7); g.fill(); }
    }
    g.restore();
    g.strokeStyle = C.cy; g.lineWidth = 2.4; g.beginPath(); for (let i = 0; i < k; i++) g[i ? 'lineTo' : 'moveTo'](X(i), Y(o.p50[i])); g.stroke();
    g.fillStyle = C.text3; g.font = FONT;
    if (o.minutes?.length) { g.fillText(hm(o.minutes[0]) + (o.tz ? ' ' + o.tz : ''), 4, this.h - 6); g.textAlign = 'right'; g.fillText(hm(o.minutes[n - 1]), this.w - padR, this.h - 6); g.textAlign = 'left'; }
  }
}

// ---------------------------------------------------------------- histogram
export class Histo extends Base {
  constructor(el, opts) { super(el); this.o = opts; this.bindTip(); this.animateIn(900); }
  set(o) { this.o = {...this.o, ...o}; this.animateIn(700); }
  draw() {
    const {counts = [], edges = []} = this.o; if (!this.w || !counts.length) return;
    const g = this.g, C = colors(), mx = Math.max(...counts) || 1, n = counts.length, bw = this.w / n, base = this.h - 18;
    g.clearRect(0, 0, this.w, this.h);
    counts.forEach((c, i) => { const mid = (edges[i] + edges[i + 1]) / 2, h = c / mx * (base - 6) * this.k; g.fillStyle = mid < 0 ? alpha(C.rd, this.hover === i ? 1 : .8) : alpha(C.em, this.hover === i ? 1 : .8); g.fillRect(i * bw + 1, base - h, bw - 2, h); });
    const zx = (0 - edges[0]) / (edges[n] - edges[0]) * this.w; if (zx > 0 && zx < this.w) { g.strokeStyle = C.text2; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(zx, 0); g.lineTo(zx, base); g.stroke(); g.setLineDash([]); }
    g.fillStyle = C.text3; g.font = FONT; g.fillText(edges[0].toFixed(1) + 'R', 2, this.h - 4); g.textAlign = 'right'; g.fillText('+' + edges[n].toFixed(1) + 'R', this.w - 2, this.h - 4); g.textAlign = 'center'; if (zx > 20 && zx < this.w - 20) g.fillText('0', zx, this.h - 4); g.textAlign = 'left';
  }
  bindTip() {
    this.cv.addEventListener('pointermove', e => { const {counts = [], edges = [], total} = this.o, r = this.cv.getBoundingClientRect(), x = e.clientX - r.left, i = Math.floor(x / (this.w / counts.length)); if (i < 0 || i >= counts.length) return; this.hover = i; this.draw(); this.showTip(`${edges[i].toFixed(2)}R to ${edges[i + 1].toFixed(2)}R<br><b>${counts[i].toLocaleString('en-IN')}</b>${total ? ' (' + (counts[i] / total * 100).toFixed(1) + '%)' : ''}`, x, e.clientY - r.top); });
    this.cv.addEventListener('pointerleave', () => { this.hover = null; this.hideTip(); this.draw(); });
  }
}

// ---------------------------------------------------------------- tiny SVGs for lists
export function sparkSVG(a, up, w = 96, h = 34) {
  if (!a || a.length < 2) return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"></svg>`;
  const mn = Math.min(...a), mx = Math.max(...a), r = mx - mn || 1;
  const pts = a.map((v, i) => (i / (a.length - 1) * w).toFixed(1) + ',' + (h - 3 - (v - mn) / r * (h - 6)).toFixed(1)).join(' ');
  const col = up ? 'var(--em)' : 'var(--rd)';
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.7" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}
export function ringSVG(frac, size = 64, color = 'var(--cy)', label = '') {
  const r = size / 2 - 6, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(1, frac)));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}"><g class="ring" style="transform-origin:center"><circle class="bg" cx="${size / 2}" cy="${size / 2}" r="${r}"/><circle class="fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${off}"/></g><text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" fill="var(--text)" font-family="Bricolage Grotesque,system-ui" font-weight="700" font-size="${size * .26}">${esc(label)}</text></svg>`;
}
export function fillRings(root) { requestAnimationFrame(() => requestAnimationFrame(() => { for (const c of root.querySelectorAll('.ring .fg[data-off]')) c.style.strokeDashoffset = c.dataset.off; })); }
export function gaugeSVG(frac, size = 150) {  // half-circle market-mood gauge, 0 = all down, 1 = all up
  const r = size / 2 - 12, cx = size / 2, cy = size / 2, a = Math.PI * (1 - frac), x = cx + r * Math.cos(a), y = cy - r * Math.sin(a), len = Math.PI * r;
  return `<svg width="${size}" height="${size / 2 + 14}" viewBox="0 0 ${size} ${size / 2 + 14}" aria-hidden="true"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="var(--rd)"/><stop offset=".5" stop-color="var(--am)"/><stop offset="1" stop-color="var(--em)"/></linearGradient></defs>
  <path d="M12 ${cy} A ${r} ${r} 0 0 1 ${size - 12} ${cy}" fill="none" stroke="var(--surface3)" stroke-width="10" stroke-linecap="round"/>
  <path d="M12 ${cy} A ${r} ${r} 0 0 1 ${size - 12} ${cy}" fill="none" stroke="url(#gg)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${len * (1 - frac)}" style="transition:stroke-dashoffset 1.2s"/>
  <circle cx="${x}" cy="${y}" r="7" fill="var(--text)" stroke="var(--surface)" stroke-width="3"/></svg>`;
}
