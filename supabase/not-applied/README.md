# Not in the live migration history

These files were in `supabase/migrations/` but were never recorded in the live
database's `supabase_migrations.schema_migrations`. They are kept here, outside
`supabase/migrations/`, so the Supabase GitHub integration can't apply them to
production on a merge. `supabase/migrations/` now matches the live history exactly.

- `drop_case_studies` drops `public.client_case_studies`. The app now uses
  `case_studies`, but check the old table for data before running it by hand.
- The outreach files duplicate `supabase-migration-053/054/055-*.sql` at the repo root.
