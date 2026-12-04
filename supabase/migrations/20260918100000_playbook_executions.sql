-- Audit trail for one-click response playbook actions executed from an
-- incident's detail panel (isolate host, force password reset, page
-- on-call, etc.). Team-wide visibility, same pattern as app_notifications.

CREATE TABLE public.playbook_executions (
  id text PRIMARY KEY,
  incident_id text NOT NULL,
  technique_id text NOT NULL,
  action_id text NOT NULL,
  action_label text NOT NULL,
  status text NOT NULL DEFAULT 'completed',
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  executed_by text NOT NULL,
  executed_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.playbook_executions TO anon, authenticated;
GRANT ALL ON public.playbook_executions TO service_role;

ALTER TABLE public.playbook_executions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Playbook executions are publicly readable"
  ON public.playbook_executions FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE INDEX playbook_executions_incident_id_idx ON public.playbook_executions (incident_id);
CREATE INDEX playbook_executions_executed_at_idx ON public.playbook_executions (executed_at DESC);
