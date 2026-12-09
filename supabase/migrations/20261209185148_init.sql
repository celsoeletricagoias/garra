-- Initial schema: team allowlist (membros), projects (obras) and the private photo bucket.
-- RLS is on for every table: only listed members can read or change data.

create schema if not exists private;
grant usage on schema private to authenticated;

create table public.membros (
  user_id uuid primary key references auth.users (id) on delete cascade,
  papel text not null default 'engenheiro' check (papel in ('admin', 'engenheiro', 'tecnico')),
  criado_em timestamptz not null default now()
);
alter table public.membros enable row level security;

-- security definer so policies can read membros without recursing into its own RLS;
-- lives in a schema the Data API does not expose
create function private.papel_atual() returns text
language sql stable security definer set search_path = ''
as $$ select papel from public.membros where user_id = (select auth.uid()) $$;
revoke execute on function private.papel_atual() from public, anon;
grant execute on function private.papel_atual() to authenticated;

create policy membros_select on public.membros for select to authenticated
  using ((select private.papel_atual()) is not null);

create table public.obras (
  id uuid primary key default gen_random_uuid(),
  cliente text not null check (char_length(cliente) between 1 and 200),
  endereco text not null default '' check (char_length(endereco) <= 300),
  dados jsonb not null check (jsonb_typeof(dados) = 'object'),
  status text not null default 'rascunho' check (status in ('rascunho', 'aprovado')),
  revisao integer not null default 0 check (revisao >= 0),
  origem_id uuid references public.obras (id),
  criado_por uuid not null default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  aprovado_por uuid references auth.users (id),
  aprovado_em timestamptz
);
create index obras_criado_em_idx on public.obras (criado_em desc);
create index obras_origem_id_idx on public.obras (origem_id);
alter table public.obras enable row level security;

create policy obras_select on public.obras for select to authenticated
  using ((select private.papel_atual()) is not null);
create policy obras_insert on public.obras for insert to authenticated
  with check (
    (select private.papel_atual()) is not null
    and status = 'rascunho'
    and criado_por = (select auth.uid())
  );
-- approved projects are frozen: a change becomes a new revision (insert)
create policy obras_update on public.obras for update to authenticated
  using ((select private.papel_atual()) is not null and status = 'rascunho')
  with check ((select private.papel_atual()) is not null);
-- no delete policy: projects are kept for the record

create function public.obras_antes_de_atualizar() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.id := old.id;
  new.revisao := old.revisao;
  new.origem_id := old.origem_id;
  new.criado_por := old.criado_por;
  new.criado_em := old.criado_em;
  new.atualizado_em := now();
  if new.status = 'aprovado' and old.status = 'rascunho' then
    if coalesce(private.papel_atual(), '') not in ('admin', 'engenheiro') then
      raise exception 'Somente engenheiro ou admin aprova projeto';
    end if;
    new.aprovado_por := auth.uid();
    new.aprovado_em := now();
  else
    new.aprovado_por := old.aprovado_por;
    new.aprovado_em := old.aprovado_em;
  end if;
  return new;
end
$$;
create trigger obras_antes_de_atualizar before update on public.obras
  for each row execute function public.obras_antes_de_atualizar();

revoke all on public.membros, public.obras from anon, authenticated;
grant select on public.membros to authenticated;
grant select, insert, update on public.obras to authenticated;

-- keep-alive target for the Worker cron: anon may call it, it touches no data
create function public.ping() returns boolean
language sql stable set search_path = ''
as $$ select true $$;
grant execute on function public.ping() to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 15728640, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy fotos_select on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (select private.papel_atual()) is not null);
create policy fotos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (select private.papel_atual()) is not null);

-- first admin (created by the owner in the Supabase dashboard)
insert into public.membros (user_id, papel)
values ('1327c3ae-b843-4001-9576-839f4051e630', 'admin')
on conflict (user_id) do nothing;
