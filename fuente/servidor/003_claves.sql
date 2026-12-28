-- Claves de servicios externos, cifradas en Vault. Solo las lee y escribe el servidor.
create or replace function public.atlas_clave(nombre text, valor text default null) returns text language plpgsql security definer set search_path='' as
$$ declare i uuid; n text:='atlas_'||nombre; begin
  if nombre not in ('GEMINI_API_KEY','FIRECRAWL_API_KEY','ANTHROPIC_API_KEY','RESEND_API_KEY') then raise exception 'clave desconocida'; end if;
  if valor is not null then
    select s.id into i from vault.secrets s where s.name=n;
    if i is null then perform vault.create_secret(valor,n); else perform vault.update_secret(i,valor); end if;
    return null;
  end if;
  return (select d.decrypted_secret from vault.decrypted_secrets d where d.name=n); end $$;
revoke all on function public.atlas_clave(text,text) from public, anon, authenticated;
grant execute on function public.atlas_clave(text,text) to service_role;
