-- Preview databases start empty. Production already has public.leads, so this is a
-- no-op there (and production won't re-run this version). Moved here from
-- 20261105203820_ensure_leads_for_outreach, which the live database never recorded.
CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid()
);
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.leads FROM anon, authenticated, PUBLIC;

ALTER TABLE leads ADD COLUMN IF NOT EXISTS consultation_booked_at TIMESTAMPTZ;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;
