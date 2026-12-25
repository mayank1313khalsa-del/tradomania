// Cloud accounts (optional). Off unless config.js names a Supabase project (see docs/BACKEND.md).
// Signed-in visitors keep their India and crypto practice accounts on the server: every order is
// checked by the server's copy of the paper engine at the server's own prices, and resting orders are
// checked every minute by the price worker, even when no page is open. Demo practice, settings and
// lessons stay in this browser. Sign-in is by email (Supabase Auth): a one-time code, or the link in
// the same email. The page holds only the project URL and its public anon key; row-level security lets
// a visitor read only their own rows, and nothing in the browser can write a balance.
import {t, add} from './i18n.js';
import {store, on, emit, withLock} from './store.js';
import {esc, ago} from './util.js';
import * as PC from './paperctl.js';

add({
  'cl.intro': ['Sign in with your email to keep your India and crypto practice accounts on every device. The server checks your orders at its own prices, every minute, even when this page is closed. No password, no broker, no real money.', 'अपने ईमेल से साइन-इन करें और अपने भारत व क्रिप्टो अभ्यास खाते हर डिवाइस पर रखें। सर्वर आपके ऑर्डर अपनी कीमतों पर हर मिनट जाँचता है, तब भी जब यह पेज बंद हो। कोई पासवर्ड नहीं, कोई ब्रोकर नहीं, कोई असली पैसा नहीं।', 'Apne email se sign in karein aur apne India aur crypto practice accounts har device pe rakhein. Server aapke orders apne prices pe har minute check karta hai, tab bhi jab yeh page band ho. Na password, na broker, na asli paisa.'],
  'cl.email': ['Email', 'ईमेल', 'Email'],
  'cl.send': ['Email me a sign-in code', 'मुझे साइन-इन कोड ईमेल करें', 'Mujhe sign-in code email karein'],
  'cl.sent': ['We sent an email to {e}. Type the code from it here, or open its link on this device.', 'हमने {e} पर ईमेल भेजा है। उसमें दिया कोड यहाँ लिखें, या उसका लिंक इसी डिवाइस पर खोलें।', 'Humne {e} pe email bheja hai. Usmein diya code yahan likhein, ya uska link isi device pe kholein.'],
  'cl.code': ['Code from the email', 'ईमेल वाला कोड', 'Email wala code'],
  'cl.verify': ['Sign in', 'साइन-इन करें', 'Sign in karein'],
  'cl.again': ['Use another email', 'दूसरा ईमेल', 'Doosra email'],
  'cl.badEmail': ['Enter a valid email address.', 'सही ईमेल पता लिखें।', 'Sahi email address likhein.'],
  'cl.badCode': ['That code did not work. Check it, or ask for a new one.', 'यह कोड काम नहीं किया। जाँचें, या नया कोड माँगें।', 'Yeh code kaam nahi kiya. Check karein, ya naya code maangein.'],
  'cl.signedIn': ['Signed in as {e}', '{e} के रूप में साइन-इन', '{e} ke roop mein signed in'],
  'cl.on': ['Your India and crypto practice accounts are saved on the server, and their open orders are checked every minute even when no page is open. Demo practice stays in this browser. This browser\'s guest accounts are kept separately and come back when you sign out.', 'आपके भारत और क्रिप्टो अभ्यास खाते सर्वर पर सुरक्षित हैं, और उनके खुले ऑर्डर हर मिनट जाँचे जाते हैं, चाहे कोई पेज खुला न हो। डेमो अभ्यास इसी ब्राउज़र में रहता है। इस ब्राउज़र के गेस्ट खाते अलग रखे हैं और साइन-आउट करने पर लौट आते हैं।', 'Aapke India aur crypto practice accounts server pe saved hain, aur unke open orders har minute check hote hain, chahe koi page khula na ho. Demo practice isi browser mein rehta hai. Is browser ke guest accounts alag rakhe hain aur sign out karne pe wapas aa jaate hain.'],
  'cl.fresh': ['Cloud accounts start fresh with your starting amounts. Balances are never copied up from a browser, so nobody can give themselves practice money.', 'क्लाउड खाते आपकी शुरुआती राशि से नए सिरे से शुरू होते हैं। ब्राउज़र से बैलेंस कभी कॉपी नहीं होता, ताकि कोई ख़ुद को अभ्यास पैसा न दे सके।', 'Cloud accounts aapki starting amount se fresh shuru hote hain. Browser se balance kabhi copy nahi hota, taaki koi khud ko practice paisa na de sake.'],
  'cl.out': ['Sign out', 'साइन-आउट', 'Sign out'],
  'cl.checked': ['Checked with the server {t}', 'सर्वर से जाँच {t}', 'Server se check {t}'],
  'cl.err': ['Could not reach the sign-in service: {e}', 'साइन-इन सेवा तक नहीं पहुँच सके: {e}', 'Sign-in service tak nahi pahunch paaye: {e}'],
  'cl.linkErr': ['The sign-in link did not work ({e}). Ask for a new code below.', 'साइन-इन लिंक काम नहीं किया ({e})। नीचे नया कोड माँगें।', 'Sign-in link kaam nahi kiya ({e}). Neeche naya code maangein.'],
  'cl.expired': ['You were signed out because the sign-in expired. Your cloud accounts are safe on the server: sign in again to see them.', 'साइन-इन की अवधि ख़त्म होने से आप साइन-आउट हो गए। आपके क्लाउड खाते सर्वर पर सुरक्षित हैं: उन्हें देखने के लिए फिर साइन-इन करें।', 'Sign-in expire hone se aap sign out ho gaye. Aapke cloud accounts server pe safe hain: unhe dekhne ke liye phir sign in karein.'],
  'cl.setup': ['The cloud accounts could not be opened: {e}', 'क्लाउड खाते नहीं खुल सके: {e}', 'Cloud accounts nahi khul sake: {e}'],
  'pe.network': ['No answer from the server. Check your connection. If it did go through, it will show here shortly, and sending the same order again will not place it twice.', 'सर्वर से जवाब नहीं आया। कनेक्शन जाँचें। अगर ऑर्डर पहुँच गया था तो जल्द यहाँ दिखेगा, और वही ऑर्डर दोबारा भेजने पर वह दो बार नहीं लगेगा।', 'Server se jawab nahi aaya. Connection check karein. Agar order pahunch gaya tha to jaldi yahan dikhega, aur wahi order dobara bhejne pe woh do baar nahi lagega.'],
  'pe.signIn': ['Your sign-in has expired. Sign in again in Settings.', 'आपका साइन-इन ख़त्म हो गया। सेटिंग्स में फिर साइन-इन करें।', 'Aapka sign-in expire ho gaya. Settings mein phir sign in karein.'],
  'pe.busy': ['The account was changing at the same moment. Try again.', 'उसी समय खाते में बदलाव हो रहा था। फिर कोशिश करें।', 'Usi waqt account mein badlav ho raha tha. Phir try karein.'],
  'pe.server': ['The server had a problem. Refresh the page to see the latest state of your account.', 'सर्वर में समस्या आई। खाते की ताज़ा स्थिति देखने के लिए पेज रिफ़्रेश करें।', 'Server mein problem aayi. Account ki latest state dekhne ke liye page refresh karein.'],
  'pe.noAccount': ['Your cloud account is not set up yet. Open Settings and sign in again.', 'आपका क्लाउड खाता अभी तैयार नहीं है। सेटिंग्स खोलकर फिर साइन-इन करें।', 'Aapka cloud account abhi ready nahi hai. Settings khol ke phir sign in karein.'],
  'pe.tooBig': ['That request is too large.', 'यह अनुरोध बहुत बड़ा है।', 'Yeh request bahut badi hai.'],
  'pe.request': ['The server did not understand that request.', 'सर्वर यह अनुरोध नहीं समझ सका।', 'Server yeh request samajh nahi saka.'],
  'pe.cloud': ['This account is on the server; refresh the page.', 'यह खाता सर्वर पर है; पेज रिफ़्रेश करें।', 'Yeh account server pe hai; page refresh karein.']
});

