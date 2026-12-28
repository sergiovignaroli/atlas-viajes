-- Entrada con un código de 6 números enviado por correo. Vence a los 10 minutos y admite 5 intentos. Hasta 10 códigos por día.
create table privado.codigos(email text primary key, huella text not null, vence timestamptz not null, intentos int not null default 0, pedido timestamptz not null default now(), dia date not null default current_date, pedidos int not null default 1);
create or replace function public.atlas_codigo_crea(correo text) returns text language plpgsql security definer set search_path='' as
$$ declare c text; e text:=lower(trim(correo)); begin
  if not exists(select 1 from privado.permitidos p where lower(p.email)=e) then return null; end if;
  if exists(select 1 from privado.codigos k where k.email=e and k.pedido>now()-interval '60 seconds') then return 'espera'; end if;
  if exists(select 1 from privado.codigos k where k.email=e and k.dia=current_date and k.pedidos>=10) then return 'tope'; end if;
  c:=lpad((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint % 1000000)::text,6,'0');
  insert into privado.codigos values(e,encode(extensions.digest(e||':'||c,'sha256'),'hex'),now()+interval '10 minutes',0,now(),current_date,1)
    on conflict(email) do update set pedidos=case when privado.codigos.dia=current_date then privado.codigos.pedidos+1 else 1 end,dia=current_date,huella=excluded.huella,vence=excluded.vence,intentos=0,pedido=now();
  return c; end $$;
create or replace function public.atlas_codigo_usa(correo text, codigo text) returns boolean language plpgsql security definer set search_path='' as
$$ declare e text:=lower(trim(correo)); h text; begin
  update privado.codigos k set intentos=k.intentos+1 where k.email=e and k.vence>now() and k.intentos<5 returning k.huella into h;
  if h is null or h<>encode(extensions.digest(e||':'||trim(codigo),'sha256'),'hex') then return false; end if;
  update privado.codigos k set vence=now() where k.email=e; return true; end $$;
revoke all on function public.atlas_codigo_crea(text), public.atlas_codigo_usa(text,text) from public, anon, authenticated;
grant execute on function public.atlas_codigo_crea(text), public.atlas_codigo_usa(text,text) to service_role;
