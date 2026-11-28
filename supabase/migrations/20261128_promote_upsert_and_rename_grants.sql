-- NOCTURNE: Service-role grants for host promotion upsert & live display name propagation
-- Additive patch: preserves all existing RLS policies and client restrictions.
BEGIN;

GRANT INSERT (room_id, user_id, display_name, role, is_active, last_seen)
  ON TABLE public.room_memberships TO service_role;
GRANT UPDATE (display_name, role, is_active, last_seen)
  ON TABLE public.room_memberships TO service_role;

GRANT UPDATE (user_name) ON TABLE public.chat_messages TO service_role;
GRANT INSERT (id, room_id, user_id, user_name, user_role, text, is_system)
  ON TABLE public.chat_messages TO service_role;

GRANT UPDATE (added_by_name) ON TABLE public.tracks TO service_role;

COMMIT;
