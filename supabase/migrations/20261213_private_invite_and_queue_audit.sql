-- NOCTURNE: Private room exact-invite join RPC, SECURITY DEFINER reactivation guard fix, & track position safety
-- Additive, idempotent migration. Keeps Private rooms unlisted in public directory while allowing invited link/slug access.

BEGIN;

-- 1. Allow SECURITY DEFINER server RPCs (running as postgres/supabase_admin) and service_role inside guard_membership_fields,
-- while still blocking direct client UPDATE tampering from anon/authenticated sessions.
CREATE OR REPLACE FUNCTION public.guard_membership_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  IF auth.role() = 'service_role'
     OR current_user IN ('service_role', 'postgres', 'supabase_admin')
     OR COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Membership role is server-controlled and cannot be edited directly';
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.room_id IS DISTINCT FROM OLD.room_id THEN
    RAISE EXCEPTION 'Membership user or room cannot be modified';
  END IF;

  IF OLD.is_active = false AND NEW.is_active = true
     AND auth.uid() = OLD.user_id THEN
    RAISE EXCEPTION 'A revoked membership cannot be reactivated by its owner';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_membership_fields()
  FROM PUBLIC, anon, authenticated, service_role;

-- 2. Allow any authenticated visitor with an exact invite slug or room ID to join a Private room
-- without leaking Private rooms in public directory listings (get_active_rooms / rooms API).
CREATE OR REPLACE FUNCTION public.join_room_by_exact_invite(
  p_slug_or_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_id TEXT := TRIM(COALESCE(p_slug_or_id, ''));
  v_room public.rooms%ROWTYPE;
BEGIN
  IF v_user_id IS NULL OR v_clean_id = '' THEN
    RETURN false;
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE slug = v_clean_id
     OR id = v_clean_id
     OR id = 'room-' || v_clean_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.room_memberships (room_id, user_id, display_name, role, is_active, last_seen)
  VALUES (
    v_room.id,
    v_user_id,
    CASE WHEN v_room.host_id = v_user_id THEN COALESCE(v_room.host_name, 'Host') ELSE 'Listener' END,
    CASE WHEN v_room.host_id = v_user_id THEN 'host' ELSE 'listener' END,
    true,
    NOW()
  )
  ON CONFLICT (room_id, user_id)
  DO UPDATE SET
    is_active = true,
    last_seen = NOW();

  -- Reactivate dormant non-featured room if reopened via direct invite link
  IF v_room.is_featured = false AND COALESCE(v_room.is_active, true) = false THEN
    UPDATE public.rooms
    SET is_active = true,
        ended_at = NULL,
        updated_at = NOW()
    WHERE id = v_room.id;
  END IF;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_room_by_exact_invite(text) TO authenticated, service_role;

-- 3. Allow room hosts and cohosts (admins) to update track positions cleanly during queue reorder
DROP POLICY IF EXISTS "Host or cohost can update queue track positions" ON public.tracks;
CREATE POLICY "Host or cohost can update queue track positions"
ON public.tracks FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = tracks.room_id AND r.host_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.room_memberships m
    WHERE m.room_id = tracks.room_id
      AND m.user_id = auth.uid()
      AND m.is_active = true
      AND m.role IN ('host', 'cohost')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = tracks.room_id AND r.host_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.room_memberships m
    WHERE m.room_id = tracks.room_id
      AND m.user_id = auth.uid()
      AND m.is_active = true
      AND m.role IN ('host', 'cohost')
  )
);

GRANT UPDATE (position) ON TABLE public.tracks TO authenticated;

COMMIT;
