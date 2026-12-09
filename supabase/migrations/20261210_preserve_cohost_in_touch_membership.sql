-- NOCTURNE: Preserve promoted cohost/admin roles during touch_room_membership heartbeats
-- Additive migration: prevents 15-second presence heartbeats from resetting promoted admins back to listener.
BEGIN;

CREATE OR REPLACE FUNCTION public.touch_room_membership(
  p_room_id text,
  p_user_id uuid,
  p_display_name text,
  p_role text DEFAULT 'listener',
  p_is_active boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  INSERT INTO public.room_memberships (room_id, user_id, display_name, role, is_active, last_seen)
  VALUES (p_room_id, p_user_id, p_display_name, p_role, p_is_active, NOW())
  ON CONFLICT (room_id, user_id)
  DO UPDATE SET
    display_name = EXCLUDED.display_name,
    role = CASE
      WHEN public.room_memberships.role IN ('host', 'cohost', 'admin') THEN public.room_memberships.role
      ELSE EXCLUDED.role
    END,
    is_active = EXCLUDED.is_active,
    last_seen = NOW();

  -- Prune stale inactive participants in the room whose heartbeat has lapsed past 60s
  UPDATE public.room_memberships
  SET is_active = false
  WHERE room_id = p_room_id
    AND is_active = true
    AND user_id != p_user_id
    AND last_seen < (NOW() - INTERVAL '60 seconds');
END;
$$;

GRANT EXECUTE ON FUNCTION public.touch_room_membership(text, uuid, text, text, boolean)
  TO authenticated, anon, service_role;

COMMIT;