const cfg = window.TRADOMANIA_CONFIG || {};
const BASE = String(cfg.supabaseUrl || '').replace(/\/+$/, ''), ANON = String(cfg.supabaseAnonKey || '');
const REGION = /^[a-z]{2}-[a-z]+-\d$/.test(cfg.functionsRegion || '') ? cfg.functionsRegion : '';
const SKEY = 'cloudSession', MARKETS = ['india', 'crypto'];
const state = {phase: 'off', email: '', error: '', notice: '', checked: 0, versions: {}, timer: null, auditSince: null};
const listeners = new Set();
const changed = () => { for (const f of listeners) try { f(); } catch (e) { console.error(e); } };

// ---------------------------------------------------------------- auth (Supabase Auth REST API)
const session = () => store.get(SKEY, null);
const saveSession = s => { if (s) store.set(SKEY, s); else store.del(SKEY); };
function fromTokens(d) {
  if (!d || !d.access_token || !d.refresh_token) return null;
  const exp = +d.expires_at || Math.floor(Date.now() / 1000) + (+d.expires_in || 3600);
  return {access_token: d.access_token, refresh_token: d.refresh_token, expires_at: exp, user: d.user ? {id: d.user.id, email: d.user.email} : null};
}
async function api(path, {method = 'GET', body, token, headers = {}} = {}) {
  const h = {apikey: ANON, 'Content-Type': 'application/json', ...headers};
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE + path, {method, headers: h, body: body === undefined ? undefined : JSON.stringify(body)});
  let data = null; try { data = await res.json(); } catch (e) { /* empty body */ }
  return {ok: res.ok, status: res.status, data};
}
const errOf = r => String(r.data?.msg || r.data?.error_description || r.data?.message || r.data?.error || ('HTTP ' + r.status));

