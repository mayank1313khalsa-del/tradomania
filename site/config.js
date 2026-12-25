// Cloud accounts (optional). Leave both empty and Tradomania runs in guest mode: practice
// accounts live in each visitor's browser. To switch on sign-in and server-side paper
// accounts, follow docs/BACKEND.md (a free Supabase project, one SQL file, two Edge Functions
// and a schedule), then paste the project URL and its public "anon" key here.
// The anon key is meant to be public; row-level security in the SQL keeps accounts apart.
// Never put a service-role key in this file.
// Optional: functionsRegion pins the Edge Functions to one region, e.g. 'ap-south-1' (Mumbai). Leave
// it empty to let Supabase choose; docs/BACKEND.md says when to set it.
window.TRADOMANIA_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  functionsRegion: '',
  // Open questions for the help bot, answered by Claude at your cost (docs/product/HELP.md). Turn it on only after
  // the help function is deployed and its key is set. Signed-in visitors only.
  helpAi: false,
  // Where "See today's price" opens for Indian shares: 'google' (Google Finance) or 'nse' (NSE's own page).
  // NSE's hyperlinking policy asks for its written permission first (docs/product/LAUNCH.md), so keep 'google' until
  // you have it.
  todayPrice: 'google',
  // Paid plans (docs/product/LAUNCH.md). A plan shows a price and a checkout button only when both are filled in,
  // for example {price: 'your price', checkoutUrl: 'https://your-payment-page'}. This is a link, not a lock:
  // the browser cannot enforce payment, so do not charge before the server-side check in LAUNCH.md exists.
  plans: {
    intermediate: {price: '', checkoutUrl: ''},
    elite: {price: '', checkoutUrl: ''}
  }
};
