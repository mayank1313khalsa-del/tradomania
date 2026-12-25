// Stock map: every share as a tile grouped by sector, with a plain-words panel for any tile.
import {t, add} from '../core/i18n.js';
import {esc, pct, cls} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, sheet, sheetHead, empty, skel} from '../ui/dom.js';
import {mountStage, dmy} from '../ui/stage.js';
import {loadFive} from '../core/five.js';

add({
  'mp.sub': ['The whole market in one look. Tap any tile to see what it means.', 'पूरा बाज़ार एक नज़र में। मतलब जानने के लिए किसी टाइल पर टैप करें।', 'Poora market ek nazar mein. Matlab jaanne ke liye kisi tile pe tap karo.'],
  'mp.asof': ['Prices as of {d}. Indian share names are shown at least 30 days late, in line with SEBI\'s rule for educational sites.', '{d} के भाव। SEBI के शैक्षणिक नियम के अनुसार भारतीय शेयर कम से कम 30 दिन देरी से दिखते हैं।', '{d} ke prices. SEBI ke educational rule ke hisaab se Indian shares kam se kam 30 din late dikhte hain.'],
  'mp.asofC': ['Prices as of {d}, the bot\'s last month-end check.', '{d} के भाव, बॉट की पिछली महीने के अंत की जाँच।', '{d} ke prices, bot ka last month-end check.'],
  'mp.rank': ['Rank {r} of {n} on past strength', 'पिछली मज़बूती में {n} में से रैंक {r}', 'Pichhli strength mein {n} mein se rank {r}'],
  'mp.plain': ['₹100 or $100 put in {p} earlier would have been {v} on that day, before costs. It says nothing about what comes next.', '{p} पहले लगाए 100 उस दिन लागत से पहले {v} होते। आगे क्या होगा, यह नहीं बताता।', '{p} pehle lagaye 100 us din costs se pehle {v} hote. Aage kya hoga, ye nahi batata.'],
  'mp.none': ['The map data has not been published yet. The engine writes it once a day.', 'मैप का डेटा अभी प्रकाशित नहीं हुआ। इंजन इसे दिन में एक बार लिखता है।', 'Map ka data abhi publish nahi hua. Engine ise din mein ek baar likhta hai.'],
  'mp.table': ['Show as a table', 'तालिका में देखें', 'Table mein dekho'], 'mp.name': ['Name', 'नाम', 'Naam'], 'mp.sector': ['Sector', 'सेक्टर', 'Sector'],
  'mp.toFive': ['See the five the bot ranks highest', 'बॉट के टॉप पाँच देखें', 'Bot ke top paanch dekho']
});
export function render(v) {
  let market = 'india', key = 'r12', stage = null, dead = false;
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('nav.map'))}</h1><p>${esc(t('mp.sub'))}</p></div></div>
    <div class="row between" style="margin-bottom:12px">${seg('mk', [['india', esc(t('market.india'))], ['crypto', esc(t('market.crypto'))]], market)}${seg('per', ['r1', 'r6', 'r12'].map(k => [k, esc(t('per.' + k))]), key)}</div>
    <div id="mapbox">${skel(460)}</div><p class="small faint" id="asof" style="margin:10px 0 14px"></p>
    <a class="btn sun" href="#/five">${esc(t('mp.toFive'))}${icon('right')}</a>
    <details class="more" style="margin-top:18px"><summary>${esc(t('mp.table'))}</summary><div class="scrollx" id="maptbl"></div></details>
    <p class="footnote">${esc(t('c.notAdvice'))}</p>`;
  const pick = (r, m) => {
    const rank = m.map.filter(x => x.score != null).indexOf(r) + 1;
    sheet(sheetHead(r.name, esc(r.sym + ' · ' + r.sector)) + `<div class="tiles">${['r1', 'r6', 'r12'].map(k => `<div class="tile stat"><span class="k">${esc(t('per.' + k))}</span><span class="v ${cls(r[k])}">${r[k] == null ? '–' : pct(r[k] * 100, 1)}</span></div>`).join('')}</div>
      ${rank ? `<p style="margin:16px 0 6px"><b>${esc(t('mp.rank', {r: rank, n: m.map.filter(x => x.score != null).length}))}</b></p>` : ''}
      ${r[key] == null ? '' : `<p class="muted">${esc(t('mp.plain', {p: t('per.' + key), v: Math.round(100 * (1 + r[key]))}))}</p>`}<p class="small faint">${esc(t(m.lag_days ? 'mp.asof' : 'mp.asofC', {d: dmy(m.asof)}))}</p>`);
  };
  const draw = () => loadFive().then(d => {
    if (dead) return;
    const m = d.markets[market];
    stage?.stop();
    stage = mountStage(v.querySelector('#mapbox'), m, {auto: false, tall: true, period: key, onPick: r => pick(r, m)});
    v.querySelector('#asof').textContent = t(m.lag_days ? 'mp.asof' : 'mp.asofC', {d: dmy(m.asof)});
    v.querySelector('#maptbl').innerHTML = `<table class="tbl4"><thead><tr><th>${esc(t('mp.name'))}</th><th>${esc(t('mp.sector'))}</th>${['r1', 'r6', 'r12'].map(k => `<th>${esc(t('per.' + k))}</th>`).join('')}</tr></thead><tbody>${m.map.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.sector)}</td>${['r1', 'r6', 'r12'].map(k => `<td>${r[k] == null ? '–' : pct(r[k] * 100, 1)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }).catch(() => { if (!dead) v.querySelector('#mapbox').innerHTML = empty(esc(t('mp.none')), 'wifi'); });
  draw();
  onSeg(v, 'mk', x => { market = x; draw(); });
  onSeg(v, 'per', x => { key = x; stage?.period(x); });
  return () => { dead = true; stage?.stop(); };
}
