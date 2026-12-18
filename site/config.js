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
  functionsRegion: ''
};
