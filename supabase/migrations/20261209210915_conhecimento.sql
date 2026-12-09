-- Company facts confirmed by the admin in the IA Garra chat; the Worker sends them with every new conversation.
create table public.conhecimento (
  id uuid primary key default gen_random_uuid(),
  fato text not null check (char_length(fato) between 1 and 500),
  criado_por uuid not null default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now()
);
create index conhecimento_criado_em_idx on public.conhecimento (criado_em);
alter table public.conhecimento enable row level security;

create policy conhecimento_select on public.conhecimento for select to authenticated
  using ((select private.papel_atual()) is not null);
create policy conhecimento_insert on public.conhecimento for insert to authenticated
  with check ((select private.papel_atual()) = 'admin' and criado_por = (select auth.uid()));
create policy conhecimento_delete on public.conhecimento for delete to authenticated
  using ((select private.papel_atual()) = 'admin');

revoke all on public.conhecimento from anon, authenticated;
grant select, insert, delete on public.conhecimento to authenticated;
