-- Storage for the AI/NLP processing pipeline: extracted entities, an
-- explainable risk-assessment breakdown, and a semantic embedding used for
-- historical correlation (pgvector fills the role FAISS plays in the
-- reference architecture, but native to Postgres/Supabase).

CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE public.cyber_incidents
  ADD COLUMN IF NOT EXISTS entities jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS risk_assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS embedding vector(384),
  ADD COLUMN IF NOT EXISTS ai_processed_at timestamptz;

-- ivfflat index for fast approximate cosine similarity search. Safe to
-- create even on a near-empty table; it just won't be well-tuned until
-- there's meaningful data (Postgres will still use it correctly).
CREATE INDEX IF NOT EXISTS cyber_incidents_embedding_idx
  ON public.cyber_incidents
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- RPC used by the correlation pipeline to find the most semantically similar
-- past incidents to a given embedding — the same role FAISS plays, exposed
-- as a normal Postgres function so it's callable via supabase-js .rpc().
CREATE OR REPLACE FUNCTION public.match_similar_incidents(
  query_embedding vector(384),
  exclude_id text,
  match_count int DEFAULT 5
)
RETURNS TABLE (
  id text,
  title text,
  similarity float
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    id,
    title,
    1 - (embedding <=> query_embedding) AS similarity
  FROM public.cyber_incidents
  WHERE embedding IS NOT NULL
    AND id <> exclude_id
  ORDER BY embedding <=> query_embedding
  LIMIT match_count;
$$;

GRANT EXECUTE ON FUNCTION public.match_similar_incidents(vector(384), text, int) TO anon, authenticated, service_role;
