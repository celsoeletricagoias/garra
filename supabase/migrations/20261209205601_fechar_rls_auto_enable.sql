-- Supabase's ensure_rls event trigger function: it only runs as an event trigger, so no API role needs EXECUTE.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
