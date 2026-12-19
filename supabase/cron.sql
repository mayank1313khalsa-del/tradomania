-- Schedules the price worker. Run once in the Supabase SQL editor AFTER deploying the `prices`
-- function and setting its WORKER_SECRET (see docs/BACKEND.md). Replace YOUR-PROJECT-REF and
-- YOUR-WORKER-SECRET. The secret is kept in Supabase Vault, not in the job's text. (pg_net keeps
-- each request, headers included, in net.http_request_queue until it is sent: keep the net schema
-- closed to other database roles. The secret only lets a caller run the worker early.)
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('YOUR-WORKER-SECRET', 'tradomania_worker_secret');

select cron.schedule('tradomania-prices', '* * * * *', $job$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/prices',
    -- add 'x-region', 'ap-south-1', to this list to pin the worker to Mumbai (see docs/BACKEND.md)
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'tradomania_worker_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000);
$job$);

select cron.schedule('tradomania-prune-audit', '17 3 * * *', 'select public.paper_prune_audit()');

-- To stop: select cron.unschedule('tradomania-prices'); select cron.unschedule('tradomania-prune-audit');