/** A valid access token, refreshing it when it is about to expire, or when the server refused it
    (stale = the token it refused). One tab refreshes at a time; the others use its result. */
async function token(stale = null) {
  let s = session(); if (!s) return null;
  const fresh = x => x.expires_at - 60 > Date.now() / 1000 && x.access_token !== stale;
  if (fresh(s)) return s.access_token;
  return withLock('cloud-auth', async () => {
    s = session(); if (!s) return null;
    if (fresh(s)) return s.access_token;   // another tab refreshed it
    const r = await api('/auth/v1/token?grant_type=refresh_token', {method: 'POST', body: {refresh_token: s.refresh_token}});
    if (r.ok && r.data?.access_token) { const n = fromTokens(r.data); n.user = n.user || s.user; saveSession(n); return n.access_token; }
    if (r.status >= 400 && r.status < 500) { saveSession(null); state.notice = t('cl.expired'); stopCloud(); state.phase = 'off'; changed(); return null; }
    return s.access_token;   // the auth service did not answer: try the old token
  });
}
/** A request with the visitor's token; refused once, it refreshes the token and tries again. */
async function authed(path, opts = {}) {
  let tok = await token();
  if (!tok) return {ok: false, status: 401, data: {error: 'signIn'}};
  let r = await api(path, {...opts, token: tok});
  if (r.status === 401) { tok = await token(tok); if (tok) r = await api(path, {...opts, token: tok}); }
  return r;
}

export async function sendCode(email) {
  const r = await api('/auth/v1/otp?redirect_to=' + encodeURIComponent(location.origin + location.pathname), {method: 'POST', body: {email, create_user: true}});
  if (!r.ok) throw new Error(errOf(r));
}
export async function verifyCode(email, code) {
  const r = await api('/auth/v1/verify', {method: 'POST', body: {type: 'email', email, token: code}});
  const s = r.ok ? fromTokens(r.data) : null;
  if (!s) throw new Error(r.ok ? 'no session' : errOf(r));
  saveSession(s);
  await startCloud();
}
export async function signOut() {
  const s = session();
  stopCloud(); saveSession(null);
  if (s) { try { await api('/auth/v1/logout', {method: 'POST', token: s.access_token}); } catch (e) { /* signed out here either way */ } }
  state.phase = 'off'; changed();
}

/** A sign-in link from the email lands here with the tokens (or an error) in the address; main.js
    moved them out of the address bar before the router ran. */
