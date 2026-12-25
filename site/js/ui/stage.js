// The living stage: the same tiles move from a sector map, to a ranking, to the five the bot ranks highest.
// Every tile is a real symbol with its real, dated figure. It plays by itself, can be paused, and stands
// still (on the map) when motion is reduced.
import {t, add} from '../core/i18n.js';
import {esc, pct} from '../core/util.js';
import {icon} from './icons.js';
import {reduced} from './dom.js';
import {treemap, weight, heat} from '../core/five.js';

add({
  'sg.map': ['{n} shares, one map', '{n} शेयर, एक मैप', '{n} shares, ek map'],
  'sg.map.s': ['Bigger tile = more money traded. Green rose, red fell, over {p}.', 'बड़ी टाइल = ज़्यादा कारोबार। {p} में हरा चढ़ा, लाल गिरा।', 'Badi tile = zyada paisa trade hua. {p} mein green chadha, red gira.'],
  'sg.rank': ['The bot lines them all up', 'बॉट सबको कतार में लगाता है', 'Bot sabko line mein lagata hai'],
  'sg.rank.s': ['Taller = stronger over the past 6 and 12 months. A ranking, not a forecast.', 'ऊँचा = पिछले 6 और 12 महीनों में मज़बूत। रैंकिंग है, भविष्यवाणी नहीं।', 'Ooncha = pichhle 6 aur 12 mahine mein strong. Ranking hai, forecast nahi.'],
  'sg.five': ['Five come out on top', 'पाँच सबसे ऊपर आते हैं', 'Paanch top pe aate hain'],
  'sg.five.s': ['As they stood on {d}. For learning, not a buy list.', '{d} की स्थिति। सीखने के लिए, ख़रीदने की सूची नहीं।', '{d} ki position. Seekhne ke liye, kharidne ki list nahi.'],
  'sg.pause': ['Pause the animation', 'एनिमेशन रोकें', 'Animation roko'], 'sg.play': ['Play the animation', 'एनिमेशन चलाएँ', 'Animation chalao'],
  'per.r1': ['1 month', '1 महीना', '1 mahina'], 'per.r6': ['6 months', '6 महीने', '6 mahine'], 'per.r12': ['12 months', '12 महीने', '12 mahine']
});
const SCENES = ['map', 'rank', 'five'], DUR = 5200;
export const dmy = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});

