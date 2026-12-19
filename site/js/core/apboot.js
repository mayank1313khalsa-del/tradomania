// Starts the AutoPilot controller once per tab, with this page's prices, clock and storage.
// Kept apart from autopilot.js so its pure state machine stays testable without a browser.
import {store, withLock, emit, on} from './store.js';
import {D, quote, getBars, newestStockDay} from './data.js';
import {statusFor, istParts, utcParts} from './clock.js';
import {liq} from './paperctl.js';
import {boot} from './autopilot.js';

let started = null;
export function pilot() {
  if (!started) started = boot({store, withLock, emit, on, D, quote, getBars, statusFor, istParts, utcParts, liqFor: liq, newestStockDay});
  return started;
}
