-- Live-ingested Rapid7 "Vulnerabilities and Exploits" blog posts, pulled from
-- https://blog.rapid7.com/rss/ by the external feed sync job. These are stored
-- separately from the curated seed archive (src/data/rapid7_blogs.json) and
-- merged with it at query time so the app keeps working even before the first
-- sync runs.
CREATE TABLE public.rapid7_posts (
  slug text PRIMARY KEY,
  url text NOT NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  technical text NOT NULL DEFAULT '',
  mitigation text NOT NULL DEFAULT '',
  published timestamptz NOT NULL DEFAULT now(),
  author text NOT NULL DEFAULT 'Rapid7',
  cves jsonb NOT NULL DEFAULT '[]'::jsonb,
  cvss numeric,
  severity text NOT NULL DEFAULT 'Info',
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  source text NOT NULL DEFAULT 'Rapid7 Blog Live Feed',
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.rapid7_posts TO anon;
GRANT SELECT ON public.rapid7_posts TO authenticated;
GRANT ALL ON public.rapid7_posts TO service_role;

ALTER TABLE public.rapid7_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Rapid7 live posts are publicly readable"
  ON public.rapid7_posts FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE INDEX rapid7_posts_published_idx ON public.rapid7_posts (published DESC);
CREATE INDEX rapid7_posts_severity_idx ON public.rapid7_posts (severity);

-- Tracks the last time each external source was synced, and a short summary,
-- so the UI can show "Active" / "Last synced Xm ago" without extra plumbing.
CREATE TABLE public.feed_sync_status (
  source text PRIMARY KEY,
  last_synced_at timestamptz,
  last_result jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'idle'
);

GRANT SELECT ON public.feed_sync_status TO anon;
GRANT SELECT ON public.feed_sync_status TO authenticated;
GRANT ALL ON public.feed_sync_status TO service_role;

ALTER TABLE public.feed_sync_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Feed sync status is publicly readable"
  ON public.feed_sync_status FOR SELECT
  TO anon, authenticated
  USING (true);

INSERT INTO public.feed_sync_status (source, status) VALUES
  ('cve.org', 'idle'),
  ('rapid7', 'idle');
