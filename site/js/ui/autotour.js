// "Watch the site run itself": a ghost pointer walks through the real pages with a caption, on autoplay.
// It only opens pages and points. It never places an order, changes a setting or submits anything, and it
// pauses the moment the visitor clicks, types or touches the page.
import {t, add} from '../core/i18n.js';
import {esc, sleep} from '../core/util.js';
import {icon} from './icons.js';
import {reduced} from './dom.js';

add({
  'at.1': ['This is Tradomania. Sit back: the site will show you around by itself.', 'यह Tradomania है। आराम से बैठिए, साइट ख़ुद सब दिखाएगी।', 'Ye Tradomania hai. Aaram se baitho, site khud sab dikhayegi.'],
  'at.2': ['The stock map. Every tile is a real share. Green went up, red went down.', 'शेयर मैप। हर टाइल एक असली शेयर है। हरा चढ़ा, लाल गिरा।', 'Stock map. Har tile ek asli share hai. Green upar gaya, red neeche.'],
  'at.3': ['The bot ranks them all by past strength and keeps five.', 'बॉट सबको पिछली मज़बूती से रैंक करके पाँच रखता है।', 'Bot sabko pichhli strength se rank karke paanch rakhta hai.'],
  'at.4': ['Then it shows its own report card, good or bad, after charges.', 'फिर अपना रिपोर्ट कार्ड दिखाता है, अच्छा हो या बुरा, शुल्क के बाद।', 'Phir apna report card dikhata hai, achha ho ya bura, charges ke baad.'],
  'at.5': ['Here you practise with virtual money. Real money is never used.', 'यहाँ वर्चुअल पैसे से अभ्यास करते हैं। असली पैसा कभी नहीं लगता।', 'Yahan virtual paise se practice karte ho. Asli paisa kabhi nahi lagta.'],
  'at.6': ['New to this? Short lessons explain every word.', 'नए हैं? छोटे पाठ हर शब्द समझाते हैं।', 'Naye ho? Chhote lessons har shabd samjhate hain.'],
  'at.7': ['Your turn. Pick a level and start.', 'अब आपकी बारी। स्तर चुनें और शुरू करें।', 'Ab aapki baari. Level chuno aur shuru karo.'],
  'at.exit': ['Exit', 'बाहर', 'Exit'], 'at.label': ['Guided tour', 'गाइडेड टूर', 'Guided tour']
});
const STEPS = [['home', '.lead h1', 'at.1'], ['map', '#mapbox .stage .tl:nth-of-type(2)', 'at.2'], ['five', '#fivelist .fivecard, #fv', 'at.3'], ['five', '#fvproof .lines, #fvproof', 'at.4'],
  ['trade', 'main h1', 'at.5'], ['learn', 'main h1', 'at.6'], ['home', '#levels', 'at.7']];
let live = null;
export function startTour() {
  live?.end();
  let i = -1, seq = 0, playing = !reduced(), timer = null, cur = {x: innerWidth / 2, y: innerHeight / 2};
  const g = document.createElement('div'), ring = document.createElement('div'), bar = document.createElement('div');
  g.className = 'ghostcur'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="var(--sun-ink)" stroke-width="1.2" stroke-linejoin="round"><path d="M5 3l14 8-6.2 1.6L9.6 19z"/></svg>';
  ring.className = 'ghostring'; bar.className = 'tourbar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', t('at.label'));
  document.body.append(g, ring, bar); document.body.classList.add('touring');
  const move = (x, y) => { cur = {x, y}; g.style.transform = `translate(${x}px,${y}px)`; };
  move(cur.x, cur.y);
  const draw = () => {
    bar.innerHTML = `<p aria-live="polite">${esc(t(STEPS[i][2]))}</p><div class="stagebar" style="padding:0 0 10px" aria-hidden="true">${STEPS.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row between"><button class="btn sm ghost" data-t="end">${esc(t('at.exit'))}</button><div class="row"><button class="btn sm ghost" data-t="prev" aria-label="${esc(t('c.back'))}" ${i ? '' : 'disabled'}>${icon('left')}</button>
      <button class="btn sm ghost" data-t="pp" aria-label="${esc(t(playing ? 'sg.pause' : 'sg.play'))}">${icon(playing ? 'pause' : 'play')}</button><button class="btn sm primary" data-t="next">${esc(t(i === STEPS.length - 1 ? 'c.done' : 'c.next'))}</button></div></div>`;
  };
  const find = async (sel, my) => { for (let k = 0; k < 40; k++) { if (my !== seq) return null; const el = document.querySelector('#view')?.isConnected && document.querySelector(sel); if (el && el.getClientRects().length) return el; await sleep(100); } return null; };
  async function go(n) {
    clearTimeout(timer);
    if (n >= STEPS.length) return end();
    i = Math.max(0, n); const my = ++seq, [page, sel] = STEPS[i];
    draw();
    if ((location.hash.replace(/^#\/?/, '') || 'home') !== page) {
      const link = [...document.querySelectorAll(`.tabbar a[data-r="${page}"], #morebtn`)].find(a => a.getClientRects().length);   // walk to the menu first, as a person would
      if (link && playing) { const r = link.getBoundingClientRect(); move(r.left + r.width / 2, r.top + r.height / 2); await sleep(950); if (my !== seq) return; tap(); }
      location.hash = '#/' + page;
    }
    await sleep(450);
    const el = await find(sel, my);
    if (my !== seq) return;
    if (el) {
      const r0 = el.getBoundingClientRect(); scrollTo({top: Math.max(0, scrollY + r0.top - 110), behavior: reduced() ? 'instant' : 'smooth'});
      await sleep(650); if (my !== seq) return;
      const r = el.getBoundingClientRect(); move(r.left + Math.min(r.width * .6, 420), Math.min(innerHeight - 230, r.top + Math.min(r.height * .5, 150)));
      await sleep(900); if (my !== seq) return; tap();
    }
    if (playing) timer = setTimeout(() => go(i + 1), 4200);
  }
  function tap() { if (reduced()) return; ring.animate([{opacity: .9, transform: `translate(${cur.x - 22}px,${cur.y - 22}px) scale(.3)`}, {opacity: 0, transform: `translate(${cur.x - 22}px,${cur.y - 22}px) scale(1.5)`}], {duration: 700, easing: 'ease-out'}); }
  function pause() { if (!playing) return; playing = false; clearTimeout(timer); draw(); }
  const outside = e => { if (!bar.contains(e.target)) pause(); };
  const key = e => { if (e.key === 'Escape') end(); else if (!bar.contains(e.target)) pause(); };
  function end() { seq++; clearTimeout(timer); removeEventListener('pointerdown', outside, true); removeEventListener('wheel', outside, true); removeEventListener('keydown', key); g.remove(); ring.remove(); bar.remove(); document.body.classList.remove('touring'); live = null; }
  bar.addEventListener('click', e => { const a = e.target.closest('[data-t]')?.dataset.t; if (a === 'end') end(); if (a === 'next') go(i + 1); if (a === 'prev') go(i - 1); if (a === 'pp') { playing = !playing; if (playing) go(i + 1); else { clearTimeout(timer); draw(); } } });
  addEventListener('pointerdown', outside, true); addEventListener('wheel', outside, {capture: true, passive: true}); addEventListener('keydown', key);
  live = {end};
  go(0);
}