/** m: one market of five.json. opts: {auto, tall, period, onPick(row)}. Returns {show, period, stop}. */
export function mountStage(el, m, {auto = true, tall = false, period = 'r12', onPick} = {}) {
  const rows = m.map, five = m.five.map(f => f.sym);
  let scene = 'map', key = period, timer = null, playing = auto && !reduced();
  el.innerHTML = `<div class="stagebox"><div class="stagehead"><div class="cap" ${auto ? '' : 'aria-live="polite"'}></div>${auto ? `<button type="button" class="iconbtn" data-pp></button>` : ''}</div>
    <div class="stage ${tall ? 'tall' : ''}">${rows.map((r, i) => `<button type="button" class="tl" data-i="${i}" ${auto ? 'tabindex="-1"' : ''}></button>`).join('')}</div>${auto ? `<div class="stagebar" aria-hidden="true">${SCENES.map(() => '<i></i>').join('')}</div>` : ''}</div>`;
  const st = el.querySelector('.stage'), tiles = [...st.querySelectorAll('.tl')], cap = el.querySelector('.cap'), pp = el.querySelector('[data-pp]');

  function layout(W, H) {
    if (scene === 'map') {
      const secs = [...new Set(rows.map(r => r.sector))].map(s => ({s, ix: rows.map((r, i) => i).filter(i => rows[i].sector === s)}));
      for (const s of secs) s.v = s.ix.reduce((a, i) => a + weight(rows[i]), 0);
      const R = [], labels = [], boxes = treemap(secs, 0, 0, W, H);
      secs.forEach((s, k) => {
        const b = boxes[k], head = secs.length > 1 && b.h > 46 && b.w > 44 ? 16 : 0;
        if (head) labels.push({x: b.x + 4, y: b.y + 1, w: b.w - 8, s: s.s});
        const inner = treemap(s.ix.map(i => ({v: weight(rows[i])})), b.x + 1, b.y + head, Math.max(0, b.w - 2), Math.max(0, b.h - head - 2));
        s.ix.forEach((i, j) => { R[i] = inner[j]; });
      });
      return {R, labels};
    }
    if (scene === 'rank' || !five.length) {
      const bw = W / rows.length;
      return {R: rows.map((r, i) => { const h = Math.max(6, (r.score ?? 0) * (H - 34)); return {x: i * bw, y: H - h, w: bw, h}; }), labels: []};
    }
    const rest = rows.filter(r => !five.includes(r.sym)).length, bw = W / rest, foot = 22, narrow = W < 560;
    let k = 0;
    return {R: rows.map(r => {
      const j = five.indexOf(r.sym);
      if (j < 0) return {x: k++ * bw, y: H - foot + 4, w: bw, h: foot - 4};
      if (narrow) { const h = (H - foot) / five.length; return {x: 0, y: j * h, w: W, h: h - 4, big: 1}; }
      const w = W / five.length, h = (H - foot) * (1 - j * .09);
      return {x: j * w, y: H - foot - h, w: w - 4, h: h - 6, big: 1};
    }), labels: []};
  }
  function paint(animate) {
    const W = st.clientWidth, H = st.clientHeight; if (!W) return;
    const {R, labels} = layout(W, H);
    for (const x of st.querySelectorAll('.sec')) x.remove();
    tiles.forEach((b, i) => {
      const r = rows[i], q = R[i], w = Math.max(1, q.w - 2), h = Math.max(1, q.h - (q.big ? 0 : 2)), v = r[key], ht = heat(v, key), rank = five.indexOf(r.sym);
      const old = b._r;
      b._r = {x: q.x, y: q.y, w, h};
      b.style.width = w + 'px'; b.style.height = h + 'px'; b.style.transform = `translate(${q.x}px,${q.y}px)`;
      const share = q.big ? 0 : Math.round(12 + Math.abs(ht) * 38);
      b.style.background = q.big ? 'var(--surface)' : v == null ? 'var(--surface3)' : `color-mix(in srgb, var(${ht >= 0 ? '--em' : '--rd-strong'}) ${share}%, var(--surface2))`;
      if (scene === 'rank' && rank >= 0) b.style.background = 'var(--sun)';
      b.className = 'tl' + (q.big ? ' big' : '') + (!q.big && (w < 34 || h < 18 || scene !== 'map') ? ' mute' : '');
      const move = v == null ? '–' : pct(v * 100, 0);
      b.innerHTML = q.big ? `<em>${rank + 1}</em><b>${esc(r.name)}</b><i>${esc(r.sector)}</i>` : `<b>${esc(r.sym)}</b>${h > 34 && w > 38 ? `<i>${move}</i>` : ''}`;
      const label = `${r.name}, ${r.sector}, ${t('per.' + key)}: ${v == null ? '–' : pct(v * 100, 1)}`;
      b.setAttribute('aria-label', label); b.title = label;
      if (animate && old && !reduced() && !document.hidden) {
        const delay = Math.min(420, i * 6);
        for (const c of b.children) c.animate([{opacity: 0}, {opacity: 0, offset: .7}, {opacity: 1}], {duration: 1300, delay, fill: 'backwards'});   // labels wait, so they never look stretched
        b.animate([
        {transform: `translate(${old.x}px,${old.y}px) scale(${old.w / w},${old.h / h})`}, {transform: `translate(${q.x}px,${q.y}px) scale(1,1)`}],
        {duration: 950, delay, easing: 'cubic-bezier(.6,0,.15,1)', fill: 'backwards'});
      } else if (animate && !reduced()) b.animate([{opacity: 0, transform: `translate(${q.x}px,${q.y + 14}px) scale(.8)`}, {opacity: 1, transform: `translate(${q.x}px,${q.y}px)`}], {duration: 500, delay: i * 9, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards'});
    });
    for (const l of labels) { const s = document.createElement('div'); s.className = 'sec'; s.textContent = l.s; Object.assign(s.style, {left: l.x + 'px', top: l.y + 'px', width: l.w + 'px'}); st.append(s); }
    cap.innerHTML = `<b>${esc(t('sg.' + scene, {n: rows.length}))}</b><span>${esc(t('sg.' + scene + '.s', {p: t('per.' + key), d: dmy(m.asof)}))}</span>`;
    bar();
  }
  function bar() {
    const k = SCENES.indexOf(scene);
    el.querySelectorAll('.stagebar i').forEach((x, i) => { x.className = i < k ? 'on' : i === k ? (playing ? 'on run' : 'on') : ''; x.style.setProperty('--dur', DUR + 'ms'); });
    if (pp) { pp.innerHTML = icon(playing ? 'pause' : 'play'); pp.setAttribute('aria-label', t(playing ? 'sg.pause' : 'sg.play')); }
  }
  function show(s, animate = true) { scene = s === 'five' && !five.length ? 'rank' : s; paint(animate); }
  function next() {
    clearTimeout(timer);
    if (!playing) return;
    timer = setTimeout(() => {
      if (!el.isConnected) return;
      if (!document.hidden) { const list = five.length ? SCENES : SCENES.slice(0, 2); show(list[(list.indexOf(scene) + 1) % list.length]); }
      next();
    }, DUR);
  }
  st.addEventListener('click', e => { const b = e.target.closest('.tl'); if (b && onPick) onPick(rows[+b.dataset.i]); });
  pp?.addEventListener('click', () => { playing = !playing; if (playing) show(SCENES[(SCENES.indexOf(scene) + 1) % 3]); else bar(); next(); });
  let lastW = 0;
  const ro = new ResizeObserver(() => { const w = st.clientWidth; if (w && w !== lastW) { const first = !lastW; lastW = w; paint(first); } });
  ro.observe(st); next();
  return {show, period: k => { key = k; paint(true); }, stop: () => { clearTimeout(timer); ro.disconnect(); }};
}
