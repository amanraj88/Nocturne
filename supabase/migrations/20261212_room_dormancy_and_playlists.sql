-- Additive migration for Opt-In Room Saving, Dormant Room Relaunch, & 3-Way Exit Lifecycle
-- 1. Track active session status (is_active), explicit saved state (is_saved), and ended_at on public.rooms
ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_saved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ended_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_rooms_active_public
  ON public.rooms (is_active, is_private, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_rooms_saved_owner
  ON public.rooms (is_saved, owner_user_id)
  WHERE is_saved = true;

-- Keep column grants consistent with security hardening while exposing new lifecycle flags
GRANT SELECT (
  id, slug, title, vibe_tag, description, artwork_id, ambient_color, accent_color,
  is_private, is_public, is_featured, is_active, is_saved, ended_at,
  host_id, owner_user_id, listener_pass, mood, host_name, created_at, updated_at
) ON public.rooms TO anon, authenticated, service_role;

GRANT UPDATE (
  title, vibe_tag, description, artwork_id, ambient_color, accent_color,
  is_private, is_public, is_active, is_saved, ended_at,
  owner_user_id, listener_pass, mood, updated_at
) ON public.rooms TO authenticated, service_role;

-- 2. Update get_active_rooms() so ended/dormant rooms (is_active = false) disappear from All Rooms immediately
CREATE OR REPLACE FUNCTION public.get_active_rooms()
RETURNS TABLE (
  id text,
  slug text,
  title text,
  vibe_tag text,
  description text,
  artwork_id text,
  ambient_color text,
  accent_color text,
  mode text,
  is_private boolean,
  is_featured boolean,
  host_id uuid,
  host_name text,
  created_at timestamptz,
  listener_count bigint
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT
    r.id,
    r.slug,
    r.title,
    r.vibe_tag,
    r.description,
    r.artwork_id,
    r.ambient_color,
    r.accent_color,
    r.mode,
    r.is_private,
    r.is_featured,
    r.host_id,
    r.host_name,
    r.created_at,
    COALESCE(m.active_count, 0) AS listener_count
  FROM public.rooms r
  LEFT JOIN (
    SELECT
      room_id,
      COUNT(DISTINCT user_id) FILTER (WHERE is_active = true AND last_seen >= (NOW() - INTERVAL '75 seconds')) AS active_count,
      MAX(last_seen) AS max_last_seen
    FROM public.room_memberships
    GROUP BY room_id
  ) m ON m.room_id = r.id
  LEFT JOIN public.room_playback p ON p.room_id = r.id
  WHERE r.is_active = true
    AND r.is_private = false
    AND COALESCE(r.is_public, true) = true
    AND (r.is_featured = false OR r.host_id IS NOT NULL)
    AND (
      r.created_at >= (NOW() - INTERVAL '5 minutes')
      OR COALESCE(m.active_count, 0) > 0
      OR (m.max_last_seen IS NOT NULL AND m.max_last_seen >= (NOW() - INTERVAL '5 minutes'))
      OR (p.is_playing = true AND p.updated_at >= (NOW() - INTERVAL '5 minutes'))
    )
  ORDER BY r.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_active_rooms() TO authenticated, anon, service_role;

-- 3. Update is_room_active(text) to respect explicit is_active flag
CREATE OR REPLACE FUNCTION public.is_room_active(p_room_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_created_at timestamptz;
  v_is_featured boolean;
  v_is_active boolean;
  v_host_id uuid;
  v_active_count integer;
  v_max_last_seen timestamptz;
  v_is_playing boolean;
  v_playback_updated timestamptz;
BEGIN
  SELECT created_at, is_featured, is_active, host_id
  INTO v_created_at, v_is_featured, v_is_active, v_host_id
  FROM public.rooms
  WHERE id = p_room_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_is_featured = true AND v_host_id IS NULL THEN
    RETURN false;
  END IF;

  IF COALESCE(v_is_active, true) = false THEN
    RETURN false;
  END IF;

  IF v_created_at >= (NOW() - INTERVAL '5 minutes') THEN
    RETURN true;
  END IF;

  SELECT
    COUNT(DISTINCT user_id) FILTER (WHERE is_active = true AND last_seen >= (NOW() - INTERVAL '75 seconds')),
    MAX(last_seen)
  INTO v_active_count, v_max_last_seen
  FROM public.room_memberships
  WHERE room_id = p_room_id;

  IF COALESCE(v_active_count, 0) > 0 THEN
    RETURN true;
  END IF;

  IF v_max_last_seen IS NOT NULL AND v_max_last_seen >= (NOW() - INTERVAL '5 minutes') THEN
    RETURN true;
  END IF;

  SELECT is_playing, updated_at
  INTO v_is_playing, v_playback_updated
  FROM public.room_playback
  WHERE room_id = p_room_id;

  IF v_is_playing = true AND v_playback_updated >= (NOW() - INTERVAL '5 minutes') THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_room_active(text) TO authenticated, anon, service_role;

-- 4. Update create_room_with_host so dormant/saved rooms do not block creating new lounges and saved rooms are never auto-pruned
CREATE OR REPLACE FUNCTION public.create_room_with_host(
  p_slug text,
  p_title text,
  p_vibe_tag text,
  p_description text,
  p_artwork_id text,
  p_mode text DEFAULT 'collaborative',
  p_is_private boolean DEFAULT false,
  p_host_name text DEFAULT 'Guest Curator',
  p_recovery_key_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_room_id TEXT := 'room-' || p_slug;
  v_room public.rooms%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to create a lounge';
  END IF;

  -- Prune abandoned/stale UNSAVED rooms owned by this user
  DELETE FROM public.rooms
  WHERE host_id = v_user_id
    AND is_featured = false
    AND COALESCE(is_saved, false) = false
    AND id NOT IN (
      SELECT m.room_id FROM public.room_memberships m
      WHERE m.is_active = true AND m.last_seen > NOW() - INTERVAL '2 hours'
    )
    AND id NOT IN (
      SELECT p.room_id FROM public.room_playback p
      WHERE p.is_playing = true AND p.updated_at > NOW() - INTERVAL '2 hours'
    );

  IF (
    SELECT COUNT(*)
    FROM public.rooms
    WHERE host_id = v_user_id
      AND is_featured = false
      AND COALESCE(is_active, true) = true
  ) >= 5 THEN
    RAISE EXCEPTION 'Room creation limit reached: you already have 5 active lounges. Please end one before creating a new one.';
  END IF;

  INSERT INTO public.rooms (
    id, slug, title, vibe_tag, description, artwork_id,
    mode, is_private, is_active, is_saved, host_id, host_name, host_key_hash
  )
  VALUES (
    v_room_id, p_slug, p_title, p_vibe_tag, p_description, p_artwork_id,
    COALESCE(p_mode, 'collaborative'), COALESCE(p_is_private, false), true, false, v_user_id, p_host_name, p_recovery_key_hash
  )
  RETURNING * INTO v_room;

  INSERT INTO public.room_memberships (
    room_id, user_id, display_name, role, is_active, last_seen
  )
  VALUES (
    v_room_id, v_user_id, p_host_name, 'host', true, NOW()
  );

  INSERT INTO public.room_playback (
    room_id, current_track_id, is_playing, progress_seconds, source_type, revision
  )
  VALUES (
    v_room_id, NULL, false, 0, 'specimen', 1
  );

  INSERT INTO public.chat_messages (
    id, room_id, user_id, user_name, user_role, text, is_system
  )
  VALUES (
    'msg-' || gen_random_uuid(), v_room_id, v_user_id, 'NOCTURNE', 'host',
    'Lounge "' || p_title || '" opened. Share the URL to invite listeners.', true
  );

  RETURN to_jsonb(v_room);
END;
$$;

-- 5. Reactivate a persisted dormant room cleanly when reopened via /room/[slug]
CREATE OR REPLACE FUNCTION public.reactivate_dormant_room(p_room_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_room public.rooms%ROWTYPE;
BEGIN
  SELECT * INTO v_room
  FROM public.rooms
  WHERE id = p_room_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_room.is_private = true AND NOT public.has_room_access(v_room.id, auth.uid()) THEN
    RETURN false;
  END IF;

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

GRANT EXECUTE ON FUNCTION public.reactivate_dormant_room(text) TO authenticated, anon, service_role;

-- 6. Cross-device Listener Pass claim for Private saved rooms on another device
CREATE OR REPLACE FUNCTION public.claim_room_access_with_pass(
  p_slug_or_id text,
  p_listener_pass text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_pass TEXT := UPPER(TRIM(COALESCE(p_listener_pass, '')));
  v_room public.rooms%ROWTYPE;
BEGIN
  IF v_user_id IS NULL OR v_clean_pass !~ '^NCT-[A-Z0-9]{4}-[A-Z0-9]{4}$' THEN
    RETURN false;
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE (slug = p_slug_or_id OR id = p_slug_or_id OR id = 'room-' || p_slug_or_id)
    AND listener_pass = v_clean_pass
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.room_memberships (room_id, user_id, display_name, role, is_active, last_seen)
  VALUES (v_room.id, v_user_id, COALESCE(v_room.host_name, 'Host'), 'host', true, NOW())
  ON CONFLICT (room_id, user_id)
  DO UPDATE SET
    is_active = true,
    last_seen = NOW();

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

GRANT EXECUTE ON FUNCTION public.claim_room_access_with_pass(text, text) TO authenticated, service_role;
