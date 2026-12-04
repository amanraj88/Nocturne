-- Additive migration for Persistent Public / Private Rooms ("Saved Rooms")
-- Ensures is_public, owner_user_id, mood, and updated_at exist and stay synced with is_private/host_id.

ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS owner_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS listener_pass text NULL,
  ADD COLUMN IF NOT EXISTS mood text NULL,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now());

-- Backfill visibility and ownership consistency
UPDATE public.rooms
SET
  is_public = NOT COALESCE(is_private, false),
  owner_user_id = COALESCE(owner_user_id, host_id)
WHERE
  is_public IS DISTINCT FROM (NOT COALESCE(is_private, false))
  OR owner_user_id IS NULL;

-- Trigger helper to keep is_public and is_private strictly mirrored
CREATE OR REPLACE FUNCTION public.sync_room_visibility_flags()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_public IS NULL THEN
      NEW.is_public := NOT COALESCE(NEW.is_private, false);
    END IF;
    NEW.is_private := NOT NEW.is_public;
    IF NEW.owner_user_id IS NULL THEN
      NEW.owner_user_id := NEW.host_id;
    END IF;
  ELSE
    IF NEW.is_public IS DISTINCT FROM OLD.is_public THEN
      NEW.is_private := NOT COALESCE(NEW.is_public, true);
    ELSIF NEW.is_private IS DISTINCT FROM OLD.is_private THEN
      NEW.is_public := NOT COALESCE(NEW.is_private, false);
    END IF;
    IF NEW.owner_user_id IS NULL AND NEW.host_id IS NOT NULL THEN
      NEW.owner_user_id := NEW.host_id;
    END IF;
  END IF;

  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_room_visibility_flags ON public.rooms;
CREATE TRIGGER trg_sync_room_visibility_flags
BEFORE INSERT OR UPDATE ON public.rooms
FOR EACH ROW
EXECUTE FUNCTION public.sync_room_visibility_flags();

CREATE INDEX IF NOT EXISTS idx_rooms_public_updated
  ON public.rooms (is_public, is_private, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_rooms_owner_user
  ON public.rooms (owner_user_id);

CREATE INDEX IF NOT EXISTS idx_rooms_listener_pass
  ON public.rooms (listener_pass)
  WHERE listener_pass IS NOT NULL;

-- Update explicit column grants cleanly while preserving host_key_hash protection
GRANT SELECT (id, slug, title, vibe_tag, description, artwork_id, ambient_color, accent_color, is_private, is_public, is_featured, host_id, owner_user_id, listener_pass, mood, host_name, created_at, updated_at)
  ON public.rooms TO anon, authenticated, service_role;

GRANT UPDATE (title, vibe_tag, description, artwork_id, ambient_color, accent_color, is_private, is_public, owner_user_id, listener_pass, mood, updated_at)
  ON public.rooms TO authenticated, service_role;
