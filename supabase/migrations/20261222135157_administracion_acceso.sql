-- Rechazar tokens todavía no vencidos si Auth ya cerró la sesión.
-- El propietario solo consulta la sesión del propio JWT en auth.sessions.
create or replace function privado.identidad() returns uuid
language sql stable security definer set search_path='' as $$
 select s.user_id from auth.sessions s
 where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
$$;

create function privado.equipo() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not ('accesos.administrar'=any(privado.capacidades())) then
   raise insufficient_privilege;
 end if;
 return jsonb_build_object(
   'actor',privado.actor(),
   'permisos',(select jsonb_agg(jsonb_build_object('codigo',codigo,'descripcion',descripcion) order by codigo) from privado.permisos),
   'usuarios',(select jsonb_agg(jsonb_build_object(
     'id',u.id,'identidad',u.auth_user_id,'nombre',u.nombre,'estado',u.estado,
     'permisos',array(select p.codigo from privado.usuarios_permisos a
       join privado.permisos p on p.id=a.permiso_id
       where a.usuario_id=u.id and a.deleted_at is null order by p.codigo)
   ) order by u.nombre,u.id) from privado.usuarios u)
 );
end $$;

-- Solo un administrador activo puede asociar una identidad invitada.
-- Usar un lookup acotado para no otorgar acceso directo a auth.users.
create function privado.vincular_invitado(identidad uuid,nombre_usuario text) returns uuid
language plpgsql security definer set search_path='' as $$
declare nuevo uuid; operador uuid;
begin
 perform pg_advisory_xact_lock(793313);
 operador := privado.actor();
 if not ('accesos.administrar'=any(privado.capacidades())) then raise insufficient_privilege; end if;
 if not exists(select from auth.users where id=identidad and invited_at is not null and deleted_at is null)
 then raise invalid_parameter_value; end if;
 insert into privado.usuarios(auth_user_id,nombre) values(identidad,trim(nombre_usuario)) returning id into nuevo;
 insert into privado.auditoria(usuario_id,accion,tabla,registro_id)
 values(operador,'invitar','usuarios',nuevo);
 return nuevo;
end $$;

-- Aplicar cambios de permisos como una unidad. Rechazar ediciones obsoletas.
create function privado.actualizar_permisos(destino uuid, anteriores text[], nuevos text[]) returns void
language plpgsql security definer set search_path='' as $$
declare actuales text[]; codigo_actual text;
begin
 perform pg_advisory_xact_lock(793313);
 if not ('accesos.administrar'=any(privado.capacidades())) or destino=privado.actor()
 then raise insufficient_privilege; end if;
 if nuevos is null or anteriores is null or not exists(select from privado.usuarios where id=destino and estado='activo')
 or exists(select unnest(nuevos) except select codigo from privado.permisos)
 then raise invalid_parameter_value; end if;
 actuales := array(select p.codigo from privado.usuarios_permisos a join privado.permisos p on p.id=a.permiso_id
   where a.usuario_id=destino and a.deleted_at is null order by p.codigo);
 if not (actuales @> anteriores and actuales <@ anteriores) then raise exception 'conflicto'; end if;
 for codigo_actual in select codigo from privado.permisos
  where (codigo=any(actuales))<>(codigo=any(nuevos)) loop
   perform privado.asignar(destino,codigo_actual,codigo_actual=any(nuevos));
 end loop;
end $$;

create function api.equipo() returns jsonb language sql stable security invoker set search_path=''
as $$select privado.equipo()$$;
create function api.vincular_invitado(identidad uuid,nombre_usuario text) returns uuid
language sql security invoker set search_path='' as $$select privado.vincular_invitado($1,$2)$$;
create function api.actualizar_permisos(destino uuid,anteriores text[],nuevos text[]) returns void
language sql security invoker set search_path='' as $$select privado.actualizar_permisos($1,$2,$3)$$;

grant create on schema privado to yensen_runtime;
alter function privado.equipo owner to yensen_runtime;
alter function privado.actualizar_permisos owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.equipo,privado.actualizar_permisos,privado.vincular_invitado,
 api.equipo,api.actualizar_permisos,api.vincular_invitado from public,anon;
grant execute on function privado.equipo,privado.actualizar_permisos,privado.vincular_invitado,
 api.equipo,api.actualizar_permisos,api.vincular_invitado to authenticated;
