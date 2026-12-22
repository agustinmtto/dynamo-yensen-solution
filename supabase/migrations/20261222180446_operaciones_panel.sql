-- Resolver una cuenta y registrar el movimiento dentro de la misma transacción.
create function privado.movimiento_panel(clave uuid,datos jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cuenta uuid; nombre_cuenta text:=trim(datos->>'account'); es_caja boolean:=lower(nombre_cuenta)='caja';
begin
 if not privado.capacidades() @> array['caja.ver','caja.ajustar'] then raise insufficient_privilege;end if;
 select id into cuenta from negocio.cuentas where lower(nombre)=lower(nombre_cuenta) and deleted_at is null;
 if cuenta is null then
 cuenta:=(privado.operar_caja('cuenta',clave,jsonb_build_object('nombre',nombre_cuenta,'tipo',case when es_caja then 'caja' else 'banco' end,
 'banco',case when not es_caja then nombre_cuenta end))->>'id')::uuid;
 end if;
 return privado.operar_caja(case when datos->>'category'='Saldo inicial' then 'apertura' else 'ajuste' end,clave,
 jsonb_build_object('cuenta_id',cuenta,'fecha',datos->>'date','importe',datos->>'amount','sentido',lower(datos->>'operation'),
 'motivo',coalesce(nullif(trim(datos->>'name'),''),'Ajuste de caja')));
end $$;
create function api.movimiento_panel(clave uuid,datos jsonb) returns jsonb language sql security invoker set search_path='' return privado.movimiento_panel(clave,datos);
grant create on schema privado to yensen_runtime;
alter function privado.movimiento_panel owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.movimiento_panel,api.movimiento_panel from public,anon;
grant execute on function privado.movimiento_panel,api.movimiento_panel to authenticated;
