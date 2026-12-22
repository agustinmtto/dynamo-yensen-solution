-- El ingreso nuevo aún no tiene mandato al subir el archivo. Usar la clave de solicitud
-- como prefijo privado y autorizar descargas solo por vínculo confirmado.
create or replace function privado.acceso_pdf(archivo text,subir boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select privado.capacidades() @> array['stock.ver','mandatos.ver_documentos'] and case when subir then
 'mandatos.gestionar'=any(privado.capacidades()) and archivo ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$' and
 (split_part(archivo,'/',2)=split_part(archivo,'/',1)||'.pdf' or exists(
 select from negocio.mandatos m join negocio.ingresos_stock i on i.id=m.ingreso_id join negocio.vehiculos v on v.id=i.vehiculo_id
 where m.id::text=split_part(archivo,'/',1) and v.deleted_at is null))
 else exists(select from negocio.documentos_mandato d join negocio.mandatos m on m.id=d.mandato_id
 join negocio.ingresos_stock i on i.id=m.ingreso_id join negocio.vehiculos v on v.id=i.vehiculo_id
 where d.ruta=archivo and d.deleted_at is null and v.deleted_at is null) end
$$;

create function privado.acuerdo_panel(clave uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=privado.actor(); r jsonb; m negocio.mandatos; documento uuid;
 ruta_pdf text:=clave::text||'/'||clave::text||'.pdf'; tamano_pdf bigint:=(datos->>'tamano_pdf')::bigint;
begin
 if actor_id is null or not privado.capacidades() @> array['stock.ver','mandatos.gestionar','mandatos.ver_documentos']
 or clave is null or tamano_pdf is null or not privado.pdf_valido(ruta_pdf,clave,tamano_pdf) then raise insufficient_privilege; end if;
 if datos ? 'mandato_id' then
  select * into strict m from negocio.mandatos where id=(datos->>'mandato_id')::uuid and estado='activo' for update;
  if m.version is distinct from (datos->>'version')::bigint then raise exception 'conflicto';end if;
  r:=jsonb_build_object('id',m.id);
 else
  if datos->>'tipo' is distinct from 'mandato' or datos ? 'id' then raise invalid_parameter_value; end if;
  r:=privado.guardar_unidad(clave,datos);
  select * into strict m from negocio.mandatos where ingreso_id=(r->>'id')::uuid and estado='activo' for update;
 end if;
 insert into negocio.documentos_mandato(mandato_id,ruta,nombre,tamano,created_by,updated_by)
 values(m.id,ruta_pdf,'Acuerdo Yensen.pdf',tamano_pdf,actor_id,actor_id) returning id into documento;
 update negocio.mandatos set version=version+1,updated_by=actor_id,updated_at=now() where id=m.id;
 insert into privado.auditoria(usuario_id,accion,tabla,registro_id,cambios)
 values(actor_id,'adjuntar','documentos_mandato',documento,jsonb_build_object('mandato',m.id));
 return r;
end $$;

create function privado.archivos_panel() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'documentos',case when privado.capacidades() @> array['stock.ver','mandatos.ver_documentos','mandatos.gestionar']
 then (select jsonb_object_agg(mandato_id,ruta order by created_at,id) from negocio.documentos_mandato where deleted_at is null) end,
 'fotos',case when 'stock.ver'=any(privado.capacidades()) then
 (select jsonb_object_agg(a.ingreso_id,f.id order by f.posicion desc) from negocio.fotos_publicacion f
 join negocio.publicaciones a on a.id=f.publicacion_id join privado.oferta o on o.id=a.id where f.deleted_at is null) end)
$$;
create function api.acuerdo_panel(clave uuid,datos jsonb) returns jsonb language sql security invoker set search_path='' return privado.acuerdo_panel(clave,datos);
create function api.archivos_panel() returns jsonb language sql stable security invoker set search_path='' return privado.archivos_panel();
grant create on schema privado to yensen_runtime;
alter function privado.acuerdo_panel owner to yensen_runtime;
alter function privado.archivos_panel owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.acuerdo_panel,privado.archivos_panel,api.acuerdo_panel,api.archivos_panel from public,anon;
grant execute on function privado.acuerdo_panel,privado.archivos_panel,api.acuerdo_panel,api.archivos_panel to authenticated;
