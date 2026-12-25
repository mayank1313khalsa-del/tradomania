// Settings: how Tradomania looks and talks, your practice rules, your data, and the honest
// small print (where the data comes from, what the tools cannot do).
import {t, add, LANGS} from '../core/i18n.js';
import {settings, setSettings, store, on, LEVELS} from '../core/store.js';
import {D, education} from '../core/data.js';
import {esc, download, clamp} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, toast, confirmBox} from '../ui/dom.js';
import {fmtMoney} from '../ui/common.js';
import * as PC from '../core/paperctl.js';
import {defaultRules} from '../core/fin.js';
import {applySettings, rerender} from '../main.js';

add({
  'st.title': ['Settings', 'सेटिंग्स', 'Settings'], 'st.sub': ['Everything here is saved in this browser.', 'यहाँ सब कुछ इसी ब्राउज़र में सुरक्षित है।', 'Yahan sab kuch isi browser mein saved hai.'],
  'st.you': ['You', 'आप', 'Aap'], 'st.name': ['Your first name (optional, for greetings)', 'आपका पहला नाम (वैकल्पिक, अभिवादन के लिए)', 'Aapka pehla naam (optional, greeting ke liye)'],
  'st.look': ['Look and language', 'रूप और भाषा', 'Look aur language'], 'st.theme': ['Theme', 'थीम', 'Theme'], 'st.mode': ['Mode', 'मोड', 'Mode'],
  'st.modeNote': ['Beginner keeps five simple pages. Intermediate adds research and results. Elite shows everything. Switching never loses your progress.', 'शुरुआती में पाँच आसान पेज। मध्यम में रिसर्च और नतीजे। एलीट में सब कुछ। बदलने से प्रगति नहीं खोती।', 'Beginner mein paanch simple pages. Intermediate mein research aur results. Elite mein sab kuch. Badalne se progress nahi khoti.'],
  'st.motion': ['Motion', 'मोशन', 'Motion'], 'st.motionFull': ['Full', 'पूरा', 'Full'], 'st.motionReduced': ['Reduced', 'कम', 'Kam'], 'st.motionNote': ['Reduced motion turns off animated charts, counters and transitions. Your device\'s reduce-motion setting is always respected.', 'कम मोशन एनिमेटेड चार्ट, गिनती और ट्रांज़िशन बंद करता है। आपके डिवाइस की reduce-motion सेटिंग हमेशा मानी जाती है।', 'Reduced motion animated charts, counters aur transitions band karta hai. Device ki reduce-motion setting hamesha maani jaati hai.'],
  'st.explain': ['Simple explanations under numbers', 'अंकों के नीचे आसान व्याख्या', 'Numbers ke neeche simple explanation'], 'st.lang': ['Language', 'भाषा', 'Language'],
  'st.analysis': ['Analysis defaults', 'विश्लेषण डिफ़ॉल्ट', 'Analysis defaults'], 'st.rules': ['Practice rules', 'अभ्यास नियम', 'Practice rules'],
  'st.rulesNote': ['Your rules are checked in step 10 of every analysis and when sizing an order by risk. They never block closing a position.', 'आपके नियम हर विश्लेषण के कदम 10 में और जोखिम से साइज़ करते समय जाँचे जाते हैं। ये पोज़िशन बंद करने से कभी नहीं रोकते।', 'Aapke rules har analysis ke step 10 mein aur risk se size karte waqt check hote hain. Ye position band karne se kabhi nahi rokte.'],
  'st.defaults': ['Back to defaults', 'डिफ़ॉल्ट पर वापस', 'Defaults pe wapas'], 'st.saved': ['Saved', 'सुरक्षित', 'Saved'],
  'st.dataNoteCloud': ['Signed in: your India and crypto practice accounts are kept on the server. Demo practice, lessons and settings live in this browser ({kb} KB), so export a backup now and then.', 'साइन-इन: आपके भारत और क्रिप्टो अभ्यास खाते सर्वर पर रखे हैं। डेमो अभ्यास, पाठ और सेटिंग्स इसी ब्राउज़र में हैं ({kb} KB), इसलिए कभी-कभी बैकअप निर्यात करें।', 'Signed in: aapke India aur crypto practice accounts server pe rakhe hain. Demo practice, lessons aur settings isi browser mein hain ({kb} KB), isliye kabhi-kabhi backup export karo.'],
  'st.data': ['Your data', 'आपका डेटा', 'Aapka data'], 'st.dataNote': ['Guest mode: your accounts, lessons and settings live only in this browser ({kb} KB). Clearing site data or switching browsers starts fresh, so export a backup now and then.', 'गेस्ट मोड: आपके खाते, पाठ और सेटिंग्स सिर्फ़ इसी ब्राउज़र में हैं ({kb} KB)। साइट डेटा साफ़ करने या ब्राउज़र बदलने पर सब नए सिरे से शुरू होगा, इसलिए कभी-कभी बैकअप निर्यात करें।', 'Guest mode: aapke accounts, lessons aur settings sirf isi browser mein hain ({kb} KB). Site data clear karne ya browser badalne pe sab naya shuru hoga, isliye kabhi-kabhi backup export karo.'],
  'st.export': ['Export a backup', 'बैकअप निर्यात करें', 'Backup export karo'], 'st.import': ['Import a backup', 'बैकअप आयात करें', 'Backup import karo'], 'st.wipe': ['Delete everything', 'सब कुछ हटाएँ', 'Sab kuch hatao'],
  'st.wipeQ': ['Delete all Tradomania data in this browser?', 'इस ब्राउज़र का सारा Tradomania डेटा हटाएँ?', 'Is browser ka saara Tradomania data hatayein?'], 'st.wipeBody': ['Paper accounts, trade history, journal notes, lesson progress, saved analyses and settings are removed. This cannot be undone.', 'पेपर खाते, ट्रेड इतिहास, जर्नल नोट्स, पाठ प्रगति, सहेजे विश्लेषण और सेटिंग्स हट जाएँगे। इसे वापस नहीं किया जा सकता।', 'Paper accounts, trade history, journal notes, lesson progress, saved analyses aur settings hat jayenge. Ye wapas nahi ho sakta.'],
  'st.importOk': ['Backup restored', 'बैकअप बहाल', 'Backup restore ho gaya'], 'st.importBad': ['That file is not a Tradomania backup.', 'यह फ़ाइल Tradomania बैकअप नहीं है।', 'Ye file Tradomania backup nahi hai.'],
  'st.again': ['Start again', 'फिर से शुरू', 'Phir se shuru'], 'st.onb': ['Run the welcome setup again', 'स्वागत सेटअप फिर चलाएँ', 'Welcome setup phir chalao'], 'st.tour': ['Take the tour again', 'टूर फिर लें', 'Tour phir lo'],
  'st.cloud': ['Cloud account', 'क्लाउड खाता', 'Cloud account'],
  'st.cloudOff': ['Sign-in is not switched on for this site, so practice stays in this browser. When the site owner connects a Supabase project, you will be able to sign in here and keep the same paper accounts on every device, with orders checked by the server.', 'इस साइट पर साइन-इन चालू नहीं है, इसलिए अभ्यास इसी ब्राउज़र में रहता है। साइट मालिक के Supabase प्रोजेक्ट जोड़ने पर आप यहाँ साइन-इन कर हर डिवाइस पर वही पेपर खाते रख सकेंगे, और ऑर्डर सर्वर जाँचेगा।', 'Is site pe sign-in on nahi hai, isliye practice isi browser mein rehti hai. Site owner ke Supabase project jodne pe aap yahan sign-in karke har device pe wahi paper accounts rakh paoge, aur orders server check karega.'],
  'st.sources': ['Where the data comes from', 'डेटा कहाँ से आता है', 'Data kahan se aata hai'], 'st.limits': ['What Tradomania cannot do', 'Tradomania क्या नहीं कर सकता', 'Tradomania kya nahi kar sakta'],
  'st.about': ['About', 'परिचय', 'About'],
  'st.disclaimer': ['Tradomania is an educational tool. It is not investment advice and not a SEBI-registered investment adviser or research analyst. It never places real orders. Most people who day trade lose money; practise with paper money first and never trade money you cannot afford to lose.', 'Tradomania एक शैक्षिक साधन है। यह निवेश सलाह नहीं है और SEBI-पंजीकृत निवेश सलाहकार या रिसर्च एनालिस्ट नहीं है। यह कभी असली ऑर्डर नहीं लगाता। ज़्यादातर डे ट्रेडर पैसा खोते हैं; पहले नकली पैसे से अभ्यास करें और वह पैसा कभी ट्रेड न करें जिसे खोना आप सह न सकें।', 'Tradomania ek educational tool hai. Ye investment advice nahi hai aur SEBI-registered investment adviser ya research analyst nahi hai. Ye kabhi real orders nahi lagata. Zyadatar day traders paisa khote hain; pehle paper money se practice karo aur wo paisa kabhi trade mat karo jise khona aap seh nahi sakte.']
});
const RKEYS = [['budget', 'Budget'], ['max_loss_per_trade_usd', 'Max loss per trade'], ['max_daily_loss_usd', 'Daily loss limit'], ['max_trades_per_day', 'Trades per day'], ['min_reward_risk', 'Minimum reward-to-risk'],
  ['max_order_usd', 'Max order size'], ['max_position_pct', 'Max position (% of budget)'], ['cash_buffer_pct', 'Cash kept aside (%)'], ['min_order_usd', 'Smallest order'],
  ['no_entries_before', 'No entries before'], ['no_entries_after', 'No entries after'], ['flat_by', 'Flat by (intraday exit)'], ['blocked', 'Never trade (comma separated)']];
