-- Enforce 15-minute ephemeral chat auto-deletion and per-member first_joined_at visibility gate.

BEGIN;

ALTER TABLE public.room_memberships
  ADD COLUMN IF NOT EXISTS first_joined_at timestamptz;

UPDATE public.room_memberships
SET first_joined_at = COALESCE(joined_at, last_seen, NOW())
WHERE first_joined_at IS NULL;

ALTER TABLE public.room_memberships
  ALTER COLUMN first_joined_at SET DEFAULT NOW(),
  ALTER COLUMN first_joined_at SET NOT NULL;

CREATE OR REPLACE FUNCTION public.purge_expired_chat_messages(
  p_room_id text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.chat_messages
  WHERE created_at < (NOW() - INTERVAL '15 minutes')
    AND (p_room_id IS NULL OR room_id = p_room_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.purge_expired_chat_messages(text) TO authenticated, anon, service_role;

DROP POLICY IF EXISTS "Chat viewable with room access" ON public.chat_messages;
CREATE POLICY "Chat viewable with room access"
ON public.chat_messages FOR SELECT
USING (
  public.has_room_access(room_id, auth.uid())
  AND created_at >= (NOW() - INTERVAL '15 minutes')
  AND (
    EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = room_id AND r.host_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.room_memberships rm
      WHERE rm.room_id = room_id
        AND rm.user_id = auth.uid()
        AND public.chat_messages.created_at >= rm.first_joined_at
    )
  )
);

COMMIT;
