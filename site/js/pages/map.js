// The 3D market: fly around, rewind to any month since 2012, tap a tower for its story. The flat tile map and a
// plain table hold the same names, for anyone who prefers them or whose browser has no WebGL2.
import {t, add} from '../core/i18n.js';
import {esc, pct} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, sheet, sheetHead, empty} from '../ui/dom.js';
import {mountStage, dmy} from '../ui/stage.js';
import {mountCity, monthName} from '../ui/city.js';
import {openAsk} from '../ui/askbar.js';
import {loadFive, loadHistory} from '../core/five.js';

add({
  'mp.sub': ['Drag to look around, press play, or slide to any month. Tap a tower for its story.', 'घुमाने के लिए खींचें, चलाएँ, या किसी भी महीने पर जाएँ। कहानी के लिए टावर पर टैप करें।', 'Ghumane ke liye drag karo, play karo, ya kisi bhi mahine pe jao. Story ke liye tower pe tap karo.'],
  'mp.asof': ['Prices end on {d}. Indian share names are shown at least 30 days late, in line with SEBI\'s rule for educational sites.', 'भाव {d} तक के हैं। SEBI के शैक्षणिक नियम के अनुसार भारतीय शेयर कम से कम 30 दिन देरी से दिखते हैं।', 'Prices {d} tak ke hain. SEBI ke educational rule ke hisaab se Indian shares kam se kam 30 din late dikhte hain.'],
  'mp.asofC': ['Prices end on {d}, the last month-end.', 'भाव {d} तक के हैं, पिछला महीने का अंत।', 'Prices {d} tak ke hain, last month-end.'],
  'mp.today': ['These are today\'s large names. Companies that failed since 2012 are missing, so the past looks kinder than it was.', 'ये आज के बड़े नाम हैं। 2012 के बाद डूबी कंपनियाँ इसमें नहीं हैं, इसलिए अतीत असल से बेहतर दिखता है।', 'Ye aaj ke bade naam hain. 2012 ke baad doobi companies ismein nahi hain, isliye past asli se behtar dikhta hai.'],
  'mp.none': ['The map data has not been published yet. The engine writes it once a day.', 'मैप का डेटा अभी प्रकाशित नहीं हुआ। इंजन इसे दिन में एक बार लिखता है।', 'Map ka data abhi publish nahi hua. Engine ise din mein ek baar likhta hai.'],
  'mp.table': ['Show {d} as a table', '{d} तालिका में देखें', '{d} table mein dekho'], 'mp.name': ['Name', 'नाम', 'Naam'], 'mp.sector': ['Sector', 'सेक्टर', 'Sector'], 'mp.grew': ['Growth since {d}', '{d} से बढ़त', '{d} se growth'], 'mp.y': ['Past 12 months', 'पिछले 12 महीने', 'Pichhle 12 mahine'],
  'mp.toFive': ['See the five the bot holds most', 'बॉट के टॉप पाँच देखें', 'Bot ke top paanch dekho'], 'mp.3d': ['3D', '3D', '3D'], 'mp.flat': ['Flat', 'सपाट', 'Flat'], 'mp.jump': ['Jump to', 'सीधे जाएँ', 'Seedha jao'],
  'mp.at': ['By {d}, ₹1 or $1 put in at {s} had become {g}, before costs. Over the 12 months before, it moved {y}.', '{d} तक, {s} में लगाया ₹1 या $1 लागत से पहले {g} हुआ। उससे पहले के 12 महीनों में यह {y} चला।', '{d} tak, {s} mein lagaya ₹1 ya $1 costs se pehle {g} hua. Usse pehle ke 12 mahino mein ye {y} chala.'], 'mp.nolist': ['It was not listed yet on this date.', 'इस तारीख़ तक यह सूचीबद्ध नहीं था।', 'Is date tak ye listed nahi tha.'], 'mp.more': ['Its whole story', 'पूरी कहानी', 'Poori story'], 'mp.crash': ['Its worst fall', 'सबसे बड़ी गिरावट', 'Sabse badi giravat']
});
const JUMP = {india: [['2016-11', ['Demonetisation', 'नोटबंदी', 'Notebandi']], ['2020-03', ['Covid crash', 'कोविड गिरावट', 'Covid crash']], ['2021-10', ['2021 high', '2021 का शिखर', '2021 high']]], crypto: [['2017-12', ['2017 high', '2017 का शिखर', '2017 high']], ['2020-03', ['Covid crash', 'कोविड गिरावट', 'Covid crash']], ['2022-12', ['2022 low', '2022 का तल', '2022 low']]]};
for (const m in JUMP) for (const [d, l] of JUMP[m]) add({['mp.j.' + m + d]: l});

