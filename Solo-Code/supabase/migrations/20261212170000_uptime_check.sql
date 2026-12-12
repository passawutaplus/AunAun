-- Free uptime monitor (Better Stack free has no webhooks): pg_cron wakes the uptime-check edge function
-- every 5 minutes; it alerts the admin LINE group only when samecor.com / picker.samecor.com change state.
CREATE TABLE IF NOT EXISTS public.uptime_state (
  url text PRIMARY KEY,
  is_up boolean NOT NULL DEFAULT true,
  fails integer NOT NULL DEFAULT 0,
  since timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz,
  last_result text
);
ALTER TABLE public.uptime_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.uptime_state FROM anon, authenticated;

SELECT cron.unschedule('samecor-uptime-check') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'samecor-uptime-check');
SELECT cron.schedule(
  'samecor-uptime-check',
  '*/5 * * * *',
  $$select net.http_post(
      url := 'https://zkflkpbmbozrchqncpzi.supabase.co/functions/v1/uptime-check',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    )$$
);
