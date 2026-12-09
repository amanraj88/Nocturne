-- NOCTURNE: Server clock helper to eliminate Postgres-vs-client clock skew for mid-stream joiners
BEGIN;

CREATE OR REPLACE FUNCTION public.get_server_now_ms()
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  SELECT (extract(epoch FROM clock_timestamp()) * 1000)::bigint;
$$;

GRANT EXECUTE ON FUNCTION public.get_server_now_ms() TO anon, authenticated, service_role;

COMMIT;