export function render(v, [arg]) {
  const month = /^20\d\d-\d\d$/.test(arg || '') ? arg : null, sym = arg && !month ? decodeURIComponent(arg).toUpperCase() : null, COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'ADA', 'DOGE', 'DOT', 'LINK', 'LTC', 'AVAX', 'SHIB', 'TRX'];
  let market = COINS.includes(sym) ? 'crypto' : 'india', mode = '3d', stage = null, dead = false, H = null, tick = 0;
  v.innerHTML = `<section class="mapstage bleed"><div class="maphead"><h1>${esc(t('nav.map'))}</h1><p>${esc(t('mp.sub'))}</p>
    <div class="row">${seg('mk', [['india', esc(t('market.india'))], ['crypto', esc(t('market.crypto'))]], market)}${seg('md', [['3d', esc(t('mp.3d'))], ['flat', esc(t('mp.flat'))]], mode)}</div><div class="tries" id="jump"></div></div>
    <div id="mapbox"></div></section>
    <div class="mapfoot"><div><p class="muted" id="mapkey"></p><p class="small faint" id="asof"></p></div><a class="btn sun" href="#/five">${esc(t('mp.toFive'))}${icon('right')}</a></div>
    <details class="more" style="margin-top:18px"><summary id="tblh"></summary><div class="scrollx" id="maptbl"></div></details><p class="footnote">${esc(t('c.notAdvice'))}</p>`;
  const $ = s => v.querySelector(s), x1 = g => g == null ? '–' : g.toFixed(g < 10 ? 1 : 0) + '×';
  const pick = (r, f) => {
    const who = {sym: r.sym, market, name: r.name}, s = sheet(sheetHead(r.name, esc(r.sym + ' · ' + r.sector)) + `<p style="line-height:1.6">${esc(f.growth == null ? t('mp.nolist') : t('mp.at', {d: monthName(f.date, true), s: monthName(f.since), g: x1(f.growth), y: f.year == null ? '–' : pct(f.year * 100, 0)}))}</p><div class="row" style="flex-wrap:wrap;margin-top:14px"><button type="button" class="btn primary" data-go="about">${esc(t('mp.more'))}</button><button type="button" class="btn" data-go="crash">${esc(t('mp.crash'))}</button></div>`);
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { s.close(); openAsk({label: r.name, do: {kind: b.dataset.go, who}}); } });
  };
  function table(m) {
    $('#tblh').textContent = t('mp.table', {d: monthName(H.dates[m], true)}); if (!$('details.more').open) return;
    const rows = H.syms.map(r => { const a = r.c.findIndex(Boolean), k = Math.max(a, m - 12); return {r, g: m >= a && r.c[m] ? r.c[m] / r.c[a] : null, s: H.dates[a], y: m > a && r.c[m] && r.c[k] ? r.c[m] / r.c[k] - 1 : null}; }).filter(x => x.g != null).sort((p, q) => q.g - p.g);
    $('#maptbl').innerHTML = `<table class="tbl4"><thead><tr><th>${esc(t('mp.name'))}</th><th>${esc(t('mp.sector'))}</th><th>${esc(t('mp.grew', {d: H.dates[0].slice(0, 4)}))}</th><th>${esc(t('mp.y'))}</th></tr></thead><tbody>${rows.map(({r, g, s, y}) => `<tr><td>${esc(r.name)}</td><td>${esc(r.sector)}</td><td>${x1(g)}${s > H.dates[0] ? ` <span class="faint">${esc(t('ct.since', {d: monthName(s)}))}</span>` : ''}</td><td>${y == null ? '–' : pct(y * 100, 0)}</td></tr>`).join('')}</tbody></table>`;
  }
  const flat = () => loadFive().then(d => { if (dead) return; stage?.stop(); stage = mountStage($('#mapbox'), d.markets[market], {auto: false, tall: true, period: 'r12', onPick: r => openAsk({label: r.name, do: {kind: 'about', who: {sym: r.sym, market, name: r.name}}})}); }).catch(() => { if (!dead) $('#mapbox').innerHTML = empty(esc(t('mp.none')), 'wifi'); });
  const draw = (first) => loadHistory(market).then(h => {
    if (dead) return; H = h; stage?.stop(); stage = null; const last = h.dates.length - 1;
    if (mode === '3d') { try { stage = mountCity($('#mapbox'), h, {auto: false, onPick: pick, onTime: (d, m) => { clearTimeout(tick); tick = setTimeout(() => { if (!dead) table(m); }, 160); }}); } catch (e) { console.warn('3D is not available here:', e); } }
    const c3 = !!stage; $('.mapstage').classList.toggle('flat', !c3);
    if (!stage) flat(); else { $('#mapbox').addEventListener('citylost', () => { $('.mapstage')?.classList.add('flat'); flat(); }, {once: true}); if (first && month) { const i = h.dates.findIndex(d => d.startsWith(month)); if (i >= 0) { stage.seek(Math.max(0, i - 2)); setTimeout(() => !dead && stage.seek(i, true), 900); } } if (first && sym) stage.focus(sym); }
    $('#jump').innerHTML = c3 ? `<span class="small muted" style="align-self:center">${esc(t('mp.jump'))}</span>` + JUMP[market].map(([d]) => `<button type="button" class="chipbtn" data-j="${d}">${esc(t('mp.j.' + market + d))}</button>`).join('') + `<button type="button" class="chipbtn" data-j="end">${esc(monthName(h.dates[last]))}</button>` : '';
    $('#mapkey').textContent = (c3 ? t('ct.key', {y: h.dates[0].slice(0, 4)}) : '') + ' ' + t('mp.today'); $('#asof').textContent = t(h.lag_days ? 'mp.asof' : 'mp.asofC', {d: dmy(h.dates[last])}); table(last);
  }).catch(e => { console.error(e); if (!dead) $('#mapbox').innerHTML = empty(esc(t('mp.none')), 'wifi'); });
  draw(true);
  $('#jump').addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (!b || !stage?.seek) return; stage.seek(b.dataset.j === 'end' ? H.dates.length - 1 : H.dates.findIndex(d => d.startsWith(b.dataset.j)), true); });
  $('details.more').addEventListener('toggle', () => H && table(stage?.time ?? H.dates.length - 1));
  onSeg(v, 'mk', x => { market = x; draw(); }); onSeg(v, 'md', x => { mode = x; draw(); });
  return () => { dead = true; clearTimeout(tick); stage?.stop(); };
}
