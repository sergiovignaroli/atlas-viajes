-- Reloj de la vigilancia (hora UTC). __URL__ se reemplaza por la del proyecto.
create or replace function privado.llama_vigia(parte text, completo boolean) returns bigint language sql security definer set search_path='' as
$$ select net.http_post(url:='__URL__/functions/v1/atlas', body:=jsonb_build_object('parte',parte,'completo',completo),
  headers:=jsonb_build_object('content-type','application/json','x-vigia',(select v from privado.ajustes where k='secreto_vigia')), timeout_milliseconds:=150000) $$;
select cron.schedule('atlas-mundo-completo','17 10 * * *',$$select privado.llama_vigia('mundo',true)$$);
select cron.schedule('atlas-mundo-liviano','17 1,16,20 * * *',$$select privado.llama_vigia('mundo',false)$$);
select cron.schedule('atlas-rutas','41 10,16,22 * * *',$$select privado.llama_vigia('rutas',false)$$);
