-- Real, persistent notifications — replaces the static in-memory seed list.
-- Notifications are team-wide (not per-user), matching existing behavior:
-- every analyst/user sees the same feed. Only the service-role client
-- inserts new notifications (real system events); the public client can
-- read and mark-as-read.

CREATE TABLE public.app_notifications (
  id text PRIMARY KEY,
  title text NOT NULL,
  message text NOT NULL,
  type text NOT NULL DEFAULT 'info',
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.app_notifications TO anon, authenticated;
GRANT ALL ON public.app_notifications TO service_role;

ALTER TABLE public.app_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Notifications are publicly readable"
  ON public.app_notifications FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE INDEX app_notifications_created_at_idx ON public.app_notifications (created_at DESC);
CREATE INDEX app_notifications_read_idx ON public.app_notifications (read);
