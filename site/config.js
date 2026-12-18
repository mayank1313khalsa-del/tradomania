// Cloud accounts (optional). Leave both empty and Tradomania runs in guest mode: practice
// accounts live in each visitor's browser. To switch on sign-in and server-side paper
// accounts, create a Supabase project, run supabase/migrations/*.sql, deploy the
// price-worker function, and paste the project URL and its public "anon" key here.
// The anon key is meant to be public; row-level security in the SQL keeps accounts apart.
// Never put a service-role key in this file.
window.TRADOMANIA_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: ''
};
