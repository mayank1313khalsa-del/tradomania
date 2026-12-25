// Plans: what each level includes. Payment stays off until the owner sets it up in config.js (docs/product/LAUNCH.md).
import {t, add, tri} from '../core/i18n.js';
import {settings, LEVELS} from '../core/store.js';
import {esc} from '../core/util.js';
import {icon} from '../ui/icons.js';

add({
  'pl.sub': ['Start free, in your browser, with no sign-up. Move up a level whenever you like.', 'मुफ़्त शुरू करें, ब्राउज़र में, बिना साइन-अप। जब चाहें स्तर बढ़ाएँ।', 'Free shuru karo, browser mein, bina sign-up. Jab chaho level badhao.'],
  'pl.free': ['Free', 'मुफ़्त', 'Free'], 'pl.freeNow': ['Free while Tradomania is in preview', 'प्रीव्यू के दौरान मुफ़्त', 'Preview ke dauraan free'],
  'pl.use': ['Use this level', 'यह स्तर इस्तेमाल करें', 'Ye level use karo'], 'pl.cur': ['Your level', 'आपका स्तर', 'Aapka level'], 'pl.buy': ['Get {l}', '{l} लें', '{l} lo'],
  'pl.never': ['What no plan sells', 'जो कोई प्लान नहीं बेचता', 'Jo koi plan nahi bechta'],
  'pl.never.s': ['Buy or sell tips, guaranteed returns, or trading with your real money. Tradomania is not registered with SEBI as a research analyst or investment adviser.', 'ख़रीद-बिक्री की टिप, पक्का मुनाफ़ा, या आपके असली पैसे से ट्रेडिंग। Tradomania SEBI में रिसर्च एनालिस्ट या निवेश सलाहकार के रूप में पंजीकृत नहीं है।', 'Buy ya sell tips, guaranteed returns, ya aapke asli paise se trading. Tradomania SEBI mein research analyst ya investment adviser ke roop mein registered nahi hai.']
});
const HAS = {
  beginner: [['3D market, ask bar and top five', '3D बाज़ार, सवाल-जवाब और टॉप पाँच', '3D market, ask bar aur top five'], ['Bot Studio: describe a bot and test it', 'बॉट स्टूडियो: बॉट बताएँ और जाँचें', 'Bot Studio: bot batao aur test karo'], ['All lessons, in three languages', 'सारे पाठ, तीन भाषाओं में', 'Saare lessons, teen languages mein'], ['Practice wallet', 'अभ्यास वॉलेट', 'Practice wallet']],
  intermediate: [['Everything in Beginner', 'शुरुआती का सब कुछ', 'Beginner ka sab kuch'], ['11-step analysis of any symbol', 'किसी भी सिंबल का 11-चरण विश्लेषण', 'Kisi bhi symbol ka 11-step analysis'], ['Portfolio and trade journal', 'पोर्टफ़ोलियो और ट्रेड जर्नल', 'Portfolio aur trade journal']],
  elite: [['Everything in Intermediate', 'मध्यम का सब कुछ', 'Intermediate ka sab kuch'], ['Strategy Lab and full test statistics', 'स्ट्रैटेजी लैब और पूरे टेस्ट आँकड़े', 'Strategy Lab aur poore test stats'], ['AutoPilot practice book, engine stages', 'ऑटोपायलट अभ्यास बुक, इंजन के चरण', 'AutoPilot practice book, engine stages']]
};
export function render(v) {
  const s = settings(), P = (window.TRADOMANIA_CONFIG || {}).plans || {};
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('nav.plans'))}</h1><p>${esc(t('pl.sub'))}</p></div></div>
  <div class="levels">${LEVELS.map((l, i) => {
    const p = P[l] || {}, paid = /^https:\/\//.test(p.checkoutUrl || '') && p.price;
    return `<div class="card stack" style="gap:12px"><h2>${esc(t('mode.' + l))}</h2><div class="mid">${esc(paid ? p.price : i ? t('pl.freeNow') : t('pl.free'))}</div>
      <ul class="list">${HAS[l].map(x => `<li style="padding:8px 0">${icon('check')}<span>${esc(tri(x))}</span></li>`).join('')}</ul>
      ${paid ? `<a class="btn sun" style="margin-top:auto" href="${esc(p.checkoutUrl)}" rel="noopener">${esc(t('pl.buy', {l: t('mode.' + l)}))}</a>` : `<button type="button" class="btn ${s.mode === l ? '' : 'primary'}" style="margin-top:auto" data-level="${l}" ${s.mode === l ? 'disabled' : ''}>${esc(t(s.mode === l ? 'pl.cur' : 'pl.use'))}</button>`}</div>`;
  }).join('')}</div>
  <section class="section banner">${icon('shield')}<div><b>${esc(t('pl.never'))}</b><br>${esc(t('pl.never.s'))}</div></section>`;
}
