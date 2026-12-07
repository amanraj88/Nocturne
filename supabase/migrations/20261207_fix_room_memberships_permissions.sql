-- Fix permission denied for table room_memberships & enable Co-Host/Admin role

ALTER TABLE public.room_memberships
  DROP CONSTRAINT IF EXISTS room_memberships_role_check;

ALTER TABLE public.room_memberships
  ADD CONSTRAINT room_memberships_role_check
  CHECK (role IN ('host', 'cohost', 'admin', 'listener'));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.room_memberships TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.room_memberships TO authenticated, anon;

DROP POLICY IF EXISTS "Room host can manage room memberships" ON public.room_memberships;
CREATE POLICY "Room host can manage room memberships"
ON public.room_memberships
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = room_id
      AND (r.host_id = auth.uid() OR r.owner_user_id = auth.uid())
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.rooms r
    WHERE r.id = room_id
      AND (r.host_id = auth.uid() OR r.owner_user_id = auth.uid())
  )
);