async function fromLink() {
  let h = ''; try { h = sessionStorage.getItem('t2:authHash') || ''; sessionStorage.removeItem('t2:authHash'); } catch (e) { return; }
  if (!h) return;
  const p = new URLSearchParams(h);
  if (p.get('error') || p.get('error_description')) { state.error = t('cl.linkErr', {e: p.get('error_description') || p.get('error')}); return; }
  const s = fromTokens({access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: p.get('expires_at'), expires_in: p.get('expires_in')});
  if (!s) return;
  const u = await api('/auth/v1/user', {token: s.access_token});
  if (!u.ok) { state.error = t('cl.linkErr', {e: errOf(u)}); return; }
  s.user = {id: u.data.id, email: u.data.email};
  saveSession(s);
}

// ---------------------------------------------------------------- the paper accounts on the server
async function call(market, op, args) {
  const r = await authed('/functions/v1/paper' + (REGION ? '?forceFunctionRegion=' + REGION : ''), {method: 'POST', body: {market, op, args}});
  if (r.status === 401) return {error: 'signIn'};
  if (r.status === 429) return {error: 'rateLimit'};
  if (r.status === 409) return {error: 'busy'};
  if (!r.ok) return {error: r.data?.error || 'server'};
  if (r.data?.version) state.versions[market] = r.data.version;
  state.checked = Date.now();
  return r.data;
}
/** An open question for the help bot, answered on the server: {say, show} or {error}. */
export async function askHelp(q) {
  const r = await authed('/functions/v1/help' + (REGION ? '?forceFunctionRegion=' + REGION : ''), {method: 'POST', body: q});
  return r.ok ? r.data : {error: r.status === 401 ? 'signIn' : r.status === 429 ? 'rateLimit' : r.data?.error || 'server'};
}
async function rows(select) {
  const r = await authed('/rest/v1/paper_accounts?select=' + select);
  if (!r.ok) throw new Error(errOf(r));
  return r.data || [];
}
/** Open the cloud accounts: read them, create any that do not exist yet, and hand them to the paper controller. */
async function startCloud() {
  const s = session(); if (!s) { state.phase = 'off'; return; }
  state.phase = 'loading'; state.email = s.user?.email || ''; changed();
  try {
    const docs = {};
    for (const r of await rows('market,doc,version')) if (MARKETS.includes(r.market)) { docs[r.market] = r.doc; state.versions[r.market] = +r.version; }
    for (const m of MARKETS) if (!docs[m]) {
      const r = await call(m, 'open', {start: PC.account(m)?.start});
      if (!r.acc) throw new Error(r.error || 'open failed');
      docs[m] = r.acc;
    }
    PC.useCloud({call}, docs);
    state.phase = 'on'; state.error = ''; state.checked = Date.now(); state.auditSince = new Date().toISOString();
    clearInterval(state.timer); state.timer = setInterval(poll, 30000);
  } catch (e) {
    if (!session()) state.phase = 'off';   // the sign-in had expired: the card says so
    else { state.phase = 'error'; state.error = t('cl.setup', {e: String(e.message || e)}); }
  }
  changed();
}
function stopCloud() { clearInterval(state.timer); state.timer = null; if (PC.isCloud('india') || PC.isCloud('crypto')) PC.leaveCloud(); state.versions = {}; }

/** While a page is open: pick up what the price worker did (fills, expiries, square-offs). Reads only
    the version numbers unless one moved, then that account and the worker's events since last time. */
async function poll() {
  if (document.hidden || state.phase !== 'on') return;
  try {
    const moved = (await rows('market,version')).filter(r => MARKETS.includes(r.market) && +r.version > (state.versions[r.market] || 0)).map(r => r.market);
    state.checked = Date.now();
    if (!moved.length) { changed(); return; }
    for (const r of await rows('market,doc,version&market=in.(' + moved.join(',') + ')')) { state.versions[r.market] = +r.version; PC.setCloudDoc(r.market, r.doc); }
    const a = await authed('/rest/v1/paper_audit?select=market,result,created_at&by_worker=eq.true&created_at=gt.' + encodeURIComponent(state.auditSince) + '&order=created_at.asc&limit=50');
    if (a.ok) for (const x of a.data || []) { state.auditSince = x.created_at; if (x.result?.events?.length) emit('paper:events', {market: x.market, events: x.result.events, settled: true}); }
    changed();
  } catch (e) { /* the next poll tries again */ }
}

