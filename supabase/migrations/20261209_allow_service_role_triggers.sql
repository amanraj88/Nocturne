-- NOCTURNE: Allow service_role inside membership and chat triggers while preserving client-side guards
-- Additive migration: unblocks server-side admin/co-host promotion and service_role system chat notices.
BEGIN;

CREATE OR REPLACE FUNCTION public.guard_membership_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, auth, pg_temp
AS $$
BEGIN
  -- Trusted backend routes using service_role perform explicit authorization before writing.
  IF auth.role() = 'service_role'
     OR current_user = 'service_role'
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
  NEW.user_role := COALESCE(v_role, 'listener');
  NEW.is_system := false;
  NEW.user_id := auth.uid();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_membership_fields()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.guard_chat_metadata()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
