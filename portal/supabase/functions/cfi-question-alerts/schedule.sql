-- Run manually after deploying the function. First store the secret:
--   select vault.create_secret('<CFI_CRON_SECRET value>', 'cfi_cron_secret');
-- Requires pg_cron and pg_net. Replace <project-ref>.
select cron.schedule(
  'cfi-question-alerts',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/cfi-question-alerts',
    headers := jsonb_build_object(
      'X-Cfi-Cron-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cfi_cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);
