-- ATLAS: datos privados por persona. Solo entran los correos de la lista.
create schema if not exists privado;
revoke all on schema privado from anon, authenticated;
create table privado.permitidos(email text primary key);
create table privado.ajustes(k text primary key, v text not null);
insert into privado.ajustes values('secreto_vigia', encode(extensions.gen_random_bytes(32),'hex'));
create or replace function public.atlas_permitido() returns boolean language sql stable security definer set search_path='' as
$$ select exists(select 1 from privado.permitidos p where lower(p.email)=lower(coalesce((select auth.jwt()->>'email'),''))) $$;
revoke all on function public.atlas_permitido() from public, anon;
grant execute on function public.atlas_permitido() to authenticated;
-- La cuenta se crea con un código de alta de un solo uso; después no entra nadie más
insert into privado.ajustes values('codigo_alta', upper(encode(extensions.gen_random_bytes(5),'hex')));
create or replace function privado.solo_permitidos() returns trigger language plpgsql security definer set search_path='' as
$$ declare usado text; begin
  if exists(select 1 from privado.permitidos p where lower(p.email)=lower(new.email)) then return new; end if;
  if tg_op='INSERT' and new.email is not null then
    delete from privado.ajustes a where a.k='codigo_alta' and a.v=upper(trim(coalesce(new.raw_user_meta_data->>'codigo',''))) returning a.v into usado;
    if usado is not null then insert into privado.permitidos values(lower(new.email)); new.raw_user_meta_data=new.raw_user_meta_data-'codigo'; return new; end if;
  end if;
  raise exception 'Este ATLAS es privado'; end $$;
revoke all on function privado.solo_permitidos() from public;
create trigger atlas_solo_permitidos before insert or update of email on auth.users for each row execute function privado.solo_permitidos();
create table public.atlas_docs(
  uid uuid not null references auth.users(id) on delete cascade,
  k text not null check(length(k)<200), v jsonb, t bigint not null, borrado boolean not null default false,
  upd timestamptz not null default clock_timestamp(), primary key(uid,k));
create index on public.atlas_docs(uid,upd);
-- Si llega un cambio más viejo que el guardado, se descarta
create or replace function privado.gana_nuevo() returns trigger language plpgsql set search_path='' as
$$ begin if tg_op='UPDATE' and new.t<old.t then return null; end if; new.upd=clock_timestamp(); return new; end $$;
create trigger atlas_gana_nuevo before insert or update on public.atlas_docs for each row execute function privado.gana_nuevo();
alter table public.atlas_docs enable row level security;
revoke all on public.atlas_docs from anon, authenticated;
grant select, insert, update on public.atlas_docs to authenticated;
grant all on public.atlas_docs to service_role;
create policy "cada uno lo suyo" on public.atlas_docs for all to authenticated
  using(uid=(select auth.uid()) and (select public.atlas_permitido())) with check(uid=(select auth.uid()) and (select public.atlas_permitido()));
create table public.atlas_push(uid uuid not null references auth.users(id) on delete cascade, endpoint text primary key, sub jsonb not null, creado timestamptz default now());
alter table public.atlas_push enable row level security; -- sin políticas: solo el servidor
create index on public.atlas_push(uid);
revoke all on public.atlas_push from anon, authenticated;
grant all on public.atlas_push to service_role;
-- Lectura de ajustes privados, solo para el servidor
create or replace function public.atlas_ajuste(clave text, valor text default null) returns text language plpgsql security definer set search_path='' as
$$ begin if valor is not null then insert into privado.ajustes values(clave,valor) on conflict(k) do nothing; end if; return (select a.v from privado.ajustes a where a.k=clave); end $$;
revoke all on function public.atlas_ajuste(text,text) from public, anon, authenticated;
grant execute on function public.atlas_ajuste(text,text) to service_role;
insert into storage.buckets(id,name,public,file_size_limit) values('adjuntos','adjuntos',false,52428800);
create policy "adjuntos propios" on storage.objects for all to authenticated
  using(bucket_id='adjuntos' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.atlas_permitido()))
  with check(bucket_id='adjuntos' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.atlas_permitido()));
create extension if not exists pg_cron; create extension if not exists pg_net;
