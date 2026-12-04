CREATE TABLE public.cyber_incidents (
  id text PRIMARY KEY,
  title text NOT NULL,
  category text,
  system text,
  description text NOT NULL DEFAULT '',
  iocs jsonb NOT NULL DEFAULT '[]'::jsonb,
  similar_incidents jsonb NOT NULL DEFAULT '[]'::jsonb,
  techniques jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommendations jsonb NOT NULL DEFAULT '[]'::jsonb,
  timeline jsonb NOT NULL DEFAULT '[]'::jsonb,
  risk_score integer NOT NULL DEFAULT 0,
  severity text NOT NULL DEFAULT 'Medium',
  status text NOT NULL DEFAULT 'New',
  reported_by text,
  assigned_to text,
  source text,
  reference_url text,
  affected_systems text,
  priority text,
  confidentiality text,
  known_ioc_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.cyber_incidents TO anon;
GRANT SELECT ON public.cyber_incidents TO authenticated;
GRANT ALL ON public.cyber_incidents TO service_role;

ALTER TABLE public.cyber_incidents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Cyber incidents are publicly readable"
  ON public.cyber_incidents FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE INDEX cyber_incidents_created_at_idx ON public.cyber_incidents (created_at DESC);
CREATE INDEX cyber_incidents_severity_idx ON public.cyber_incidents (severity);