-- Only the admin deletes a project; its photos go with it.
-- A project that has revisions cannot be deleted first (origem_id has no cascade on purpose).
create policy obras_delete on public.obras for delete to authenticated
  using ((select private.papel_atual()) = 'admin');
grant delete on public.obras to authenticated;

create policy fotos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (select private.papel_atual()) = 'admin');
