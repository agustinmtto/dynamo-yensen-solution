-- Conservar todos los roles y datos internos que el editor del prototipo no muestra.
create function privado.editar_contacto(clave uuid,datos jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare p negocio.personas; roles text[];
begin
 if not privado.capacidades() @> array['personas.ver','personas.editar'] then raise insufficient_privilege;end if;
 select * into strict p from negocio.personas where id=(datos->>'id')::uuid and deleted_at is null for update;
 select array_agg(rol) into roles from negocio.roles_persona where persona_id=p.id and deleted_at is null;
 if not (roles && array['taller','cliente']) then raise insufficient_privilege; end if;
 return privado.guardar('editar',clave,jsonb_build_object('id',p.id,'version',datos->'version','roles',roles,'tipo',p.tipo,
 'notas',p.notas,'nombre',datos->>'name','telefono',datos->>'phone','documento_fiscal',datos->>'tax','localidad',datos->>'city'));
end $$;

create function privado.guardar_unidad(clave uuid,datos jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; a negocio.publicaciones; f jsonb; ingreso uuid;
begin
 r:=privado.unidad_panel(clave,datos);
 ingreso:=(r->>'id')::uuid;
 select * into a from negocio.publicaciones where ingreso_id=ingreso and estado<>'retirado' for update;
 if a.id is null and (datos ? 'foto_id' or datos->>'estado_panel'='Disponible') then
  f:=privado.editar_publicacion('guardar',clave,jsonb_build_object('version',0,'ingreso_id',ingreso,
    'descripcion',concat_ws(' ',datos->>'marca',datos->>'modelo')));
  a.id:=(f->>'id')::uuid;a.version:=1;a.estado:='borrador';
 end if;
 if datos ? 'foto_id' then
  f:=privado.editar_publicacion('foto',clave,jsonb_build_object('id',a.id,'version',a.version,'ingreso_id',ingreso,'foto_id',datos->>'foto_id'));
  a.version:=(f->>'version')::bigint;
 end if;
 if datos->>'estado_panel'='Disponible' and a.estado='borrador' then
  perform privado.editar_publicacion('publicar',clave,jsonb_build_object('id',a.id,'version',a.version,'ingreso_id',ingreso));
 end if;
 return r;
end $$;
create function api.editar_contacto(clave uuid,datos jsonb) returns jsonb language sql security invoker set search_path='' return privado.editar_contacto(clave,datos);
create or replace function api.unidad_panel(clave uuid,datos jsonb) returns jsonb language sql security invoker set search_path='' return privado.guardar_unidad(clave,datos);
grant create on schema privado to yensen_runtime;
alter function privado.editar_contacto owner to yensen_runtime;
alter function privado.guardar_unidad owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.editar_contacto,api.editar_contacto,privado.guardar_unidad from public,anon;
grant execute on function privado.editar_contacto,api.editar_contacto,privado.guardar_unidad to authenticated;