const SOURCES = [
  ['NSE prices and 5-minute bars', 'Yahoo Finance (unofficial, free, delayed). Fetched by the engine on GitHub Actions about every 5 minutes in market hours. Not for redistribution or commercial use.'],
  ['Crypto prices and order book', 'Binance public market data (data-api.binance.vision and the stream.binance.com WebSocket), read directly by your browser. Spot pairs against USDT.'],
  ['Crypto in the engine', 'Yahoo Finance COIN-USD prices, in US dollars. Shown for research only; paper crypto orders use the live Binance USDT price.'],
  ['News', 'Google News RSS and Yahoo Finance headlines, fetched by the engine for its 20 strongest candidates. Tone is a simple positive/negative word count.'],
  ['NSE holidays', '2026: NSE trading holiday circular. 2027: a tentative list, marked as such until NSE publishes its circular.'],
  ['Costs', 'Estimates for a typical Indian discount broker (brokerage ₹20 or 0.03%, STT, exchange charges, SEBI fee, stamp duty, GST, DP charge) and a 0.1% crypto fee, checked 18 Dec 2026.'],
  ['Fonts', 'Instrument Sans, Bricolage Grotesque, JetBrains Mono and Noto Sans Devanagari via Google Fonts (SIL Open Font License).']
];
const LIMITS = [
  'NSE prices are delayed snapshots, not a live feed. There is no free NSE bid/ask, so NSE fills are estimated from the last price plus a spread and slippage.',
  'Guest mode checks your orders only while a Tradomania page is open. When you come back, recorded 5-minute bars are replayed to settle what happened; a move inside a 5-minute bar is judged stop-first.',
  'The engine runs on GitHub Actions schedules, which can start late. Its record can be several minutes old.',
  'Simulations reshuffle the past. They cannot see news, regime changes or shocks, and they understate streaks. The engine\'s best variant is chosen in-sample.',
  'The ranking score orders ideas; it is not a probability of winning. Nothing here predicts prices or guarantees a profit or a maximum loss.',
  'Paper trading is long-only (no short selling, margin, options or leverage) and cannot place real orders.'
];

