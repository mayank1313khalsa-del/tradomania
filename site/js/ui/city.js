// The market as a city you can fly around and rewind (WebGL2, no library).
// One tower is one real share. Its base is the money traded in it, its height is how far ₹1 put in at the
// start (or at its listing) had grown on the date shown, and its colour is the change over the 12 months
// before that date. Marigold towers are the names the bot held most of. Every number comes from
// data/history-<market>.json; nothing here is invented or smoothed beyond sliding between two month-ends.
import {t, add, tri} from '../core/i18n.js';
import {esc, pct} from '../core/util.js';
import {icon} from './icons.js';
import {reduced} from './dom.js';
import {treemap, weight} from '../core/treemap.js';

add({
  'ct.play': ['Play the years', 'साल चलाएँ', 'Saal chalao'], 'ct.pause': ['Pause', 'रोकें', 'Roko'],
  'ct.left': ['Turn left', 'बाएँ घुमाएँ', 'Left ghumao'], 'ct.right': ['Turn right', 'दाएँ घुमाएँ', 'Right ghumao'], 'ct.in': ['Move closer', 'पास जाएँ', 'Paas jao'], 'ct.out': ['Move away', 'दूर जाएँ', 'Door jao'],
  'ct.date': ['Month', 'महीना', 'Mahina'],
  'ct.aria': ['A 3D city in which each tower is a share. Taller means it grew more by the date shown. The same figures are in the table below.', 'एक 3D शहर, जिसमें हर टावर एक शेयर है। ऊँचा मतलब दिखाई तारीख़ तक ज़्यादा बढ़ा। यही आँकड़े नीचे तालिका में हैं।', 'Ek 3D city jisme har tower ek share hai. Ooncha matlab dikhayi date tak zyada badha. Yahi numbers neeche table mein hain.'],
  'ct.key': ['Taller: grew more since {y}. Wider: more money traded. Green: up over 12 months, red: down.', 'ऊँचा: {y} से ज़्यादा बढ़ा। चौड़ा: ज़्यादा कारोबार। हरा: 12 महीनों में चढ़ा, लाल: गिरा।', 'Ooncha: {y} se zyada badha. Chauda: zyada paisa trade hua. Green: 12 mahine mein upar, red: neeche.'],
  'ct.bot': ['Held most by the bot', 'बॉट के पास सबसे ज़्यादा', 'Bot ke paas sabse zyada'],
  'ct.idx': ['{a} in the Nifty 50, {y}', '{y} में Nifty 50 में {a}', '{y} mein Nifty 50 mein {a}'], 'ct.idxc': ['{a} in Bitcoin, {y}', '{y} में Bitcoin में {a}', '{y} mein Bitcoin mein {a}'],
  'ct.since': ['since {d}', '{d} से', '{d} se'], 'ct.year': ['past 12 months', 'पिछले 12 महीने', 'pichhle 12 mahine']
});
const EVENTS = {india: [['2016-11', ['Demonetisation', 'नोटबंदी', 'Notebandi']], ['2020-03', ['Covid crash', 'कोविड गिरावट', 'Covid crash']]], crypto: [['2020-03', ['Covid crash', 'कोविड गिरावट', 'Covid crash']]]};
export const monthName = (d, long) => new Date(d.slice(0, 7) + '-15T12:00:00Z').toLocaleDateString('en-IN', {month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC'});

// One set of boxes, drawn in passes: 0 solid, 1 shadow, 2 mirrored in the wet street, 3 the light over a bot name.
const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec4 base; layout(location=3) in vec4 ext; layout(location=4) in vec3 col;
uniform mat4 vp; uniform int pass; uniform vec2 shift; uniform vec3 sun;
out vec3 N; out vec3 C; out vec3 W; out vec3 L; out vec4 X;
void main(){
  vec3 w = vec3(base.x + p.x*base.z, ext.y + p.y*ext.x, base.y + p.z*base.w);
  N = n;
  if (pass == 1) { float k = max(0., w.y - .62); w = vec3(w.x - sun.x/sun.y*k, .62, w.z - sun.z/sun.y*k); }
  if (pass == 2) { w.y = 1.2 - w.y; }
  C = col; W = w; L = vec3((p.x+.5)*base.z, p.y*ext.x, (p.z+.5)*base.w); X = vec4(base.z, ext.x, base.w, ext.z);
  gl_Position = vp*vec4(w,1.); gl_Position.xy += shift*gl_Position.w;
}`;
const FS = `#version 300 es
precision highp float; precision highp int;
in vec3 N; in vec3 C; in vec3 W; in vec3 L; in vec4 X; out vec4 o;
uniform int pass; uniform float light, hot, clock, far; uniform vec3 sun, eye, bg, lamp;
float h(vec2 v){ return fract(sin(dot(v, vec2(12.9898,78.233)))*43758.5453); }
void main(){
  if (pass == 1) { o = vec4(0.,0.,0., light > .5 ? .12 : .34); return; }
  float away = distance(W, eye), fog = smoothstep(far*.8, far*1.9, away);
  if (pass == 3) { float up = L.y/X.y, a = pow(1. - up, 2.2)*(light > .5 ? .34 : .5); o = vec4(C*a, light > .5 ? a : a*.8); return; }
  if (X.w < -2.5) {   // the floor the city stands on: a fine grid that fades into the distance
    vec2 g = W.xz/9., f = abs(fract(g - .5) - .5)/fwidth(g); float l = 1. - min(min(f.x, f.y), 1.), r = length(W.xz*vec2(.8, 1.1));
    float a = l*(1. - smoothstep(60., 210., r))*(light > .5 ? .16 : .2); o = vec4(C*a, a); return;
  }
  float d = max(dot(N, sun), 0.); vec3 c = C;
  if (X.w < -.5) {
    c *= light > .5 ? .74 + d*.34 : .42 + d*.86;
    if (X.w < -1.5 && N.y > .5 && light < .5) {   // traffic: lamps running round each sector's block
      vec2 q = vec2(L.x, L.z), s = vec2(X.x, X.z); float a = q.y, b = s.x - q.x, e = s.y - q.y, g = q.x, m = min(min(a, b), min(e, g)), P = 2.*(s.x + s.y);
      float t = m == a ? q.x : m == b ? s.x + q.y : m == e ? s.x + s.y + (s.x - q.x) : 2.*s.x + s.y + (s.y - q.y);
      float n = max(1., floor(P/46.)), u = fract(t/P*n - clock*(.9 + h(s)*.5)*n/P*9.);
      c += lamp*(1. - smoothstep(.08, .34, m))*(.10 + pow(u, 16.)*1.5);
    }
  } else if (light > .5) {
    c *= .74 + d*.34; c *= mix(.84, 1., smoothstep(0., 5., L.y));
  } else {
    float up = L.y/max(X.y, .01);
    c = abs(N.y) > .5 ? C*(.5 + d*.42) : (C*(.13 + .24*up*up) + bg*.35)*(.55 + d*1.1);
  }
  if (X.w > -.5) {
    if (abs(N.y) < .5 && X.y > 1.2) {
      vec2 q = abs(N.x) > .5 ? vec2(L.z, L.y) : vec2(L.x, L.y), s = vec2(.62, .72), cell = floor(q/s), f = fract(q/s);
      vec2 a = fwidth(q/s); float w = smoothstep(.2-a.x, .2+a.x, f.x)*smoothstep(.8+a.x, .8-a.x, f.x)*smoothstep(.24-a.y, .24+a.y, f.y)*smoothstep(.76+a.y, .76-a.y, f.y);
      float near = clamp(1.4 - 2.2*max(a.x, a.y), 0., 1.), k = h(cell + X.w*7.31 + N.xz*3.), on = step(light > .5 ? .55 : .5, k);
      if (light > .5) c = mix(c, c*.82, w*near*.7);
      else { vec3 lit = mix(C*1.45 + .06, lamp*1.25, step(.86, k)*.85); c = mix(c, lit, w*near*on*(.35 + .65*fract(k*17.))); c += C*.10*(1. - near); }
    }
    vec2 e = abs(N.y) > .5 ? min(vec2(L.x, L.z), vec2(X.x, X.z) - vec2(L.x, L.z)) : vec2(X.y - L.y, min(abs(N.x) > .5 ? min(L.z, X.z - L.z) : min(L.x, X.x - L.x), 9.) + (light > .5 ? 9. : .05));
    float m = min(e.x, e.y), aa = fwidth(m); c = mix(c, light > .5 ? C*1.12 : C*1.55 + .08, (1. - smoothstep(.07, .07 + aa*1.4, m))*(N.y > .5 || e.x < e.y ? 1. : .45));
    if (hot > -.5 && abs(X.w - hot) < .25) c = mix(c, vec3(light > .5 ? 0. : 1.), light > .5 ? .16 : .26);
  }
  c = mix(c, bg, fog*.8);
  if (pass == 2) { float a = (light > .5 ? .10 : .34)*exp(-max(0., .6 - W.y)*(light > .5 ? .22 : .085))*(1. - fog); o = vec4(c*a, a); return; }
  o = vec4(c, 1.);
}`;
// The glow of a lit city at night: the picture's bright parts, blurred small and added back. Dark theme only.
const QV = `#version 300 es
precision highp float; layout(location=0) in vec2 p; out vec2 u; void main(){ u = p*.5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const QF = `#version 300 es
precision highp float; precision highp int; in vec2 u; out vec4 o; uniform sampler2D tex; uniform vec2 step_; uniform int mode;
void main(){
  if (mode == 0) { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += texture(tex, u + step_*vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.)).rgb*.25; float l = max(c.r, max(c.g, c.b)); o = vec4(c*smoothstep(.42, .95, l), 1.); return; }
  if (mode == 1) { vec3 c = texture(tex, u).rgb*.227; float w[4] = float[4](.194, .121, .054, .016); for (int i = 0; i < 4; i++) { vec2 d = step_*(float(i)*1.6 + 1.3); c += (texture(tex, u + d).rgb + texture(tex, u - d).rgb)*w[i]; } o = vec4(c, 1.); return; }
  vec3 g = texture(tex, u).rgb*step_.x; o = vec4(g, max(g.r, max(g.g, g.b)));
}`;
// ---------------------------------------------------------------- small maths
const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
const persp = (f, asp, n, r) => { const s = 1 / Math.tan(f / 2); return new Float32Array([s / asp, 0, 0, 0, 0, s, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); };
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function look(e, c) { const z = norm(e.map((v, i) => v - c[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return {m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]), x, y, z}; }
const CUBE = (() => {
  const F = [[[0, 1, 0], [-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5], [-.5, 1, -.5]], [[0, 0, 1], [-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5]], [[0, 0, -1], [.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5]],
    [[1, 0, 0], [.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5]], [[-1, 0, 0], [-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5]]];
  return new Float32Array(F.flatMap(([n, a, b, c, d]) => [a, b, c, a, c, d].flatMap(p => [...p, ...n])));
})();
const rgbOf = (() => { let cx; return css => { cx ||= Object.assign(document.createElement('canvas'), {width: 1, height: 1}).getContext('2d', {willReadFrequently: true}); cx.clearRect(0, 0, 1, 1); cx.fillStyle = css; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; }; })();
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** Tower height for ₹1 grown to g: each doubling adds the same height. */
export const tall = g => g == null ? 0 : Math.max(.7, Math.min(46, 3 + 4.6 * Math.log2(g)));

/** Mounts the city in `el`. opts: {hero, auto, bot, onPick(row, info), onTime(date, i)}. Returns null without WebGL2. */
export function mountCity(el, H, {hero = false, auto = true, bot = true, onPick, onTime, cover} = {}) {
  const calm = reduced();
  el.innerHTML = `<div class="city ${hero ? 'hero' : ''}"><canvas tabindex="0" role="img" aria-label="${esc(t('ct.aria'))}"></canvas><div class="citytags" aria-hidden="true"></div><div class="citytip" hidden></div>
    <div class="cityhud"><div class="cityread"><b data-date></b><span data-idx></span></div>
      <div class="cityline"><button type="button" class="iconbtn" data-c="play"></button><div class="track"><svg preserveAspectRatio="none" aria-hidden="true"></svg><div class="evs" aria-hidden="true"></div><input type="range" class="cityrange" min="0" max="${H.dates.length - 1}" step="1" aria-label="${esc(t('ct.date'))}"></div>
      <div class="citybtns">${[['left', 'left', 'ct.left'], ['right', 'right', 'ct.right'], ['in', 'plus', 'ct.in'], ['out', 'minus', 'ct.out']].map(([c, i, k]) => `<button type="button" class="iconbtn" data-c="${c}" aria-label="${esc(t(k))}">${i === 'minus' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" class="ic" aria-hidden="true"><path d="M5 12h14"/></svg>' : icon(i)}</button>`).join('')}</div></div></div></div>`;
  const root = el.firstElementChild, cv = root.querySelector('canvas'), tags = root.querySelector('.citytags'), tip = root.querySelector('.citytip'), range = root.querySelector('input'), rd = root.querySelector('[data-date]'), ri = root.querySelector('[data-idx]'), playB = root.querySelector('[data-c=play]');
  const gl = cv.getContext('webgl2', {antialias: true, alpha: true, stencil: true, powerPreference: 'low-power'});
  if (!gl) { el.innerHTML = ''; return null; }
  const last = H.dates.length - 1, N = H.syms.length;

  // ---- ground plan: sectors, then names inside them, sized by money traded
  const BW = 112, BD = 78, secs = [...new Set(H.syms.map(r => r.sector))].map(s => ({s, ix: H.syms.map((r, i) => i).filter(i => H.syms[i].sector === s)}));
  const w = H.syms.map(r => weight({tv: r.tv[last] || r.tv.findLast(Boolean)}));
  for (const s of secs) s.v = s.ix.reduce((a, i) => a + w[i], 0);
  const plots = new Array(N), plates = treemap(secs, -BW / 2, -BD / 2, BW, BD);
  secs.forEach((s, k) => { const b = plates[k], g = .55; treemap(s.ix.map(i => ({v: w[i]})), b.x + g, b.y + g, Math.max(.4, b.w - 2 * g), Math.max(.4, b.h - 2 * g)).forEach((r, j) => { plots[s.ix[j]] = r; }); });
  const start = H.syms.map(r => r.c.findIndex(Boolean));
  const growth = (i, m) => { const r = H.syms[i], a = start[i]; return a < 0 || m < a || !r.c[m] ? null : r.c[m] / r.c[a]; };
  const year = (i, m) => { const r = H.syms[i], a = Math.max(start[i], m - 12); return a < 0 || m <= a || !r.c[m] || !r.c[a] ? null : r.c[m] / r.c[a] - 1; };
  const topAt = m => bot && H.bot && m >= H.bot.start ? H.bot.top[Math.min(H.bot.top.length - 1, m - H.bot.start)] || [] : [];

  // ---- GL
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const program = (vs, fs, names) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return {p, u: Object.fromEntries(names.map(k => [k, gl.getUniformLocation(p, k)]))}; };
  const main = program(VS, FS, ['vp', 'pass', 'shift', 'sun', 'light', 'hot', 'eye', 'bg', 'far', 'clock', 'lamp']), U = main.u;
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, CUBE, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const BEAMS = 8, PL = secs.length + 1, STR = 11, buf = new Float32Array((1 + PL + N + BEAMS) * STR), ib = gl.createBuffer();   // floor, blocks, towers, lights
  gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW);
  [[2, 4, 0], [3, 4, 16], [4, 3, 32]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, STR * 4, off); gl.vertexAttribDivisor(loc, 1); });
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.bindVertexArray(null);
  const at = first => [[2, 4, 0], [3, 4, 16], [4, 3, 32]].forEach(([loc, n, off]) => gl.vertexAttribPointer(loc, n, gl.FLOAT, false, STR * 4, first * STR * 4 + off));
  const boxes = (first, n) => { at(first); gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, n); };
  const foot = v => Math.max(.4, v * .8 - .5);                 // the rest of the plot is street
  const SUN = norm([-.46, .78, .42]);
  let K = {}, light = 0;
  const colours = () => { const c = getComputedStyle(document.documentElement), v = k => rgbOf(c.getPropertyValue('--' + k)); light = document.documentElement.dataset.theme === 'light' ? 1 : 0; K = {bg: v('bg'), base: v('surface2'), plate: v('surface3'), up: v('em'), dn: v('rd-strong'), sun: v('sun'), flat: mix(v('surface3'), v('text3'), light ? .5 : .38), line: v('text3')}; };
  colours();

  // ---- camera and time
  let seeks = 0;
  const cam = {az: hero ? -.5 : -.62, el: hero ? .4 : .5, d: 1, x: 0, z: 0, sx: 0, sy: 0}, to = {...cam};
  let rise = calm ? 1 : 0, back = false, drift = hero && !calm, clock = 0, placed = false, beams = 0;
  if (!calm) { cam.el = .16; cam.d = hero ? .74 : .82; cam.az -= .55; }   // the first look sweeps up from street level
  let time = last, playing = auto && !calm, holdFor = hero ? 4.5 : 0, hot = -1, raf = 0, seen = true, prev = 0, dirty = true, W = 0, Ht = 0, view = null, drag = null, dead = false, shownM = -1, asked = -1, ht = new Float32Array(N), sharp = 2, slow = 0;
  const wake = () => { dirty = true; if (!raf && !dead && seen && !document.hidden) { prev = performance.now(); raf = requestAnimationFrame(frame); } };

  function fill() {
    const a = Math.floor(time), k = time - a, b = Math.min(last, a + 1), set = (n, v) => buf.set(v, n * STR);
    set(0, [0, 0, 520, 520, .01, -1.3, -3, 0, ...K.line]);
    set(1, [0, 0, BW + 3, BD + 3, 1.2, -1.2, -1, 0, ...K.base]);
    plates.forEach((p, i) => set(i + 2, [p.x + p.w / 2, p.y + p.h / 2, p.w - .5, p.h - .5, .6, 0, -2, 0, ...K.plate]));
    const top = topAt(k > .5 ? b : a); beams = 0;
    for (let i = 0; i < N; i++) {
      const p = plots[i], ga = growth(i, a), gb = growth(i, b), up = Math.max(0, Math.min(1, rise * 1.9 - Math.hypot(p.x + p.w / 2, p.y + p.h / 2) / 70 * .9)), h = (tall(ga) + (tall(gb) - tall(ga)) * k) * (1 - (1 - up) ** 3);
      const ya = year(i, a), yb = year(i, b), y = ya == null ? yb : yb == null ? ya : ya + (yb - ya) * k, s = Math.min(1, Math.abs(y || 0) / .55);
      const isTop = top.includes(i), col = isTop ? K.sun : mix(K.flat, y >= 0 ? K.up : K.dn, y == null ? 0 : .3 + .7 * s ** .6);
      ht[i] = h;
      set(1 + PL + i, [p.x + p.w / 2, p.y + p.h / 2, foot(p.w), foot(p.h), Math.max(.06, h), .6, i, 0, ...col]);
      if (isTop && h > .5 && beams < BEAMS) { const q = Math.min(foot(p.w), foot(p.h)) * .5; set(1 + PL + N + beams++, [p.x + p.w / 2, p.y + p.h / 2, q, q, 46 * up, .6 + h, i, 0, ...K.sun]); }
    }
  }
  function camera() {
    const asp = W / Ht, wide = hero && W >= 900;
    if (!placed) { placed = true; if (hero) { to.sx = wide ? .4 : 0; to.sy = wide ? -.02 : -.36; } else if (Ht > W * 1.2) to.sy = -.2; cam.sx = to.sx; cam.sy = to.sy; }
    const fit = Math.max(1, (wide ? 1.86 : hero ? 1.32 : Ht > W * 1.2 ? 1.18 : 1.5) / asp), dist = 172 * cam.d * fit, c = [cam.x, hero ? 4 : W < 640 ? -7 : -2, cam.z];
    const eye = [c[0] + dist * Math.cos(cam.el) * Math.sin(cam.az), c[1] + dist * Math.sin(cam.el), c[2] + dist * Math.cos(cam.el) * Math.cos(cam.az)], lk = look(eye, c), fov = .56;
    view = {eye, lk, fov, asp, dist, vp: mul(persp(fov, asp, Math.max(4, dist * .2), dist + 600), lk.m)};
  }
  const project = p => { const m = view.vp, q = [0, 1, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]); return [(q[0] / q[2] + cam.sx + 1) / 2 * W, (1 - q[1] / q[2] - cam.sy) / 2 * Ht]; };
  // ---- the glow
  let glow = null;
  function glowKit() {
    const q = program(QV, QF, ['tex', 'step_', 'mode']), va = gl.createVertexArray(); gl.bindVertexArray(va);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = (w, h) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
    const w = cv.width, h = cv.height, a = Math.max(2, w >> 2), b = Math.max(2, h >> 2), small = [0, 1].map(() => { const x = tex(a, b), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return {x, f}; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return {q, va, full: tex(w, h), small, w, h, a, b, free() { gl.deleteTexture(this.full); small.forEach(k => { gl.deleteTexture(k.x); gl.deleteFramebuffer(k.f); }); gl.deleteProgram(q.p); gl.deleteVertexArray(va); }};
  }
  function addGlow() {
    if (light || sharp < 1.2) return;
    if (glow && (glow.w !== cv.width || glow.h !== cv.height)) { glow.free(); glow = null; }
    glow ||= glowKit(); const {q, va, full, small, w, h, a, b} = glow;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(q.p); gl.bindVertexArray(va); gl.uniform1i(q.u.tex, 0); gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, full); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
    const quad = (f, vw, vh, mode, x, y) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, vw, vh); gl.uniform1i(q.u.mode, mode); gl.uniform2f(q.u.step_, x, y); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    quad(small[0].f, a, b, 0, 1 / w, 1 / h);
    for (const k of [1, 2.4]) { gl.bindTexture(gl.TEXTURE_2D, small[0].x); quad(small[1].f, a, b, 1, k / a, 0); gl.bindTexture(gl.TEXTURE_2D, small[1].x); quad(small[0].f, a, b, 1, 0, k / b); }
    gl.bindTexture(gl.TEXTURE_2D, small[0].x); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); quad(null, w, h, 2, .85, 0); gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.bindVertexArray(null);
  }
  function draw() {
    fill(); camera(); const pass = n => gl.uniform1i(U.pass, n), G = 1, T = 1 + PL;
    gl.useProgram(main.p); gl.bindVertexArray(vao); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf);
    gl.uniformMatrix4fv(U.vp, false, view.vp); gl.uniform2f(U.shift, cam.sx, cam.sy); gl.uniform3fv(U.sun, SUN); gl.uniform1f(U.light, light); gl.uniform1f(U.hot, hot); gl.uniform3fv(U.eye, view.eye); gl.uniform3fv(U.bg, K.bg); gl.uniform1f(U.far, view.dist); gl.uniform1f(U.clock, clock); gl.uniform3f(U.lamp, 1, .8, .5);
    // the floor, then the ground, which marks where a reflection may fall
    pass(0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); boxes(0, 1); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); boxes(G, PL);
    // the towers upside down in the street: depth first, so each pixel is blended once
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); pass(2); gl.cullFace(gl.FRONT);
    gl.colorMask(false, false, false, false); boxes(T, N); gl.colorMask(true, true, true, true); gl.depthFunc(gl.EQUAL); gl.enable(gl.BLEND); boxes(T, N); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.cullFace(gl.BACK);
    // the ground's own depth again, then the towers
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.disable(gl.STENCIL_TEST); pass(0); gl.colorMask(false, false, false, false); boxes(G, PL); gl.colorMask(true, true, true, true); boxes(T, N);
    // shadows on the ground: every tower flattened along the light, each pixel darkened once
    pass(1); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2);
    boxes(T, N); gl.disable(gl.STENCIL_TEST); gl.disable(gl.POLYGON_OFFSET_FILL);
    // a light over each name the bot holds most
    if (beams) { pass(3); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); boxes(1 + PL + N, beams); }
    gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.bindVertexArray(null);
    addGlow(); label();
  }
  // ---- words over the picture
  const tagEls = new Map();
  function label() {
    const m = Math.round(time), want = new Set([...topAt(m), ...(asked >= 0 ? [asked] : [])]), boxes = [], hid = cover ? cover() : 0;   // hid: words cover the picture down to here
    for (const [i, e] of tagEls) if (!want.has(i)) { e.remove(); tagEls.delete(i); }
    for (const i of want) if (!tagEls.has(i)) { const e = document.createElement('div'); e.className = 'ctag' + (i === asked ? ' asked' : ''); e.innerHTML = `<b>${esc(H.syms[i].sym)}</b><i></i>`; tags.append(e); tagEls.set(i, e); }
    const pts = [...want].map(i => { const p = plots[i]; return {i, q: project([p.x + p.w / 2, ht[i] + .6, p.y + p.h / 2])}; }).sort((a, b) => b.q[1] - a.q[1]);
    for (const {i, q} of pts) {
      let y = q[1] - 30; const wd = H.syms[i].sym.length * 7.6 + 18, x = Math.max(wd / 2 + 4, Math.min(W - wd / 2 - 4, q[0]));
      for (let k = 0; k < 8; k++) { const o = boxes.find(b => Math.abs(b.x - x) < (b.wd + wd) / 2 + 3 && Math.abs(b.y - y) < 23); if (!o) break; y = o.y - 24; }
      y = Math.max(15, y); boxes.push({x, y, wd});
      const e = tagEls.get(i); e.style.opacity = y - 13 < hid ? 0 : 1; e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; e.lastChild.style.height = Math.max(0, q[1] - y - 11) + 'px';
    }
    if (m === shownM) return;
    shownM = m; range.value = m; range.setAttribute('aria-valuetext', monthName(H.dates[m], true)); range.style.setProperty('--p', m / last * 100 + '%');
    rd.textContent = monthName(H.dates[m], true);
    const v = H.capital * H.index.c[m] / H.index.c[0], cur = H.market === 'india' ? x => '₹' + Math.round(x).toLocaleString('en-IN') : x => Math.round(x).toLocaleString('en-US') + ' USD';
    ri.innerHTML = `${esc(t(H.market === 'india' ? 'ct.idx' : 'ct.idxc', {a: cur(H.capital), y: H.dates[0].slice(0, 4)}))} <b class="num">${esc(cur(v))}</b>`;
    onTime?.(H.dates[m], m);
  }
  function button() { const on = playing || drift; playB.innerHTML = icon(on ? 'pause' : 'play'); playB.setAttribute('aria-label', t(on ? 'ct.pause' : 'ct.play')); }
  function frame(now) {
    raf = 0; if (dead) return;
    if (!root.isConnected) return stop();
    const dt = Math.min(.05, (now - prev) / 1000); prev = now;
    if (rise < 1) { rise = Math.min(1, rise + dt / 1.5); dirty = true; }
    if (playing) {
      if (back) { time = Math.max(0, time - dt * 120); if (time <= 0) back = false; }
      else if (time >= last) { holdFor += dt; if (hero && holdFor > 9) { back = true; holdFor = 0; } else if (!hero) { playing = false; button(); } }
      else { time = Math.min(last, time + dt * 7.5); holdFor = 0; }
    }
    if (playing || drift) { if (!drag) to.az += dt * .035; clock += dt; dirty = true; }
    for (const k in cam) { const d = to[k] - cam[k]; if (Math.abs(d) > 1e-4) { cam[k] += reduced() ? d : d * Math.min(1, dt * (hero || rise < 1 ? 2.6 : 6)); dirty = true; } }
    if (dirty) { dirty = false; draw(); }
    // a slow computer gets a lighter picture instead of a stuttering one
    if (dt > .03 && dt < .05) { if (++slow > 24 && sharp > 1) { sharp = sharp > 1.4 ? 1.25 : 1; slow = 0; size(); } } else if (slow) slow -= .5;
    if (playing || drift || rise < 1 || Object.keys(cam).some(k => Math.abs(to[k] - cam[k]) > 1e-4)) raf = seen && !document.hidden ? requestAnimationFrame(frame) : 0;
  }
  // ---- pointing: a ray against 74 boxes needs no second render
  function hit(x, y) {
    const nx = x / W * 2 - 1 - cam.sx, ny = 1 - y / Ht * 2 - cam.sy, f = Math.tan(view.fov / 2), {x: X, y: Y, z: Z} = view.lk, d = norm([0, 1, 2].map(k => X[k] * nx * f * view.asp + Y[k] * ny * f - Z[k])), e = view.eye;
    let best = -1, bt = 1e9;
    for (let i = 0; i < N; i++) {
      if (ht[i] < .01) continue;
      const p = plots[i], fx = foot(p.w) / 2, fz = foot(p.h) / 2, cx = p.x + p.w / 2, cz = p.y + p.h / 2, lo = [cx - fx, .6, cz - fz], hi = [cx + fx, .6 + ht[i], cz + fz]; let a = 0, b = 1e9;
      for (let k = 0; k < 3; k++) { let u = (lo[k] - e[k]) / d[k], v = (hi[k] - e[k]) / d[k]; if (u > v) [u, v] = [v, u]; a = Math.max(a, u); b = Math.min(b, v); }
      if (a <= b && a < bt) { bt = a; best = i; }
    }
    return best;
  }
  const infoOf = i => { const m = Math.round(time); return {i, m, date: H.dates[m], since: H.dates[Math.max(0, start[i])], growth: growth(i, m), year: year(i, m), top: topAt(m).includes(i)}; };
  function hover(i, x, y) {
    if (i !== hot) { hot = i; wake(); cv.style.cursor = i >= 0 ? 'pointer' : 'grab'; }
    if (i < 0) { tip.hidden = true; return; }
    const r = H.syms[i], f = infoOf(i);
    tip.hidden = false; tip.innerHTML = `<b>${esc(r.name)}</b><span>${esc(r.sector)}</span><div><b class="num">${f.growth == null ? '–' : f.growth.toFixed(f.growth < 10 ? 1 : 0) + '×'}</b> ${esc(t('ct.since', {d: monthName(f.since)}))}</div><div><b class="num">${f.year == null ? '–' : pct(f.year * 100, 0)}</b> ${esc(t('ct.year'))}</div>${f.top ? `<em>${esc(t('ct.bot'))}</em>` : ''}`;
    tip.style.transform = `translate(${Math.max(8, Math.min(W - tip.offsetWidth - 8, x + 16))}px,${Math.max(8, Math.min(Ht - tip.offsetHeight - 8, y - tip.offsetHeight - 12))}px)`;
  }
  cv.addEventListener('pointerdown', e => { drag = {x: e.clientX, y: e.clientY, az: to.az, el: to.el, far: 0}; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic pointer */ } });
  cv.addEventListener('pointermove', e => {
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far = Math.max(drag.far, Math.hypot(dx, dy)); if (drag.far > 5) { to.az = drag.az - dx * .006; if (e.pointerType !== 'touch') to.el = Math.max(.16, Math.min(1.35, drag.el + dy * .005)); tip.hidden = true; wake(); } return; }
    const r = cv.getBoundingClientRect(); hover(hit(e.clientX - r.left, e.clientY - r.top), e.clientX - r.left, e.clientY - r.top);
  });
  const up = e => { const d = drag; drag = null; if (!d || d.far > 5 || e.type === 'pointercancel') return; const r = cv.getBoundingClientRect(), i = hit(e.clientX - r.left, e.clientY - r.top); if (i >= 0) { hover(i, e.clientX - r.left, e.clientY - r.top); onPick?.(H.syms[i], infoOf(i)); } else hover(-1); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { if (!drag) hover(-1); });
  cv.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(e.deltaY > 0 ? 1.08 : .92); }, {passive: false});
  const zoom = k => { to.d = Math.max(.42, Math.min(1.5, to.d * k)); wake(); };
  const act = {play: () => { const on = !(playing || drift); playing = on; drift = on && hero; back = false; if (on && time >= last) time = 0; button(); wake(); }, left: () => { to.az -= .45; wake(); }, right: () => { to.az += .45; wake(); }, in: () => zoom(.8), out: () => zoom(1.25)};
  root.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) act[b.dataset.c](); });
  cv.addEventListener('keydown', e => { const k = {ArrowLeft: 'left', ArrowRight: 'right', '+': 'in', '=': 'in', '-': 'out', ' ': 'play'}[e.key]; if (k) { e.preventDefault(); act[k](); } });
  range.addEventListener('input', () => { playing = false; button(); time = +range.value; wake(); });

  // ---- the index as a line under the slider, and two dates people remember
  const ln = H.index.c.map(Math.log), lo = Math.min(...ln), hi = Math.max(...ln), svg = root.querySelector('.track svg');
  svg.setAttribute('viewBox', '0 0 1000 40'); const pts = ln.map((v, i) => `${(i / last * 1000).toFixed(1)} ${(37 - (v - lo) / (hi - lo) * 34).toFixed(1)}`);
  svg.innerHTML = `<path class="ar" d="M0 40L${pts.join('L')}L1000 40Z"/><path class="li" d="M${pts.join('L')}"/>`;
  root.querySelector('.evs').innerHTML = (EVENTS[H.market] || []).map(([d, l]) => { const i = H.dates.findIndex(x => x.startsWith(d)); return i > 0 ? `<span style="left:${i / last * 100}%">${esc(tri(l))}</span>` : ''; }).join('');

  const size = () => { const r = cv.getBoundingClientRect(), q = Math.min(sharp, devicePixelRatio || 1); if (!r.width) return; W = r.width; Ht = r.height; cv.width = Math.round(W * q); cv.height = Math.round(Ht * q); wake(); };
  const ro = new ResizeObserver(size); ro.observe(cv);
  const io = new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); }); io.observe(cv);
  const mo = new MutationObserver(() => { colours(); wake(); }); mo.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  const vis = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', vis);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); el.dispatchEvent(new CustomEvent('citylost')); });
  function stop() { if (dead) return; dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); document.removeEventListener('visibilitychange', vis); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  button(); size(); if (W) { draw(); wake(); }
  return {
    stop, get time() { return Math.round(time); }, pause() { playing = drift = false; button(); }, play() { if (!playing) act.play(); },
    /** Moves the camera and the date to one stop of a guided flight. Anything left out stays as it is. */
    cue({month, play = false, ...c}) { Object.assign(to, c); asked = -1; hot = -1; if (play) { playing = !calm; back = false; button(); wake(); } else if (month != null) this.seek(month, true); },
    seek(m, move) { playing = false; button(); const x = Math.max(0, Math.min(last, m)); if (!move || reduced()) { time = x; wake(); return; } const a = time, t0 = performance.now(), my = ++seeks, go = n => { if (dead || playing || my !== seeks) return; const k = Math.min(1, (n - t0) / 1400); time = a + (x - a) * (1 - (1 - k) ** 3); wake(); if (k < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); },
    focus(sym, el) { const i = H.syms.findIndex(r => r.sym === sym); if (i < 0) return; const p = plots[i], x = p.x + p.w / 2, z = p.y + p.h / 2;
      // stand on the tower's own side, and as far back as its size needs: Bitcoin's plot is a third of its market
      to.az = Math.atan2(x, z + 30); to.x = x * .6; to.z = z * .6; to.d = Math.max(.72, Math.min(1.35, (Math.max(p.w, p.h, tall(growth(i, last)) * 1.3) * 2.2 + Math.hypot(x, z) * .4 + Math.max(p.w, p.h) / 2) / 172)); hot = i; if (el) to.el = el; tagEls.get(i)?.remove(); tagEls.delete(i); asked = i; wake(); }
  };
}
