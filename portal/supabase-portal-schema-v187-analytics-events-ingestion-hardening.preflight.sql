-- v187 analytics_events ingestion hardening preflight
-- READ ONLY. Run as the database owner before applying v187; it performs no
-- DDL/DML and is safe to run against a hosted database for inspection only.

DO $preflight$
DECLARE
  duplicate_client_event_id text;
BEGIN
  IF to_regclass('public.analytics_events') IS NULL THEN
    RAISE EXCEPTION 'v187 preflight: public.analytics_events is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.analytics_events'::regclass AND relrowsecurity
  ) THEN
    RAISE EXCEPTION 'v187 preflight: analytics_events RLS is not enabled';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.analytics_events'::regclass
      AND polname = 'Anyone can log an analytics event'
  ) THEN
    RAISE EXCEPTION 'v187 preflight: expected v39 insert policy is missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.analytics_events'::regclass
      AND polname = 'Clients log analytics events without impersonation'
  ) OR EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.analytics_events_client_event_id_unique'::regclass
  ) THEN
    RAISE EXCEPTION 'v187 preflight: v187 appears to be already applied';
  END IF;

  SELECT properties->>'client_event_id' INTO duplicate_client_event_id
  FROM public.analytics_events
  WHERE properties ? 'client_event_id'
  GROUP BY properties->>'client_event_id'
  HAVING count(*) > 1
  LIMIT 1;
  IF duplicate_client_event_id IS NOT NULL THEN
    RAISE EXCEPTION 'v187 preflight: duplicate client_event_id exists: %', duplicate_client_event_id;
  END IF;

  RAISE NOTICE 'v187 preflight: all checks passed; no changes made';
END
$preflight$;
