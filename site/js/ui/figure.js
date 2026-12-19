// The host for Hairline figures (site/vendor/hairline: the kernel by Lucas Marques, MIT, unchanged).
// It does what the package's bench does: makes the stage and its svg, hands them to the figure and
// owns the read-out. A figure is decoration only: it never shows market data, and no number on any
// page depends on it. It moves only when the pointer asks, never by itself, and lands at once when
// the reader asked for less motion, in the browser or in Settings.
import { settings } from '../core/store.js';

const figures = {};
let kernel = null;

// What a figure file calls when it loads: it registers itself, and mountFigure starts it.
window.hairline = fig => { figures[fig.name] = fig; };

function loadKernel() {
  if (window.HL) return Promise.resolve();
  return kernel || (kernel = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = new URL('../../vendor/hairline/kernel.js', import.meta.url).href;
    s.onload = ok;
    s.onerror = () => { kernel = null; s.remove(); fail(new Error('The drawing engine did not load.')); };
    document.head.append(s);
  }));
}

// One import per figure, written out, so the release stamp reaches it.
const LOAD = {sieve: () => import('../figures/sieve.js')};

/** Starts figure `name` in `host`. `say(name)` turns the figure's read-out ('rest' or a part's name) into the words shown. Resolves to {destroy} or null. */
export async function mountFigure(host, name, {label, say}) {
  try {
    await loadKernel();
    if (!figures[name]) await LOAD[name]();
  } catch (e) { return null; }
  const fig = figures[name], HL = window.HL;
  if (!fig || !HL || !host.isConnected) return null;
  HL.inject(document);
  const stage = document.createElement('div');
  stage.setAttribute('data-hairline', fig.name);
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', label);
  const svg = HL.mk('svg', {viewBox: '0 0 400 320', 'aria-hidden': 'true'}, stage);
  const out = document.createElement('div');
  out.className = 'figread';
  out.setAttribute('aria-hidden', 'true');
  let text = 'rest';
  const read = {
    get textContent() { return text; },
    set textContent(v) { text = v == null ? '' : String(v); out.textContent = say(text); },
  };
  host.replaceChildren(stage, out);
  read.textContent = 'rest';
  const handle = fig.mount({stage, svg, read}, fig.range[1]);
  // The kernel follows the browser's reduced-motion setting by itself; Tradomania's own setting asks for the same.
  if (settings().motion === 'reduced') HL.setReducedMotion(true);
  return {destroy: () => { try { handle.destroy(); } catch (e) {} host.replaceChildren(); }};
}