/** Called once by main.js when the site has a Supabase project. */
export async function boot() {
  if (!BASE || !ANON) return;
  await fromLink();
  if (session()) await startCloud();
  addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  on(SKEY, v => { if (!v && state.phase === 'on') { stopCloud(); state.phase = 'off'; changed(); } else if (v && state.phase !== 'on' && state.phase !== 'loading') startCloud(); });   // other tabs
  changed();
}

// ---------------------------------------------------------------- the Settings card
export function renderAccount(el) {
  if (!el) return;
  let step = 'email', email = '', busy = false, msg = '';
  const draw = () => {
    if (!el.isConnected) { listeners.delete(draw); return; }
    const s = session();
    const top = (state.error ? `<p class="small dn">${esc(state.error)}</p>` : '') + (state.notice ? `<p class="small warn">${esc(state.notice)}</p>` : '');
    if (s && state.phase === 'error') {   // signed in, but the accounts could not be opened (for example, the tables are missing)
      el.innerHTML = `${top}<p><b>${esc(t('cl.signedIn', {e: s.user?.email || '?'}))}</b></p>
        <div class="row between" style="margin-top:10px"><button class="btn ghost" id="clout">${esc(t('cl.out'))}</button><button class="btn" id="clretry">${esc(t('c.retry'))}</button></div>`;
      el.querySelector('#clout').addEventListener('click', () => signOut());
      el.querySelector('#clretry').addEventListener('click', () => startCloud());
      return;
    }
    if (s && (state.phase === 'on' || state.phase === 'loading')) {
      el.innerHTML = `${top}<p><b>${esc(t('cl.signedIn', {e: s.user?.email || state.email || '?'}))}</b></p>
        <p class="small muted">${esc(t('cl.on'))}</p>
        ${state.checked ? `<p class="small faint">${esc(t('cl.checked', {t: ago(Date.now() - state.checked, t)}))}</p>` : ''}
        <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" id="clout">${esc(t('cl.out'))}</button></div>`;
      el.querySelector('#clout').addEventListener('click', async () => { await signOut(); });
      return;
    }
    el.innerHTML = `${top}<p class="small muted">${esc(t('cl.intro'))}</p>
      ${step === 'email' ? `<label class="field">${esc(t('cl.email'))}<input class="input" id="clemail" type="email" autocomplete="email" maxlength="200" value="${esc(email)}"></label>
        <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" id="clsend" ${busy ? 'disabled' : ''}>${esc(t('cl.send'))}</button></div>`
      : `<p class="small">${esc(t('cl.sent', {e: email}))}</p>
        <label class="field">${esc(t('cl.code'))}<input class="input num" id="clcode" inputmode="numeric" autocomplete="one-time-code" maxlength="10"></label>
        <div class="row between" style="margin-top:10px"><button class="btn ghost" id="clback">${esc(t('cl.again'))}</button><button class="btn primary" id="clverify" ${busy ? 'disabled' : ''}>${esc(t('cl.verify'))}</button></div>`}
      <p class="small faint" style="margin-top:8px">${esc(t('cl.fresh'))}</p><div id="clmsg" class="small dn" role="alert">${esc(msg)}</div>`;
    const go = async (fn) => { busy = true; msg = ''; draw(); try { await fn(); } catch (e) { msg = String(e.message || e); } busy = false; draw(); };
    el.querySelector('#clsend')?.addEventListener('click', () => {
      email = el.querySelector('#clemail').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg = t('cl.badEmail'); draw(); return; }
      go(async () => { try { await sendCode(email); } catch (e) { throw new Error(t('cl.err', {e: e.message})); } step = 'code'; state.error = ''; state.notice = ''; });
    });
    el.querySelector('#clback')?.addEventListener('click', () => { step = 'email'; msg = ''; draw(); });
    el.querySelector('#clverify')?.addEventListener('click', () => {
      const code = el.querySelector('#clcode').value.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(code)) { msg = t('cl.badCode'); draw(); return; }
      go(async () => { try { await verifyCode(email, code); } catch (e) { throw new Error(t('cl.badCode') + ' (' + e.message + ')'); } });
    });
  };
  listeners.add(draw);
  draw();
}
