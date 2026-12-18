// Market clocks: NSE in IST (UTC+5:30, no daylight saving) and crypto in UTC (24/7).
// Pure functions of a Date, so tests can pin any moment.

// NSE equity-segment trading holidays. 2026 is from NSE's circular (the same list as
// trader-*/market.py). NSE had not published its 2027 circular when this was written
// (18 Dec 2026), so 2027 holds only the dates the tentative lists agree on, flagged.
export const NSE_HOLIDAYS = {
  '2026-01-26': 'Republic Day', '2026-03-03': 'Holi', '2026-03-26': 'Shri Ram Navami', '2026-03-31': 'Shri Mahavir Jayanti',
  '2026-04-03': 'Good Friday', '2026-04-14': 'Dr. Baba Saheb Ambedkar Jayanti', '2026-05-01': 'Maharashtra Day', '2026-05-28': 'Bakri Id',
  '2026-06-26': 'Muharram', '2026-09-14': 'Ganesh Chaturthi', '2026-10-02': 'Mahatma Gandhi Jayanti', '2026-10-20': 'Dussehra',
  '2026-11-10': 'Diwali Balipratipada', '2026-11-24': 'Prakash Gurpurb Sri Guru Nanak Dev', '2026-12-25': 'Christmas'
};
export const NSE_HOLIDAYS_TENTATIVE = {
  '2027-01-26': 'Republic Day', '2027-03-26': 'Good Friday', '2027-04-14': 'Dr. Baba Saheb Ambedkar Jayanti',
  '2027-05-01': 'Maharashtra Day', '2027-10-29': 'Diwali Laxmi Pujan (tentative)', '2027-12-25': 'Christmas'
};
export const NSE = {open: 555, close: 930, squareOff: 920}; // minutes after midnight IST: 9:15, 15:30, 15:20
const IST_MS = 330 * 60000;

export function istParts(now = new Date()) {
  const t = new Date(now.getTime() + IST_MS);
  const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
  return {y, m, d, wd: t.getUTCDay(), min: t.getUTCHours() * 60 + t.getUTCMinutes() + t.getUTCSeconds() / 60,
          key: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`};
}
export function utcParts(now = new Date()) {
  const y = now.getUTCFullYear(), m = now.getUTCMonth() + 1, d = now.getUTCDate();
  return {y, m, d, wd: now.getUTCDay(), min: now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60,
          key: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`};
}
// a Date for a given IST calendar day and minute
export function istDate(key, min) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) + min * 60000 - IST_MS);
}
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
export function nseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (wd === 0 || wd === 6) return {trading: false, reason: 'weekend'};
  if (NSE_HOLIDAYS[key]) return {trading: false, reason: 'holiday', name: NSE_HOLIDAYS[key]};
  if (NSE_HOLIDAYS_TENTATIVE[key]) return {trading: false, reason: 'holiday', name: NSE_HOLIDAYS_TENTATIVE[key], tentative: true};
  return {trading: true, calendarKnown: y <= 2026};
}
export function nextNseOpen(now = new Date()) {
  const p = istParts(now);
  let key = p.key;
  if (nseDay(key).trading && p.min < NSE.open) return istDate(key, NSE.open);
  for (let i = 1; i < 15; i++) { key = addDays(p.key, i); if (nseDay(key).trading) return istDate(key, NSE.open); }
  return null;
}
/** NSE status at a moment. dataDay: the IST date of the newest stock bar we hold (optional),
    used to catch a closure the calendar does not know about (an unlisted holiday, a 2027 date). */
export function nseStatus(now = new Date(), dataDay = null) {
  const p = istParts(now), day = nseDay(p.key);
  const base = {market: 'india', tz: 'IST', now, key: p.key, min: p.min, nextOpen: nextNseOpen(now)};
  if (!day.trading) return {...base, open: false, phase: day.reason, holiday: day.name || null, tentative: !!day.tentative};
  if (p.min < NSE.open) return {...base, open: false, phase: p.min >= 540 ? 'preopen' : 'before', opensAt: istDate(p.key, NSE.open)};
  if (p.min >= NSE.close) return {...base, open: false, phase: 'after'};
  // 30 minutes into a calendar trading day with no bar from today: treat as closed, say why
  if (dataDay && dataDay !== p.key && p.min >= NSE.open + 30) return {...base, open: false, phase: 'nodata', suspect: true};
  return {...base, open: true, phase: 'open', closesAt: istDate(p.key, NSE.close), squareOffAt: istDate(p.key, NSE.squareOff), calendarKnown: day.calendarKnown};
}
export function cryptoStatus(now = new Date()) {
  const p = utcParts(now);
  return {market: 'crypto', tz: 'UTC', open: true, phase: 'open', key: p.key, min: p.min, now};
}
export const statusFor = (market, now, dataDay) => market === 'india' ? nseStatus(now, dataDay) : market === 'crypto' ? cryptoStatus(now) : {market, open: true, phase: 'open', now};

export function fmtIST(d, opts = {}) {
  if (!d) return '–';
  return new Intl.DateTimeFormat('en-IN', {timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', ...(opts.date ? {weekday: 'short', day: 'numeric', month: 'short'} : {}), ...(opts.sec ? {second: '2-digit'} : {})}).format(d);
}
export function fmtUTC(d, opts = {}) {
  if (!d) return '–';
  return new Intl.DateTimeFormat('en-GB', {timeZone: 'UTC', hour: '2-digit', minute: '2-digit', ...(opts.date ? {day: 'numeric', month: 'short'} : {})}).format(d) + ' UTC';
}
export function fmtDateIST(d) {
  return new Intl.DateTimeFormat('en-IN', {timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}).format(d);
}
export const dayKeyIST = ms => istParts(new Date(ms)).key;