const EDU_SOURCES = [['Indian share prices', 'Yahoo Finance (unofficial, free), always at least 30 days old here, by SEBI\'s rule for educational sites. Month-end history from 2012 for the 3D market and Bot Studio. Not for redistribution or commercial use.']];
const EDU_LIMITS = ['Indian prices here end at least 30 days ago, and practice trading on listed Indian shares is off, because SEBI treats public paper trading on them as unlawful. Practice uses crypto and the demo market.'];

export function render(v) {
  const s = settings();
  let rm = 'india';
  const kb = Math.round(Object.keys(localStorage).filter(k => k.startsWith('t2:')).reduce((a, k) => a + (localStorage.getItem(k) || '').length, 0) / 1024);
  const cfg = window.TRADOMANIA_CONFIG || {};
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('st.title'))}</h1><p>${esc(t('st.sub'))}</p></div></div>
  <div class="grid g2">
    <div class="stack">
      <div class="card"><h3>${icon('user')} ${esc(t('st.you'))}</h3><label class="field">${esc(t('st.name'))}<input class="input" id="sname" maxlength="40" value="${esc(s.name || '')}" autocomplete="given-name"></label></div>
      <div class="card"><h3>${icon('sun')} ${esc(t('st.look'))}</h3>
        <div class="field">${esc(t('st.theme'))}${seg('theme', [['dark', t('theme.dark')], ['light', t('theme.light')]], s.theme, 'full')}</div>
        <div class="field">${esc(t('st.mode'))}${seg('mode', LEVELS.map(l => [l, t('mode.' + l)]), s.mode, 'full')}<span class="small faint">${esc(t('st.modeNote'))}</span></div>
        <div class="field">${esc(t('st.motion'))}${seg('motion', [['full', t('st.motionFull')], ['reduced', t('st.motionReduced')]], s.motion === 'reduced' ? 'reduced' : 'full', 'full')}<span class="small faint">${esc(t('st.motionNote'))}</span></div>
        <label class="row between field" style="flex-direction:row"><span>${esc(t('st.explain'))}</span><input type="checkbox" class="switch" id="sexplain" ${s.explain ? 'checked' : ''}></label>
        <div class="field">${esc(t('st.lang'))}${seg('lang', LANGS, s.lang, 'full')}</div></div>
      <div class="card"><h3>${icon('ai')} ${esc(t('st.analysis'))}</h3><div class="grid g2">
        <div class="field">${esc(t('an.pace') === 'an.pace' ? 'Pace' : t('an.pace'))}${seg('pace', [['paced', 'Guided'], ['full', 'Full speed']], s.analysisPace)}</div>
        <div class="field">Simulated sessions${seg('simn', [['20000', '20,000+'], ['100000', '100,000']], String(s.simN >= 100000 ? 100000 : 20000))}</div>
        <label class="field">Random seed<input class="input num" type="number" id="sseed" min="1" step="1" value="${s.seed}"></label>
        <label class="field">Stop-loss rule<select class="input" id="srule">${[['auto', 'Opening-range midpoint when possible'], ['or_mid', 'Opening-range midpoint'], ['or_low', 'Opening-range low'], ['pct', 'A fixed % below entry']].map(([k, l]) => `<option value="${k}" ${(s.stopRule || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field">Stop distance (%)<input class="input num" type="number" id="spct" min="0.1" max="10" step="0.1" value="${s.stopPct ?? 1}"></label>
        <label class="field">Target (R)<input class="input num" type="number" id="str" min="0.5" max="6" step="0.5" value="${s.tR ?? 2}"></label></div></div>
      <div class="card"><h3>${icon('cloud')} ${esc(t('st.cloud'))}</h3><div id="cloud">${cfg.supabaseUrl && cfg.supabaseAnonKey ? '<p class="small muted">…</p>' : `<p class="small muted">${esc(t('st.cloudOff'))}</p>`}</div></div>
    </div>
    <div class="stack">
      <div class="card"><div class="cardhead"><h3>${icon('shield')} ${esc(t('st.rules'))}</h3><button class="btn sm ghost" id="rdef">${esc(t('st.defaults'))}</button></div><p class="small muted" style="margin-top:-6px">${esc(t('st.rulesNote'))}</p>
        ${seg('rm', PC.MARKETS.map(m => [m, esc(t('market.' + m))]), rm, 'full')}<form id="rform" class="grid g2" style="margin-top:12px" autocomplete="off"></form><p class="small faint" id="rsaved" aria-live="polite"></p></div>
      <div class="card"><h3>${icon('data')} ${esc(t('st.data'))}</h3><p class="small muted" id="datanote">${esc(t(PC.isCloud('india') ? 'st.dataNoteCloud' : 'st.dataNote', {kb}))}</p>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" id="exp">${icon('dl')}${esc(t('st.export'))}</button><label class="btn sm ghost" style="cursor:pointer">${icon('refresh')}${esc(t('st.import'))}<input type="file" id="imp" accept="application/json" hidden></label><button class="btn sm danger" id="wipe">${icon('trash')}${esc(t('st.wipe'))}</button></div>
        <div class="divider"></div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm ghost" id="onb">${esc(t('st.onb'))}</button><button class="btn sm ghost" id="tour">${esc(t('st.tour'))}</button></div></div>
      <div class="card"><h3>${icon('book')} ${esc(t('st.sources'))}</h3><dl class="kv text">${[...(education() ? EDU_SOURCES : SOURCES.slice(0, 1)), ...SOURCES.slice(1)].map(([k, x]) => `<dt>${esc(k)}</dt><dd class="small">${esc(x)}</dd>`).join('')}</dl></div>
      <div class="card"><h3>${icon('warn')} ${esc(t('st.limits'))}</h3><ul class="small muted" style="padding-left:18px;margin:0">${[...(education() ? EDU_LIMITS : LIMITS.slice(0, 1)), ...LIMITS.slice(1)].map(x => `<li style="margin-bottom:6px">${esc(x)}</li>`).join('')}</ul></div>
      <div class="card"><h3>${icon('info')} ${esc(t('st.about'))}</h3><p class="small muted">Tradomania 4.0${D.engine ? ', engine run ' + esc(D.engine.built_ist) : ''}</p><p class="small">${esc(t('st.disclaimer'))}</p></div>
    </div>
  </div>`;
  const $ = q => v.querySelector(q);
  const save = patch => { const ns = setSettings(patch); applySettings(ns); return ns; };
  $('#sname').addEventListener('change', e => { save({name: e.target.value.trim().slice(0, 40)}); toast(esc(t('st.saved')), 'ok', 1600); });
  onSeg(v, 'theme', x => save({theme: x}));
  onSeg(v, 'mode', x => { save({mode: x}); toast(esc(t('lv.set', {l: t('mode.' + x)})), 'info', 2600); import('../main.js').then(m => m.rerender()); });
  onSeg(v, 'motion', x => save({motion: x}));
  onSeg(v, 'lang', x => { save({lang: x}); rerender(); });
  $('#sexplain').addEventListener('change', e => save({explain: e.target.checked}));
  onSeg(v, 'pace', x => save({analysisPace: x}));
  onSeg(v, 'simn', x => save({simN: +x}));
  $('#sseed').addEventListener('change', e => save({seed: Math.max(1, Math.floor(+e.target.value) || 19)}));
  $('#srule').addEventListener('change', e => save({stopRule: e.target.value}));
  $('#spct').addEventListener('change', e => save({stopPct: clamp(+e.target.value || 1, 0.1, 10)}));
  $('#str').addEventListener('change', e => save({tR: clamp(+e.target.value || 2, 0.5, 6)}));

  function rulesForm() {
    const r = PC.rulesFor(rm), d = defaultRules(rm, PC.account(rm)?.start);
    $('#rform').innerHTML = RKEYS.map(([k, l]) => {
      const time = /^(no_|flat)/.test(k), val = k === 'blocked' ? (r[k] || []).join(', ') : r[k];
      const hint = k.endsWith('_usd') || k === 'budget' ? ` <span class="faint small">(${esc(fmtMoney(+d[k], rm, {whole: true}))} default)</span>` : '';
      return `<label class="field" ${k === 'blocked' ? 'style="grid-column:1/-1"' : ''}>${esc(l)}${hint}<input class="input ${time ? '' : 'num'}" name="${k}" ${time ? 'type="time"' : k === 'blocked' ? 'type="text"' : 'type="number" step="any" min="0"'} value="${esc(val ?? '')}"></label>`;
    }).join('');
  }
  onSeg(v, 'rm', m => { rm = m; rulesForm(); });
  $('#rform').addEventListener('input', () => {
    const o = {};
    for (const el of $('#rform').elements) {
      if (!el.name) continue;
      if (el.name === 'blocked') o.blocked = el.value.split(',').map(x => x.trim().toUpperCase()).filter(Boolean);
      else if (el.type === 'time') { if (el.value) o[el.name] = el.value; }
      else if (el.value !== '' && Number.isFinite(+el.value) && +el.value >= 0) o[el.name] = +el.value;
    }
    PC.setRules(rm, o); $('#rsaved').textContent = t('st.saved');
  });
  $('#rform').addEventListener('submit', e => e.preventDefault());
  $('#rdef').addEventListener('click', () => { const all = store.get('rules', {}); delete all[rm]; store.set('rules', all); rulesForm(); $('#rsaved').textContent = t('st.defaults'); });
  rulesForm();

  $('#exp').addEventListener('click', () => {
    const out = {app: 'tradomania', v: 2, at: new Date().toISOString(), data: {}};
    for (const k of Object.keys(localStorage)) if (k.startsWith('t2:')) out.data[k] = localStorage.getItem(k);
    download(`tradomania-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(out), 'application/json');
  });
  $('#imp').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== 'tradomania' || !j.data || typeof j.data !== 'object') throw new Error('bad');
      const keys = Object.keys(j.data).filter(k => k.startsWith('t2:') && typeof j.data[k] === 'string');
      if (!keys.length) throw new Error('bad');
      for (const k of keys) JSON.parse(j.data[k]);   // every value must be valid JSON before anything is written
      if (!(await confirmBox({title: t('st.import') + '?', body: esc(`${keys.length} items from ${j.at || 'an unknown date'} will replace what is in this browser.`), ok: t('st.import')}))) return;
      for (const k of keys) localStorage.setItem(k, j.data[k]);
      toast(esc(t('st.importOk')), 'ok'); setTimeout(() => location.reload(), 600);
    } catch (err) { toast(esc(t('st.importBad')), 'err'); }
    e.target.value = '';
  });
  $('#wipe').addEventListener('click', async () => {
    if (!(await confirmBox({title: t('st.wipeQ'), body: esc(t('st.wipeBody')), ok: t('st.wipe'), danger: true}))) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith('t2:')) localStorage.removeItem(k);
    location.hash = '#/home'; location.reload();
  });
  $('#onb').addEventListener('click', async () => { const m = await import('./onboarding.js'); m.start(); });
  $('#tour').addEventListener('click', async () => { location.hash = '#/home'; const m = await import('../ui/autotour.js'); setTimeout(() => m.startTour(), 400); });

  const offData = on('paper:changed', () => { const n = $('#datanote'); if (n) n.textContent = t(PC.isCloud('india') ? 'st.dataNoteCloud' : 'st.dataNote', {kb}); });
  if (cfg.supabaseUrl && cfg.supabaseAnonKey) import('../core/backend.js').then(b => b.renderAccount($('#cloud'))).catch(err => { $('#cloud').innerHTML = `<p class="small dn">${esc(String(err.message || err))}</p>`; });
  return () => offData();
}
