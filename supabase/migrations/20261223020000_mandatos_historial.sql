-- Gestión edita solo los atributos enviados. Mantener una persona con todos sus roles.
create or replace function privado.editar_contacto(clave uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p negocio.personas; roles text[]; base jsonb; req privado.solicitudes;
 actor_id uuid:=privado.actor(); firma text:=encode(sha256(convert_to(datos::text,'UTF8')),'hex');
begin
 if actor_id is null or not privado.capacidades() @> array['personas.ver','personas.editar'] then raise insufficient_privilege;end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'panel.contacto',clave,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes s where s.usuario_id=actor_id and s.accion='panel.contacto' and s.clave=editar_contacto.clave;
  if req.huella<>firma then raise exception 'conflicto';end if;
  return req.resultado;
 end if;
 select * into strict p from negocio.personas where id=(datos->>'id')::uuid and deleted_at is null for update;
 select array_agg(rol order by rol) into roles from negocio.roles_persona where persona_id=p.id and deleted_at is null;
 if not coalesce(roles && array['taller','cliente'],false) then raise insufficient_privilege; end if;
 base:=jsonb_build_object('name',p.nombre,'phone',p.telefono,'city',p.localidad,'tax',p.documento_fiscal,'note',p.notas)||datos;
 req.resultado:=privado.guardar('editar',clave,jsonb_build_object('id',p.id,'version',datos->'version','roles',roles,'tipo',p.tipo,
 'notas',nullif(base->>'note',''),'nombre',base->>'name','telefono',nullif(base->>'phone',''),
 'documento_fiscal',nullif(base->>'tax',''),'localidad',nullif(base->>'city','')));
 update privado.solicitudes set resultado=req.resultado where id=req.id;
 return req.resultado;
end $$;

-- La clave identifica el intento completo, incluido el adjunto. El archivo se
-- almacena antes de la RPC y solo se puede leer tras confirmar el vínculo.
create or replace function privado.acuerdo_panel(clave uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=privado.actor(); caps text[]:=privado.capacidades();
 r jsonb; m negocio.mandatos; p negocio.personas; documento uuid; req privado.solicitudes;
 archivo uuid:=coalesce((datos->>'pdf_id')::uuid,clave);
 ruta_pdf text:=archivo::text||'/'||archivo::text||'.pdf';
 tamano_pdf bigint:=(datos->>'tamano_pdf')::bigint;
 firma text:=encode(sha256(convert_to(datos::text,'UTF8')),'hex');
begin
 if actor_id is null or not caps @> array['stock.ver','mandatos.gestionar','personas.ver']
 or (tamano_pdf is not null and not 'mandatos.ver_documentos'=any(caps))
 or (datos ? 'telefono' and not 'personas.editar'=any(caps)) then raise insufficient_privilege; end if;
 if clave is null or jsonb_typeof(datos) is distinct from 'object'
 or (datos ? 'pdf_id' and tamano_pdf is null) then raise invalid_parameter_value; end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'panel.acuerdo',clave,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes s where s.usuario_id=actor_id and s.accion='panel.acuerdo' and s.clave=acuerdo_panel.clave;
  if req.huella<>firma then raise exception 'conflicto';end if;
  return req.resultado;
 end if;
 if tamano_pdf is not null and not privado.pdf_valido(ruta_pdf,archivo,tamano_pdf) then raise insufficient_privilege; end if;
 if datos ? 'mandato_id' then
  if datos-array['mandato_id','version','version_titular','telefono','referencia','tamano_pdf','pdf_id']<>'{}'::jsonb
  or (tamano_pdf is null and not datos ?| array['telefono','referencia']) then raise invalid_parameter_value; end if;
  select * into m from negocio.mandatos where id=(datos->>'mandato_id')::uuid and estado='activo' for update;
  if not found or m.hasta<privado.hoy() or m.version is distinct from (datos->>'version')::bigint then raise exception 'conflicto';end if;
  if datos ? 'telefono' then
   select * into strict p from negocio.personas where id=m.titular_id and deleted_at is null for update;
   perform privado.guardar('editar',clave,jsonb_build_object('id',p.id,'version',datos->'version_titular',
    'roles',array(select rol from negocio.roles_persona where persona_id=p.id and deleted_at is null order by rol),
    'tipo',p.tipo,'notas',p.notas,'nombre',p.nombre,'telefono',nullif(datos->>'telefono',''),
    'documento_fiscal',p.documento_fiscal,'localidad',p.localidad));
  end if;
  if datos ? 'referencia' then m.referencia:=nullif(trim(datos->>'referencia'),''); end if;
  r:=jsonb_build_object('id',m.id);
 else
  if datos->>'tipo' is distinct from 'mandato' or datos ? 'id' or tamano_pdf is null then raise invalid_parameter_value; end if;
  r:=privado.guardar_unidad(clave,datos);
  select * into strict m from negocio.mandatos where ingreso_id=(r->>'id')::uuid and estado='activo' for update;
 end if;
 if tamano_pdf is not null then
  insert into negocio.documentos_mandato(mandato_id,ruta,nombre,tamano,created_by,updated_by)
  values(m.id,ruta_pdf,'Acuerdo Yensen.pdf',tamano_pdf,actor_id,actor_id) returning id into documento;
  insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios)
  values(actor_id,req.id,'adjuntar','documentos_mandato',documento,jsonb_build_object('mandato',m.id));
 end if;
 update negocio.mandatos set referencia=m.referencia,version=version+1,updated_by=actor_id,updated_at=now() where id=m.id;
 insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios)
 values(actor_id,req.id,'panel.cambio','panel.mandatos',m.id,jsonb_build_object('antes','{}'::jsonb,'despues',
  jsonb_strip_nulls(jsonb_build_object('agreement',case when datos ? 'referencia' then 'Referencia actualizada' end,
  'phone',case when datos ? 'telefono' then 'Actualizado' end,'attachment',case when documento is not null then 'PDF adjuntado' end))));
 update privado.solicitudes set resultado=r where id=req.id;
 return r;
