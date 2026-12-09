-- NOCTURNE: Raise per-room queue limit to 250 tracks to support chunked 100-200 track playlist imports
-- Additive migration: leaves 20261111_init.sql untouched and retains the 20 shared-audio limit.
BEGIN;

CREATE OR REPLACE FUNCTION public.enforce_queue_limits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
DECLARE
  v_total INT;
  v_shared INT;
BEGIN
  PERFORM 1 FROM public.rooms WHERE id = NEW.room_id FOR UPDATE;
  SELECT COUNT(*) INTO v_total FROM public.tracks WHERE room_id = NEW.room_id;
  IF v_total >= 250 THEN
    RAISE EXCEPTION 'Room queue capacity reached (maximum 250 tracks)';
  END IF;
  IF NEW.source_type = 'shared-audio' THEN
    SELECT COUNT(*) INTO v_shared FROM public.tracks WHERE room_id = NEW.room_id AND source_type = 'shared-audio';
    IF v_shared >= 20 THEN
      RAISE EXCEPTION 'Room shared audio capacity reached (maximum 20 files)';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_queue_limits()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
