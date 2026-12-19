// The stylesheet's promises, read from site/css/app.css itself: every text colour passes WCAG AA
// (4.5:1) on the surfaces of its theme, every ink passes on the fill it sits on, every colour lives
// in a token, every token used is declared, and nothing animates layout or ignores reduced motion.
import {Suite, readText} from '../lib.js';

function block(css, head) {
  const i = css.indexOf(head + '{');
  if (i < 0) return {};
  const body = css.slice(i + head.length + 1, css.indexOf('}', i));
  return Object.fromEntries([...body.matchAll(/--([a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
}
function rgb(c) {
  let m = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) { const h = m[1].length === 3 ? m[1].replace(/./g, x => x + x) : m[1]; return [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16)); }
  m = c.match(/^rgba?\(([^)]+)\)$/);
  return m ? m[1].split(',').slice(0, 3).map(Number) : null;
}
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const lum = c => { const [r, g, b] = rgb(c).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

export async function run() {
  const S = new Suite('Design tokens: AA contrast in both themes, colours only in tokens, motion rules', 0);
  const css = await readText('site/css/app.css');
  const dark = block(css, ':root'), light = {...dark, ...block(css, '[data-theme=light]')};
  const SURF = ['bg', 'surface', 'surface2', 'surface3'], TEXT = ['text', 'text2', 'text3', 'em', 'cy', 'vi', 'rd', 'am'];
  const INK = [['em-ink', 'em'], ['rd-ink', 'rd-strong'], ['vi-ink', 'vi'], ['bg', 'text'], ['term-fg', 'term-bg'], ['term-dim', 'term-bg'], ['term-hi', 'term-bg']];
  for (const [name, T] of [['dark', dark], ['light', light]]) {
    for (const fg of TEXT) for (const bg of SURF) {
      S.case();
      const ok = rgb(T[fg] || '') && rgb(T[bg] || '');
      if (S.check(!!ok, `${name}: --${fg} and --${bg} are colours`, {fg: T[fg], bg: T[bg]})) {
        const c = contrast(T[fg], T[bg]);
        S.check(c >= 4.5, `${name}: --${fg} on --${bg} passes AA`, {ratio: +c.toFixed(2)});
      }
    }
    for (const [fg, bg] of INK) {
      S.case();
      if (S.check(!!(rgb(T[fg] || '') && rgb(T[bg] || '')), `${name}: --${fg} and --${bg} are colours`)) S.check(contrast(T[fg], T[bg]) >= 4.5, `${name}: --${fg} on --${bg} passes AA`, {ratio: +contrast(T[fg], T[bg]).toFixed(2)});
    }
  }
  // past the token blocks: no colour literal, and every var() is declared
  const end = css.indexOf('*{box-sizing:border-box;min-width:0}');
  S.case();
  if (S.check(end > 0, 'the token blocks end where expected')) {
    const rest = css.slice(end).replace(/\/\*[\s\S]*?\*\//g, '');
    const lits = rest.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi) || [];
    S.check(!lits.length, 'no colour is written outside the token blocks', lits.slice(0, 8));
  }
  const declared = new Set([...css.matchAll(/(?:^|[;{\s])--([a-z0-9-]+):/g)].map(m => m[1]));
  for (const name of new Set([...css.matchAll(/var\(--([a-z0-9-]+)/g)].map(m => m[1]))) {
    S.case();
    S.check(declared.has(name), `--${name} is declared`);
  }
  // motion: no transition: all, no animated layout, and a reduced-motion fallback that stops it all
  S.case();
  const trans = [...css.matchAll(/transition:([^;}]+)/g)].map(m => m[1]);
  S.check(!trans.some(t => /\ball\b/.test(t)), 'no transition: all', trans.filter(t => /\ball\b/.test(t)));
  S.check(!trans.some(t => /(^|,)\s*(width|height|top|left|margin|padding)\b/.test(t)), 'no transition animates layout', trans.filter(t => /(^|,)\s*(width|height|top|left)\b/.test(t)));
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?\}\s*)\}/g)) {
    S.case();
    S.check(!/\b(width|height|top|left)\s*:/.test(m[2]), `@keyframes ${m[1]} moves by transform or opacity only`, m[2].slice(0, 120));
  }
  S.case();
  S.check(/@media \(prefers-reduced-motion:reduce\)\{\*,\*:before,\*:after\{animation-duration:\.001ms!important;animation-iteration-count:1!important;transition-duration:\.001ms!important/.test(css), 'the system reduced-motion setting stops every animation and transition');
  S.check(/\[data-motion=reduced\] \*,\[data-motion=reduced\] \*:before,\[data-motion=reduced\] \*:after\{animation-duration:\.001ms!important;animation-iteration-count:1!important;transition-duration:\.001ms!important\}/.test(css), 'the site’s own reduced-motion setting does the same');
  S.check(/^html\{[^}]*overflow-x:clip/m.test(css) && /^body\{[^}]*overflow-x:clip/m.test(css), 'html and body clip sideways overflow');
  return S;
}
