-- NOCTURNE: Fix chat_messages check constraint & guard_chat_metadata trigger for promoted Admins (cohost / admin)
BEGIN;

ALTER TABLE public.chat_messages
  DROP CONSTRAINT IF EXISTS chat_messages_user_role_check;

ALTER TABLE public.chat_messages
  ADD CONSTRAINT chat_messages_user_role_check
  CHECK (user_role IN ('host', 'cohost', 'admin', 'listener'));

CREATE OR REPLACE FUNCTION public.guard_chat_metadata()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_role TEXT;
BEGIN
  -- Trusted backend routes using service_role may write authoritative system notices.
  IF auth.role() = 'service_role'
     OR current_user = 'service_role'
     OR COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT role INTO v_role FROM public.room_memberships
  WHERE room_id = NEW.room_id AND user_id = auth.uid() AND is_active = true;

  IF v_role IS NULL THEN
    SELECT CASE WHEN host_id = auth.uid() THEN 'host' ELSE 'listener' END
    INTO v_role
    FROM public.rooms
    WHERE id = NEW.room_id;
  END IF;

  NEW.user_role := CASE
    WHEN v_role IN ('host', 'cohost', 'admin', 'listener') THEN v_role
    ELSE 'listener'
  END;
  NEW.is_system := false;
  NEW.user_id := auth.uid();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_chat_metadata()
  FROM PUBLIC, anon, authenticated, service_role;

-- Never mutate existing membership role inside touch_room_membership ON CONFLICT
-- (prevents guard_membership_fields 400 races during concurrent promote/demote).
CREATE OR REPLACE FUNCTION public.touch_room_membership(
  p_room_id TEXT,
  p_user_id UUID,
  p_display_name TEXT,
  p_role TEXT DEFAULT 'listener',
  p_is_active BOOLEAN DEFAULT true
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_initial_role TEXT;
BEGIN
  SELECT CASE WHEN host_id = p_user_id THEN 'host' ELSE 'listener' END
  INTO v_initial_role
  FROM public.rooms
  WHERE id = p_room_id;

  INSERT INTO public.room_memberships (room_id, user_id, display_name, role, is_active, last_seen)
  VALUES (
    p_room_id,
    p_user_id,
    p_display_name,
    COALESCE(v_initial_role, CASE WHEN p_role = 'host' THEN 'host' ELSE 'listener' END),
    p_is_active,
    NOW()
  )
  ON CONFLICT (room_id, user_id)
  DO UPDATE SET
    display_name = EXCLUDED.display_name,
    is_active = EXCLUDED.is_active,
    last_seen = NOW();

  UPDATE public.room_memberships
  SET is_active = false
  WHERE room_id = p_room_id
    AND is_active = true
    AND user_id != p_user_id
    AND last_seen < (NOW() - INTERVAL '60 seconds');
END;
$$;

COMMIT;
