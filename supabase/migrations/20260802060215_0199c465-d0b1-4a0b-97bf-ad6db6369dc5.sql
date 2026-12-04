CREATE TABLE public.cve_records (
  cve_id text PRIMARY KEY,
  year integer NOT NULL,
  title text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  cvss numeric(3,1),
  severity text NOT NULL DEFAULT 'Unknown',
  vendor text,
  product text,
  cwe text,
  reference_url text,
  published timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.cve_records TO anon;
GRANT SELECT ON public.cve_records TO authenticated;
GRANT ALL ON public.cve_records TO service_role;

ALTER TABLE public.cve_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "CVE records are publicly readable"
ON public.cve_records FOR SELECT
TO anon, authenticated
USING (true);

CREATE INDEX cve_records_year_idx ON public.cve_records (year DESC);
CREATE INDEX cve_records_severity_idx ON public.cve_records (severity);
CREATE INDEX cve_records_cvss_idx ON public.cve_records (cvss DESC NULLS LAST);
CREATE INDEX cve_records_published_idx ON public.cve_records (published DESC NULLS LAST);
CREATE INDEX cve_records_search_idx ON public.cve_records USING gin (to_tsvector('english', title || ' ' || description));