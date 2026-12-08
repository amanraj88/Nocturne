-- NOCTURNE: Service-role column grant for queue reordering
-- Additive patch: preserves all existing RLS policies and client restrictions.
BEGIN;

GRANT UPDATE (position) ON TABLE public.tracks TO service_role;

COMMIT;
