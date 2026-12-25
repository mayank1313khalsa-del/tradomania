// System health and Trust Centre: how fresh the data is, what ran and when, what is verified and what is
// not, and plain statements about what Tradomania is not. Read from engine.json, health.json and
// ledger.json; nothing here is estimated or decorated.
import {t, add} from '../core/i18n.js';
import {on} from '../core/store.js';
import {D, dataUrl, feed, newestStockDay, education} from '../core/data.js';
import {nseStatus, fmtIST} from '../core/clock.js';
import {esc, num, ago} from '../core/util.js';
import {icon} from '../ui/icons.js';

add({
  'hl.title': ['System health and trust', 'सिस्टम हेल्थ और भरोसा', 'System health aur trust'],
  'hl.sub': ['How fresh the data is, what ran and when, what has been verified and what has not.', 'डेटा कितना ताज़ा है, क्या कब चला, क्या जाँचा गया और क्या नहीं।', 'Data kitna fresh hai, kya kab chala, kya verify hua aur kya nahi.'],
  'hl.fresh': ['Data freshness', 'डेटा की ताज़गी', 'Data ki freshness'], 'hl.engine': ['Engine run', 'इंजन रन', 'Engine run'], 'hl.nse': ['NSE prices', 'NSE भाव', 'NSE prices'], 'hl.crypto': ['Crypto prices', 'क्रिप्टो भाव', 'Crypto prices'],
  'hl.nseEdu': ['Prices end on {d}, at least 30 days ago, by SEBI\'s rule for educational sites', 'भाव {d} तक के हैं, SEBI के शैक्षणिक नियम के अनुसार कम से कम 30 दिन पुराने', 'Prices {d} tak ke hain, SEBI ke educational rule ke hisaab se kam se kam 30 din purane'],
  'hl.nseTxt': ['Yahoo Finance, about 15 minutes delayed; latest trading day {d}', 'Yahoo Finance, लगभग 15 मिनट देर; ताज़ा ट्रेडिंग दिन {d}', 'Yahoo Finance, lagbhag 15 minute late; latest trading day {d}'],
  'hl.cryptoLive': ['Live from Binance in this browser', 'इस ब्राउज़र में Binance से लाइव', 'Is browser mein Binance se live'], 'hl.cryptoSnap': ['Binance not reachable from this browser; showing the engine\'s snapshot', 'इस ब्राउज़र से Binance नहीं मिला; इंजन का स्नैपशॉट', 'Is browser se Binance nahi mila; engine ka snapshot'],
  'hl.runs': ['Recent engine runs', 'हाल के इंजन रन', 'Recent engine runs'], 'hl.runsTxt': ['Scheduled on GitHub Actions; runs can start late or be skipped. Gap is the time since the run before.', 'GitHub Actions पर निर्धारित; रन देर से शुरू हो सकते हैं या छूट सकते हैं। अंतर = पिछले रन से समय।', 'GitHub Actions pe scheduled; runs late shuru ho sakte hain ya skip ho sakte hain. Gap = pichhle run se time.'],
  'hl.c.at': ['Finished', 'पूरा हुआ', 'Finished'], 'hl.c.took': ['Took', 'लगा', 'Laga'], 'hl.c.gap': ['Gap', 'अंतर', 'Gap'], 'hl.c.sym': ['Symbols', 'सिंबल', 'Symbols'], 'hl.c.q': ['Quarantined', 'अलग किए', 'Quarantined'], 'hl.c.fail': ['Download failures', 'डाउनलोड विफल', 'Download fail'], 'hl.c.chain': ['Ledger chain', 'बही चेन', 'Ledger chain'],
  'hl.bg': ['What runs, and where', 'क्या कहाँ चलता है', 'Kya kahan chalta hai'],
  'hl.bg1': ['The engine and its public paper book run on GitHub Actions, every 5 minutes in NSE hours and hourly otherwise.', 'इंजन और उसकी सार्वजनिक पेपर बुक GitHub Actions पर चलते हैं, NSE समय में हर 5 मिनट और बाक़ी समय हर घंटे।', 'Engine aur uski public paper book GitHub Actions pe chalte hain, NSE time mein har 5 minute aur baaki time har ghante.'],
  'hl.bg2': ['Your practice accounts and AutoPilot run in this browser, only while a Tradomania tab is open.', 'आपके अभ्यास खाते और ऑटोपायलट इसी ब्राउज़र में, केवल Tradomania टैब खुला रहने तक चलते हैं।', 'Aapke practice accounts aur AutoPilot isi browser mein, sirf Tradomania tab khula rehne tak chalte hain.'],
  'hl.bg3': ['The Strategy Lab reruns on GitHub Actions about once a day.', 'स्ट्रैटेजी लैब GitHub Actions पर लगभग दिन में एक बार दोबारा चलती है।', 'Strategy Lab GitHub Actions pe lagbhag din mein ek baar dobara chalti hai.'],
  'hl.cloudOn': ['Cloud accounts are configured: when you sign in, your India and crypto practice accounts are kept on the server.', 'क्लाउड खाते सेट हैं: साइन इन करने पर आपके भारत और क्रिप्टो अभ्यास खाते सर्वर पर रहते हैं।', 'Cloud accounts set hain: sign in karne pe aapke India aur crypto practice accounts server pe rehte hain.'],
  'hl.cloudOff': ['Cloud accounts are not set up on this site yet, so everything personal stays in this browser. Setting them up needs the site owner\'s Supabase project.', 'इस साइट पर क्लाउड खाते अभी सेट नहीं, इसलिए सब निजी इसी ब्राउज़र में रहता है। इसके लिए साइट मालिक का Supabase प्रोजेक्ट चाहिए।', 'Is site pe cloud accounts abhi set nahi, isliye sab personal isi browser mein rehta hai. Iske liye site owner ka Supabase project chahiye.'],
  'hl.ver': ['What is verified', 'क्या जाँचा गया है', 'Kya verify hua hai'],
  'hl.verTxt': ['Tested means automated tests check it on every change. Passing tests show the software does what it says; they are not evidence that any strategy makes money.', 'टेस्टेड का मतलब हर बदलाव पर स्वचालित टेस्ट इसे जाँचते हैं। पास टेस्ट दिखाते हैं कि सॉफ़्टवेयर वही करता है जो कहता है; वे किसी रणनीति के पैसा बनाने का सबूत नहीं।', 'Tested ka matlab har change pe automated tests ise check karte hain. Pass tests dikhate hain ki software wahi karta hai jo kehta hai; wo kisi strategy ke paisa banane ka proof nahi.'],
  'hl.st.tested': ['Tested', 'टेस्टेड', 'Tested'], 'hl.st.verified': ['Verified on the last run', 'पिछले रन में जाँचा', 'Last run mein verify'], 'hl.st.config': ['Needs set-up', 'सेटअप चाहिए', 'Setup chahiye'], 'hl.st.none': ['None found', 'कोई नहीं मिली', 'Koi nahi mili'], 'hl.st.browser': ['Tab open only', 'केवल टैब खुला होने पर', 'Sirf tab khula hone pe'],
  'hl.trust': ['Trust Centre', 'भरोसा केंद्र', 'Trust Centre'],
  'hl.t1': ['Educational paper trading only. Not investment advice. Tradomania is not registered with SEBI and has no approval from any regulator.', 'केवल शैक्षिक पेपर ट्रेडिंग। निवेश सलाह नहीं। Tradomania SEBI में पंजीकृत नहीं और किसी नियामक की मंज़ूरी नहीं।', 'Sirf educational paper trading. Investment advice nahi. Tradomania SEBI mein registered nahi aur kisi regulator ki approval nahi.'],
  'hl.t2': ['No real money can move: there is no broker connection and every trade is simulated.', 'असली पैसा नहीं हिल सकता: कोई ब्रोकर कनेक्शन नहीं और हर ट्रेड सिम्युलेटेड है।', 'Real paisa nahi hil sakta: koi broker connection nahi aur har trade simulated hai.'],
  'hl.t3': ['No testimonials, user numbers, certifications or awards are shown, because there are none to show.', 'कोई प्रशंसापत्र, उपयोगकर्ता संख्या, प्रमाणपत्र या पुरस्कार नहीं दिखाए जाते, क्योंकि दिखाने को कोई नहीं।', 'Koi testimonials, user numbers, certificates ya awards nahi dikhaye jaate, kyunki dikhane ko koi nahi.'],
  'hl.t4': ['Losses are shown as plainly as gains, including every rejected strategy in the Lab.', 'नुकसान फ़ायदे जितने ही साफ़ दिखाए जाते हैं, लैब की हर रद्द रणनीति सहित।', 'Loss bhi profit jitne hi saaf dikhaye jaate hain, Lab ki har reject strategy ke saath.'],
  'hl.t5': ['The code, the engine\'s results and the prediction ledger are kept in the public GitHub repository, so anyone can check them.', 'कोड, इंजन के नतीजे और भविष्यवाणी बही सार्वजनिक GitHub रिपॉज़िटरी में रखे हैं, ताकि कोई भी जाँच सके।', 'Code, engine ke results aur prediction ledger public GitHub repository mein rakhe hain, taaki koi bhi check kar sake.'],
  'hl.t6': ['What you do here stays in this browser unless you sign in to cloud accounts. There are no ads and no analytics. Your browser loads fonts from Google Fonts and crypto prices from Binance directly.', 'यहाँ आप जो करते हैं वह इसी ब्राउज़र में रहता है, जब तक आप क्लाउड खाते में साइन इन न करें। कोई विज्ञापन या एनालिटिक्स नहीं। आपका ब्राउज़र फ़ॉन्ट Google Fonts से और क्रिप्टो भाव सीधे Binance से लेता है।', 'Yahan aap jo karte ho wo isi browser mein rehta hai, jab tak aap cloud account mein sign in na karo. Koi ads ya analytics nahi. Aapka browser fonts Google Fonts se aur crypto prices seedhe Binance se leta hai.'],
  'hl.repo': ['Open the repository', 'रिपॉज़िटरी खोलें', 'Repository kholo'], 'hl.ledger': ['Prediction ledger', 'भविष्यवाणी बही', 'Prediction ledger'],
  'hl.ledgerTxt': ['{n} lines, hash chain {ok}, head {h}', '{n} पंक्तियाँ, हैश चेन {ok}, हेड {h}', '{n} lines, hash chain {ok}, head {h}'], 'hl.intact': ['intact', 'सही', 'intact'], 'hl.broken': ['BROKEN', 'टूटी', 'BROKEN'],
  'hl.versions': ['Versions', 'संस्करण', 'Versions'], 'hl.none': ['Not available', 'उपलब्ध नहीं', 'Available nahi']
});

