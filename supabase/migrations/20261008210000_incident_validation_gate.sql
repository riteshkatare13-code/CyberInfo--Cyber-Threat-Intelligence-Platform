-- Backend upload validation metadata for PDF/URL incident submissions.
-- The gate is deterministic and runs before the incident row is inserted.
ALTER TABLE public.cyber_incidents
  ADD COLUMN IF NOT EXISTS validation_score integer CHECK (validation_score IS NULL OR (validation_score >= 0 AND validation_score <= 100)),
  ADD COLUMN IF NOT EXISTS indicators jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.cyber_incidents.validation_score IS
  '0-100 deterministic confidence score from the PDF/URL incident validation gate.';

COMMENT ON COLUMN public.cyber_incidents.indicators IS
  'Explainable validation signals matched in the uploaded incident report.';
