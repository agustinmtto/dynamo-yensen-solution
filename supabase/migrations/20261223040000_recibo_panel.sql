-- Un operador puede consultar si su propio intento llegó al commit.
-- No se devuelve el registro, la carga ni el módulo.
create function privado.peticion_confirmada(p_clave uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from privado.solicitudes s
    where s.usuario_id=privado.actor() and s.clave=p_clave and s.resultado is not null
  )
$$;
grant create on schema privado to yensen_runtime;
alter function privado.peticion_confirmada owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
create function api.peticion_confirmada(p_clave uuid) returns boolean
language sql stable security invoker set search_path=''
return privado.peticion_confirmada(p_clave);
revoke all on function privado.peticion_confirmada, api.peticion_confirmada from public,anon;
grant execute on function privado.peticion_confirmada, api.peticion_confirmada to authenticated;
