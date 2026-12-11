-- Transfer host cleanly to the next active listener/admin when the host leaves
-- or disconnects, without pausing playback or leaving a ghost host.

BEGIN;

CREATE OR REPLACE FUNCTION public.leave_room_membership(
  p_room_id text,
  p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_room public.rooms%ROWTYPE;
  v_next record;
BEGIN
  UPDATE public.room_memberships
  SET is_active = false, last_seen = NOW()
  WHERE room_id = p_room_id AND user_id = p_user_id;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id;
  IF NOT FOUND OR COALESCE(v_room.is_featured, false) THEN
    RETURN;
  END IF;

  IF v_room.host_id = p_user_id THEN
    SELECT user_id, display_name
    INTO v_next
    FROM public.room_memberships
    WHERE room_id = p_room_id
      AND is_active = true
      AND user_id <> p_user_id
      AND last_seen >= (NOW() - INTERVAL '75 seconds')
    ORDER BY
      CASE role
        WHEN 'cohost' THEN 1
        WHEN 'admin' THEN 2
        ELSE 3
      END,
      joined_at ASC
    LIMIT 1;

    IF FOUND THEN
      UPDATE public.rooms
      SET host_id = v_next.user_id,
          host_name = COALESCE(NULLIF(v_next.display_name, ''), 'Host')
      WHERE id = p_room_id;

      UPDATE public.room_memberships
      SET role = 'host'
      WHERE room_id = p_room_id AND user_id = v_next.user_id;

      UPDATE public.room_memberships
      SET role = 'listener'
      WHERE room_id = p_room_id AND user_id = p_user_id;
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.leave_room_membership(text, uuid) TO authenticated, anon, service_role;

CREATE OR REPLACE FUNCTION public.claim_abandoned_host(
  p_room_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_room public.rooms%ROWTYPE;
  v_host_active boolean := false;
  v_next record;
BEGIN
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('transferred', false, 'reason', 'unauthenticated');
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id FOR UPDATE;
  IF NOT FOUND OR COALESCE(v_room.is_featured, false) THEN
    RETURN jsonb_build_object('transferred', false, 'reason', 'not_found');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.room_memberships
    WHERE room_id = p_room_id AND user_id = v_caller AND is_active = true
  ) THEN
    RETURN jsonb_build_object('transferred', false, 'reason', 'not_member');
  END IF;

  IF v_room.host_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.room_memberships
      WHERE room_id = p_room_id
        AND user_id = v_room.host_id
        AND is_active = true
        AND last_seen >= (NOW() - INTERVAL '25 seconds')
    ) INTO v_host_active;
  END IF;

  IF v_host_active THEN
    RETURN jsonb_build_object('transferred', false, 'reason', 'host_still_active', 'hostId', v_room.host_id);
  END IF;

  SELECT user_id, display_name
  INTO v_next
  FROM public.room_memberships
  WHERE room_id = p_room_id
    AND is_active = true
    AND user_id IS DISTINCT FROM v_room.host_id
    AND last_seen >= (NOW() - INTERVAL '75 seconds')
  ORDER BY
    CASE role
      WHEN 'cohost' THEN 1
      WHEN 'admin' THEN 2
      ELSE 3
    END,
    joined_at ASC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('transferred', false, 'reason', 'no_successor');
  END IF;

  UPDATE public.rooms
  SET host_id = v_next.user_id,
      host_name = COALESCE(NULLIF(v_next.display_name, ''), 'Host')
  WHERE id = p_room_id;

  IF v_room.host_id IS NOT NULL THEN
    UPDATE public.room_memberships
    SET role = 'listener', is_active = false
    WHERE room_id = p_room_id AND user_id = v_room.host_id;
  END IF;

  UPDATE public.room_memberships
  SET role = 'host'
  WHERE room_id = p_room_id AND user_id = v_next.user_id;

  RETURN jsonb_build_object(
    'transferred', true,
    'newHostId', v_next.user_id,
    'newHostName', COALESCE(NULLIF(v_next.display_name, ''), 'Host')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_abandoned_host(text) TO authenticated, service_role;

COMMIT;
