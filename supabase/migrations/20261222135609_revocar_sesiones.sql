-- Auth no cierra las sesiones existentes al bloquear el inicio de sesión.
-- Únicamente las sesiones efímeras del usuario suspendido se invalidan.
-- La FK de Auth elimina sus tokens de renovación. No se borra la identidad.
create function privado.cerrar_sesiones_suspendido() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from auth.sessions where user_id=new.auth_user_id;
 return new;
end $$;
revoke all on function privado.cerrar_sesiones_suspendido from public,anon,authenticated;
create trigger revocar_sesiones after update of estado on privado.usuarios
for each row when (new.estado='suspendido' and old.estado is distinct from new.estado)
execute function privado.cerrar_sesiones_suspendido();

-- El comando individual anterior también debe respetar la suspensión.
create function privado.validar_usuario_activo() returns trigger
language plpgsql set search_path='' as $$
begin
 if not exists(select from privado.usuarios where id=new.usuario_id and estado='activo')
 then raise exception 'usuario_inactivo'; end if;
 return new;
end $$;
revoke all on function privado.validar_usuario_activo from public,anon,authenticated;
create trigger validar_asignacion before insert on privado.usuarios_permisos
for each row execute function privado.validar_usuario_activo();
