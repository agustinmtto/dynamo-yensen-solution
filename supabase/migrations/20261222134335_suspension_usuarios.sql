-- Comparte el bloqueo de asignar permisos. Impedir la suspensión propia
-- preserva al menos un administrador activo aun con solicitudes simultáneas.
grant update(estado) on privado.usuarios to yensen_runtime;
create function privado.suspender(destino uuid, motivo text) returns void
language plpgsql security definer set search_path='' as $$
declare operador uuid;
begin
 perform pg_advisory_xact_lock(793313);
 operador := privado.actor();
 if not ('accesos.administrar'=any(privado.capacidades())) or operador=destino then
  raise insufficient_privilege;
 end if;
 if motivo is null or length(trim(motivo)) not between 1 and 300 then raise invalid_parameter_value; end if;
 update privado.usuarios set estado='suspendido' where id=destino and estado='activo';
 if not found then raise exception 'usuario_inactivo'; end if;
 update privado.usuarios_permisos set deleted_at=now(),deleted_by=operador,delete_reason=motivo
 where usuario_id=destino and deleted_at is null;
 insert into privado.auditoria(usuario_id,accion,tabla,registro_id,motivo)
 values(operador,'suspender','usuarios',destino,motivo);
end $$;
create function api.suspender_usuario(destino uuid,motivo text) returns void
language sql security invoker set search_path='' as $$select privado.suspender($1,$2)$$;
grant create on schema privado to yensen_runtime;
alter function privado.suspender owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.suspender,api.suspender_usuario from public,anon;
grant execute on function privado.suspender,api.suspender_usuario to authenticated;
