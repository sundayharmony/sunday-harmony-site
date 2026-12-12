REVOKE ALL ON TABLE public.staff_todos FROM anon, authenticated, PUBLIC;
GRANT ALL ON TABLE public.staff_todos TO service_role;
