// The ask bar: questions in three languages reach the right answer, amounts and dates are read correctly, and no
// text can make it throw or give advice.
import {Suite, rng} from '../lib.js';
import {read, amount, years, when, names, monthlyFor, complete} from '../../site/js/core/ask.js';

const dates = []; for (let y = 2012, m = 10; y < 2026 || m <= 10; m === 12 ? (y++, m = 1) : m++) dates.push(`${y}-${String(m).padStart(2, '0')}-28`);
const mk = l => ({dates, syms: l.map(([sym, name]) => ({sym, name, sector: 'X', o: dates.map(() => 1), c: dates.map(() => 1)}))});
const panels = {india: mk([['TITAN', 'Titan'], ['TCS', 'TCS'], ['INFY', 'Infosys'], ['RELIANCE', 'Reliance Industries'], ['SBIN', 'State Bank of India'], ['CIPLA', 'Cipla'], ['HDFCBANK', 'HDFC Bank'], ['HDFCLIFE', 'HDFC Life'], ['BEL', 'Bharat Electronics'], ['TATASTEEL', 'Tata Steel'], ['TMPV', 'Tata Motors PV'], ['M&M', 'Mahindra & Mahindra'], ['ITC', 'ITC'], ['LT', 'Larsen & Toubro']]), crypto: mk([['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['LINK', 'Chainlink'], ['DOT', 'Polkadot']])};
const Q = [
  ['What if I had put ₹10,000 in Titan in 2015?', {kind: 'whatif', sym: 'TITAN', amount: 10000, from: '2015-01'}], ['1 lakh in TCS 5 years ago', {kind: 'whatif', sym: 'TCS', amount: 1e5, from: '2021-10'}],
  ['agar maine 50 hazaar Reliance mein 2018 mein lagaye hote', {kind: 'whatif', sym: 'RELIANCE', amount: 50000, from: '2018-01'}], ['टाइटन में 10000 रुपये 2016 में लगाए होते', {kind: 'whatif', sym: 'TITAN', amount: 10000, from: '2016-01'}],
  ['bitcoin 1000 usd since march 2020', {kind: 'whatif', sym: 'BTC', amount: 1000, from: '2020-03'}], ['₹2.5 lakh in nifty 10 years back', {kind: 'whatif', sym: 'INDEX', amount: 250000, from: '2016-10'}],
  ['SIP of 5000 in Nifty for 10 years', {kind: 'sip', sym: 'INDEX', amount: 5000}], ['har mahine 2000 HDFC bank mein', {kind: 'sip', sym: 'HDFCBANK', amount: 2000}], ['start a sip', {kind: 'sip', amount: 5000}],
  ['TCS vs Infosys', {kind: 'compare', n: 2}], ['compare titan, itc and reliance', {kind: 'compare', n: 3}], ['titan ya nifty', {kind: 'compare', n: 2}], ['how far did SBI fall', {kind: 'crash', sym: 'SBIN'}], ['worst drop of bitcoin', {kind: 'crash', sym: 'BTC'}], ['what happened in the covid crash', {kind: 'crash2020'}],
  ['best stocks of the last 3 years', {kind: 'list', dir: 1}], ['which stocks fell the most', {kind: 'list', dir: -1}], ['sabse zyada badhne wala stock', {kind: 'list', dir: 1}], ['best crypto coin in 5 years', {kind: 'list', dir: 1, market: 'crypto'}],
  ['tell me about Cipla', {kind: 'about', sym: 'CIPLA'}], ['should I buy Reliance now?', {kind: 'about', sym: 'RELIANCE', advice: true}], ['kya main tcs kharidu', {kind: 'about', sym: 'TCS', advice: true}], ['price of titan today', {kind: 'about', sym: 'TITAN', now: true}], ['which stock should I buy', {kind: 'advice'}],
  ['what is a stop loss', {kind: 'term', term: 'stopLoss'}], ['rsi matlab', {kind: 'term', term: 'rsi'}], ['drawdown kya hota hai', {kind: 'term', term: 'drawdown'}], ['what is sip', {kind: 'sip'}], ['how much per month to get 1 crore in 15 years', {kind: 'goal', amount: 1e7, years: 15}], ['crorepati kaise bane', {kind: 'goal', amount: 1e7}],
  ['is the market open', {kind: 'open'}], ['next holiday', {kind: 'open'}], ['kal bazaar band hai?', {kind: 'open'}], ['is this real money', {kind: 'safe'}], ['are you sebi registered', {kind: 'safe'}], ['guaranteed profit', {kind: 'safe'}], ['make a bot that buys the 5 strongest stocks', {kind: 'bot'}], ['ek bot banao jo gire hue stock kharide', {kind: 'bot'}], ['does the bot work', {kind: 'botinfo'}],
  ['open the map', {kind: 'nav', to: 'map'}], ['how do i start', {kind: 'start'}], ['kaise shuru karu', {kind: 'start'}], ['is this free', {kind: 'plans'}], ['asdf qwer', {kind: 'unknown'}], ['', {kind: 'none'}], ['tata motors since 2020', {kind: 'whatif', sym: 'TMPV', from: '2020-01'}], ['M&M', {kind: 'about', sym: 'M&M'}], ['l&t worst fall', {kind: 'crash', sym: 'LT'}]
];
export async function run({n = 4000, seed = 61} = {}) {
  const S = new Suite('Ask bar: questions reach the right answer, in three languages', seed), R = rng(seed);
  for (const [q, w] of Q) {
    S.case(); const a = read(q, panels);
    S.check(a.kind === w.kind, `"${q}" is understood as ${w.kind}`, a);
    if (w.sym) S.check(a.who?.sym === w.sym, `"${q}" is about ${w.sym}`, a); if (w.amount) S.check(a.amount === w.amount, `"${q}" is ${w.amount}`, a);
    if (w.from) S.check(dates[a.at]?.startsWith(w.from), `"${q}" starts in ${w.from}`, {got: dates[a.at], a}); if (w.n) S.check(a.who?.length === w.n, `"${q}" names ${w.n}`, a);
    for (const k of ['dir', 'term', 'to', 'years', 'market', 'advice', 'now']) if (w[k] !== undefined) S.check(a[k] === w[k], `"${q}" has ${k}`, a);
  }
  for (const [q, v] of [['10k', 1e4], ['1.5 lakh', 150000], ['₹ 5,000', 5000], ['das hazaar', 1e4], ['2 crore', 2e7], ['in 2015', null], ['5 years', null], ['१०,००० रुपये', 10000], ['दस हज़ार', 1e4], ['500', 500],
    // "saal" (year) ends in "a" and "l": it is never "a lakh"
    ['10000 lagaye hote tcs me 5 saal pehle', 10000], ['10 saal pehle 50000 lagata', 50000], ['5 saal', null], ['mera 2500 titan me 3 saal pehle', 2500], ['a lakh', 1e5], ['rs10k', 1e4], ['ek lakh 5 saal pehle', 1e5], ['5000 रुपये 10 साल पहले', 5000]]) { S.case(); S.check(amount(q) === v, `amount in "${q}"`, amount(q)); }
  S.check(years('10 years') === 10 && years('das saal') === 10 && years('6 months') === .5 && years('hello') === null, 'lengths of time');
  S.check(names('hdfc life and hdfc bank', panels).map(x => x.sym).join() === 'HDFCLIFE,HDFCBANK', 'longer names win'); S.check(!names('i want a label for my belt', panels).length, 'BEL is not found inside belt');
  S.check(read('and its worst fall?', panels, {last: {sym: 'TITAN', market: 'india', name: 'Titan'}}).who?.sym === 'TITAN', '"its" is the last name asked about');
  S.check(when('since 2012', panels.india) === 0 && when('nothing', panels.india) === null, 'dates');
  S.check(complete('tit', panels)[0]?.sym === 'TITAN' && complete('ni', panels)[0]?.sym === 'INDEX' && !complete('zzz', panels).length, 'names complete while typing');
  const words = ['titan', 'sip', '₹', '10000', 'lakh', '2015', 'crash', 'best', 'vs', 'nifty', 'bot', '<script>', '\\', '(', '[', '*', 'हर', 'महीने', 'kya', 'should', 'buy', 'years', 'ago', '9'.repeat(30), '-1', '%', "'", 'btc', 'or', 'it'];
  for (let c = 0; c < n; c++) {
    S.case(); const q = Array.from({length: R.int(1, 9)}, () => R.pick(words)).join(' '); let a; try { a = read(q, panels); } catch (e) { a = {err: String(e)}; }
    S.check(a.kind && (a.at == null || (a.at >= 0 && a.at < dates.length)) && (a.amount == null || a.amount > 0), 'any words give one known kind of answer', {q, a});
    const g = 10 ** R.uniform(4, 8), y = R.int(1, 40), r = R.uniform(0, 20), m = monthlyFor(g, y, r); let v = 0; for (let i = 0; i < y * 12; i++) v = (v + m) * (1 + r / 1200); S.check(Math.abs(v / g - 1) < 1e-6, 'the monthly amount reaches the goal', {g, y, r, v});
  }
  return S;
}
