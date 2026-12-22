-- Sin filtro, el libro incluye además el historial de las cuentas dadas de baja.
create or replace function api.listar_caja(cuenta_id_filtro uuid default null,
 pagina int default 0,vista text default 'libro') returns jsonb
 language sql stable security invoker set search_path='' as $$select privado.listar_caja($1,$2,$3)$$;
