-- Daily lead finder: per-search stats (learning) and per-run log (Google free-tier guard).
CREATE TABLE IF NOT EXISTS public.prospector_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trade text NOT NULL,
  city text NOT NULL,
  runs int NOT NULL DEFAULT 0,
  found int NOT NULL DEFAULT 0,
  new_leads int NOT NULL DEFAULT 0,
  top_fit int NOT NULL DEFAULT 0,
  with_email int NOT NULL DEFAULT 0,
  last_run_at timestamptz,
  UNIQUE (trade, city)
);
CREATE TABLE IF NOT EXISTS public.prospector_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at timestamptz NOT NULL DEFAULT now(),
  searches int NOT NULL,
  found int NOT NULL,
  new_leads int NOT NULL,
  top_fit int NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}'
);
ALTER TABLE public.prospector_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prospector_runs ENABLE ROW LEVEL SECURITY;