const FEATURES = [
  ['Calculation spec (costs, fills, expected value) shared by the engine and this site', 'tested'],
  ['Data checks and quarantine', 'verified', 'qc'],
  ['Walk-forward evidence gate after costs', 'tested'],
  ['Time Machine block replays, priced after costs', 'tested'],
  ['Prediction ledger with a hash chain', 'verified', 'ledger'],
  ['Independent risk engine and AutoPilot practice book', 'tested'],
  ['AutoPilot running in the background', 'browser'],
  ['Cloud accounts (Supabase)', 'cloud'],
  ['A strategy with positive evidence after costs', 'none']
];

export function render(v) {
  let H = null, L = null;
  const get = f => fetch(dataUrl(f) + '?t=' + Date.now(), {cache: 'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null);
  Promise.all([get('health.json'), get('ledger.json')]).then(([h, l]) => { H = h; L = l; draw(); });
  const cloud = !!((window.TRADOMANIA_CONFIG || {}).supabaseUrl && (window.TRADOMANIA_CONFIG || {}).supabaseAnonKey);
  const repo = (() => { const m = location.hostname.match(/^([^.]+)\.github\.io$/); const p = location.pathname.split('/').filter(Boolean)[0]; return m ? `https://github.com/${m[1]}/${p || m[1] + '.github.io'}` : 'https://github.com/mayank1313khalsa-del/tradomania'; })();
  const tone = s => s === 'tested' || s === 'verified' ? 'em' : s === 'none' ? 'rd' : 'am';
  function draw() {
    const E = D.engine, age = E ? Date.now() - E.built_at * 1000 : null, st = nseStatus(new Date(), newestStockDay() || null);
    const live = feed.state === 'live' || feed.state === 'rest', runs = (H?.runs || []).slice(-12).reverse();
    const chainOk = L ? L.chain_ok !== false : E?.ledger?.chain_ok !== false;
    const lines = L?.lines ?? E?.ledger?.lines ?? 0, qcRan = !!E?.desks?.data?.qc;
    const feat = FEATURES.map(([txt, s, k]) => [txt, s === 'verified' ? ((k === 'ledger' ? chainOk && lines > 0 : qcRan) ? 'verified' : 'tested') : s === 'cloud' ? (cloud ? 'tested' : 'config') : s]);
    v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('hl.title'))}</h1><p>${esc(t('hl.sub'))}</p></div></div>
      <div class="card section"><h3>${icon('clock')} ${esc(t('hl.fresh'))}</h3><div class="tiles">
        <div class="tile"><div class="small muted">${esc(t('hl.engine'))}</div><div class="v">${age != null ? esc(ago(age, t)) : esc(t('hl.none'))}</div><div class="small faint">${esc(E?.built_ist || '')}</div></div>
        <div class="tile"><div class="small muted">${esc(t('hl.nse'))}</div><div class="v"><span class="dot ${st.open ? 'on' : ''}"></span> ${esc(t(st.open ? 'status.nseOpen' : 'status.nseClosed'))}</div><div class="small faint">${esc(education() ? t('hl.nseEdu', {d: education().cutoff}) : t('hl.nseTxt', {d: newestStockDay() || '–'}))}</div></div>
        <div class="tile"><div class="small muted">${esc(t('hl.crypto'))}</div><div class="v"><span class="dot ${live ? 'cy' : ''}"></span> ${esc(t(live ? 'hl.cryptoLive' : 'hl.cryptoSnap'))}</div></div></div></div>
      <div class="card section"><h3>${icon('engine')} ${esc(t('hl.runs'))}</h3><p class="small faint">${esc(t('hl.runsTxt'))}</p>${runs.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>${esc(t('hl.c.at'))}</th><th class="r">${esc(t('hl.c.took'))}</th><th class="r">${esc(t('hl.c.gap'))}</th><th class="r">${esc(t('hl.c.sym'))}</th><th class="r">${esc(t('hl.c.q'))}</th><th class="r">${esc(t('hl.c.fail'))}</th><th>${esc(t('hl.c.chain'))}</th></tr></thead><tbody>${runs.map(r => `<tr><td class="small">${esc(fmtIST(new Date(r.at * 1000), {date: true}))} IST</td><td class="r num">${r.seconds != null ? Math.round(r.seconds) + ' s' : '–'}</td><td class="r num">${r.gap_min != null ? Math.round(r.gap_min) + ' min' : '–'}</td><td class="r num">${num(r.symbols)}</td><td class="r num ${r.quarantined ? 'dn' : ''}">${r.quarantined}</td><td class="r num ${r.yahoo_fail + r.binance_fail ? 'warn' : ''}">${(r.yahoo_fail || 0) + (r.binance_fail || 0)}${r.fallback ? ` · ${r.fallback} backup` : ''}</td><td><span class="tag ${r.chain_ok === false ? 'rd' : 'em'}">${esc(t(r.chain_ok === false ? 'hl.broken' : 'hl.intact'))}</span></td></tr>`).join('')}</tbody></table></div>` : `<p class="small muted">${esc(t('hl.none'))}</p>`}
        ${H ? `<p class="small faint" style="margin:8px 0 0">${esc(H.scheduler || '')}${H.median_gap_min != null ? `; median gap ${Math.round(H.median_gap_min)} min, longest ${Math.round(H.max_gap_min)} min` : ''}</p>` : ''}</div>
      <div class="grid g2 section">
        <div class="card"><h3>${icon('cloud')} ${esc(t('hl.bg'))}</h3><ul class="list small" style="margin:0;padding-left:18px"><li>${esc(t('hl.bg1'))}</li><li>${esc(t('hl.bg2'))}</li><li>${esc(t('hl.bg3'))}</li><li>${esc(t(cloud ? 'hl.cloudOn' : 'hl.cloudOff'))}</li></ul></div>
        <div class="card"><h3>${icon('book')} ${esc(t('hl.ledger'))}</h3><p class="small">${esc(t('hl.ledgerTxt', {n: num(L?.lines ?? E?.ledger?.lines ?? 0), ok: t(chainOk ? 'hl.intact' : 'hl.broken'), h: String(L?.head || E?.ledger?.head || '').slice(0, 12) || '–'}))}</p><p class="small faint" style="margin:0">${esc(L?.note || '')}</p>
          <h4 style="margin-top:14px">${esc(t('hl.versions'))}</h4><p class="small num" style="margin:0">site 3.0, ${esc(Object.entries(H?.versions || E?.version || {}).map(([k, x]) => `${k} ${x}`).join(', '))}</p></div>
      </div>
      <div class="card section"><h3>${icon('check')} ${esc(t('hl.ver'))}</h3><p class="small muted">${esc(t('hl.verTxt'))}</p><div class="tablewrap"><table class="t"><tbody>${feat.map(([txt, s]) => `<tr><td>${esc(txt)}</td><td class="r"><span class="tag ${tone(s)}">${esc(t('hl.st.' + (s === 'config' ? 'config' : s)))}</span></td></tr>`).join('')}</tbody></table></div></div>
      <div class="card section accent-em"><h3>${icon('shield')} ${esc(t('hl.trust'))}</h3><ul class="list" style="margin:0;padding-left:18px">${['t1', 't2', 't3', 't4', 't5', 't6'].map(k => `<li>${esc(t('hl.' + k))}</li>`).join('')}</ul>
        <p style="margin:12px 0 0"><a class="btn sm ghost" href="${esc(repo)}" target="_blank" rel="noopener noreferrer">${icon('book')}${esc(t('hl.repo'))}</a> <a class="btn sm ghost" href="#/lab">${icon('lab')}${esc(t('nav.lab'))}</a></p></div>`;
  }
  const offs = [on('data', draw), on('feed', draw)];
  draw();
  return () => offs.forEach(f => f());
}
