-- Allow promoted Admins/Co-Hosts to sync & broadcast playback in host-curated rooms
-- and prevent 0-listener rooms from lingering in get_active_rooms().

BEGIN;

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
      COUNT(DISTINCT user_id) FILTER (WHERE is_active = true AND last_seen >= (NOW() - INTERVAL '75 seconds')) AS active_count
    FROM public.room_memberships
    GROUP BY room_id
  ) m ON m.room_id = r.id
  WHERE r.is_active = true
    AND r.is_private = false
    AND COALESCE(r.is_public, true) = true
    AND (r.is_featured = false OR r.host_id IS NOT NULL)
    AND (
      COALESCE(m.active_count, 0) > 0
      OR r.created_at >= (NOW() - INTERVAL '45 seconds')
    )
  ORDER BY r.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_active_rooms() TO authenticated, anon, service_role;

CREATE OR REPLACE FUNCTION public.sync_room_playback(
  p_room_id TEXT,
  p_track_id TEXT,
  p_is_playing BOOLEAN,
  p_progress_seconds DOUBLE PRECISION,
  p_source_type TEXT,
  p_expected_revision BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, auth, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_room public.rooms%ROWTYPE;
  v_playback public.room_playback%ROWTYPE;
  v_is_admin BOOLEAN := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found';
  END IF;
  IF NOT public.has_room_access(p_room_id, v_user_id) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF v_room.mode = 'host-curated' AND v_room.host_id IS DISTINCT FROM v_user_id THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.room_memberships rm
      WHERE rm.room_id = p_room_id
        AND rm.user_id = v_user_id
        AND rm.is_active = true
        AND rm.role IN ('host', 'cohost', 'admin')
    ) INTO v_is_admin;

    IF NOT v_is_admin THEN
      RAISE EXCEPTION 'Only the room host or admin can control playback in curated mode';
    END IF;
  END IF;

  IF p_track_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.tracks WHERE id = p_track_id AND room_id = p_room_id
  ) THEN
    RAISE EXCEPTION 'Track does not belong to this room';
  END IF;
  IF p_progress_seconds IS NOT NULL AND
     (p_progress_seconds < 0 OR p_progress_seconds > 86400) THEN
    RAISE EXCEPTION 'Invalid playback position';
  END IF;
  IF p_source_type IS NOT NULL AND
     p_source_type NOT IN ('youtube', 'shared-audio', 'local', 'fixture', 'specimen') THEN
    RAISE EXCEPTION 'Invalid playback source';
  END IF;

  SELECT * INTO v_playback
  FROM public.room_playback
  WHERE room_id = p_room_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room playback state not found';
  END IF;

  IF p_expected_revision IS NOT NULL AND v_playback.revision <> p_expected_revision THEN
    RETURN jsonb_build_object(
      'conflict', true,
      'currentRevision', v_playback.revision,
      'playback', to_jsonb(v_playback)
    );
  END IF;

  UPDATE public.room_playback
  SET current_track_id = COALESCE(p_track_id, current_track_id),
      is_playing = p_is_playing,
      progress_seconds = GREATEST(0, COALESCE(p_progress_seconds, 0)),
      source_type = COALESCE(p_source_type, source_type),
      revision = v_playback.revision + 1,
      updated_by = v_user_id,
      updated_at = now()
  WHERE room_id = p_room_id
  RETURNING * INTO v_playback;

  RETURN jsonb_build_object(
    'conflict', false,
    'currentRevision', v_playback.revision,
    'playback', to_jsonb(v_playback)
  );
END;
$$;

ALTER FUNCTION public.sync_room_playback(TEXT, TEXT, BOOLEAN, DOUBLE PRECISION, TEXT, BIGINT)
  SECURITY DEFINER;
ALTER FUNCTION public.sync_room_playback(TEXT, TEXT, BOOLEAN, DOUBLE PRECISION, TEXT, BIGINT)
  SET search_path = pg_catalog, public, extensions, auth, pg_temp;
ALTER FUNCTION public.sync_room_playback(TEXT, TEXT, BOOLEAN, DOUBLE PRECISION, TEXT, BIGINT)
  OWNER TO postgres;
REVOKE ALL ON FUNCTION public.sync_room_playback(TEXT, TEXT, BOOLEAN, DOUBLE PRECISION, TEXT, BIGINT)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sync_room_playback(TEXT, TEXT, BOOLEAN, DOUBLE PRECISION, TEXT, BIGINT)
  TO authenticated;

DROP POLICY IF EXISTS "Only authorized room members can broadcast to room channel"
  ON realtime.messages;
CREATE POLICY "Only authorized room members can broadcast to room channel"
ON realtime.messages FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL
  AND public.has_room_access(
    public.extract_room_id_from_topic(realtime.topic()), auth.uid()
  )
  AND (
    extension = 'presence'
    OR (
      extension = 'broadcast'
      AND (
        COALESCE(event, '') <> 'playback'
        OR COALESCE(payload->>'type', '') NOT IN ('PLAY', 'PAUSE', 'SEEK', 'SELECT_TRACK')
        OR CASE
          WHEN (payload->>'revision') ~ '^[0-9]+$'
           AND (payload->>'progressSeconds') ~ '^[0-9]+([.][0-9]+)?$'
           AND (payload->>'isPlaying') IN ('true', 'false')
          THEN EXISTS (
            SELECT 1
            FROM public.room_playback p
            WHERE p.room_id = public.extract_room_id_from_topic(realtime.topic())
              AND p.updated_by = auth.uid()
              AND p.revision::text = payload->>'revision'
              AND p.current_track_id::text IS NOT DISTINCT FROM payload->>'trackId'
              AND p.progress_seconds = (payload->>'progressSeconds')::DOUBLE PRECISION
              AND p.is_playing = (payload->>'isPlaying')::BOOLEAN
          )
          ELSE false
        END
      )
      AND NOT (
        COALESCE(event, '') = 'playback'
        AND COALESCE(payload->>'type', '') IN ('PLAY', 'PAUSE', 'SEEK', 'SELECT_TRACK')
        AND EXISTS (
          SELECT 1 FROM public.rooms r
          WHERE r.id = public.extract_room_id_from_topic(realtime.topic())
            AND r.mode = 'host-curated'
            AND r.host_id IS DISTINCT FROM auth.uid()
            AND NOT EXISTS (
              SELECT 1 FROM public.room_memberships rm
              WHERE rm.room_id = r.id
                AND rm.user_id = auth.uid()
                AND rm.is_active = true
                AND rm.role IN ('host', 'cohost', 'admin')
            )
        )
      )
      AND NOT (
        COALESCE(event, '') = 'room_ended'
        AND EXISTS (
          SELECT 1 FROM public.rooms r
          WHERE r.id = public.extract_room_id_from_topic(realtime.topic())
            AND r.host_id IS DISTINCT FROM auth.uid()
        )
      )
    )
  )
);

COMMIT;