end $$;

create or replace function privado.historial_panel(registro uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades();
begin
 if not 'auditoria.ver'=any(caps) then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(x),'[]') from (
 select a.created_at as time,u_actor.nombre as author,
 case when a.tabla='panel.ingresos_stock' and a.cambios#>>'{despues,state}'='Fuera de stock' then
  (select retiro.motivo from privado.auditoria retiro where retiro.tabla='ingresos_stock' and retiro.registro_id=a.registro_id
   and retiro.accion='retirar' and retiro.created_at=a.created_at and retiro.usuario_id=a.usuario_id limit 1)
 end as reason,jsonb_build_object('v',a.cambios->'antes') as previous,
 jsonb_build_object('v',a.cambios->'despues') as current
 from privado.auditoria a join privado.usuarios u_actor on u_actor.id=a.usuario_id where a.accion='panel.cambio' and (
 (a.registro_id=registro and (
 (a.tabla='panel.personas' and 'personas.ver'=any(caps) and exists(select from negocio.personas where id=registro and deleted_at is null))
 or (a.tabla='panel.cheques' and 'caja.ver'=any(caps))
 or (a.tabla='panel.mandatos' and caps @> array['stock.ver','mandatos.gestionar','personas.ver'])))
 or ('stock.ver'=any(caps) and exists(select from negocio.ingresos_stock i join negocio.vehiculos u on u.id=i.vehiculo_id
 where i.id=registro and u.deleted_at is null and ((a.tabla='panel.ingresos_stock' and a.registro_id=i.id)
 or (a.tabla='panel.vehiculos' and a.registro_id=u.id)
 or (a.tabla='panel.publicaciones' and exists(select from negocio.publicaciones where id=a.registro_id and ingreso_id=i.id))))))
 order by a.created_at desc,a.id limit 50) x);
end $$;
