-- El libro solo ofrece anulación si la operación cumple las mismas reglas que el comando.
create function privado.acciones_panel() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades(); anulables jsonb:='{}';
begin
 if privado.actor() is null then raise insufficient_privilege; end if;
 if caps @> array['comercio.ver','caja.ver','pagos.anular'] then
  select coalesce(jsonb_object_agg(a.movimiento_id,p.id),'{}'::jsonb) into anulables
  from negocio.pagos p join negocio.acreditaciones a on a.pago_id=p.id
  join negocio.movimientos_caja m on m.id=a.movimiento_id and m.clase='operacion'
  join negocio.cuentas c on c.id=m.cuenta_id and c.deleted_at is null
  where privado.pago_simple(p);
 end if;
 return jsonb_build_object('permissions',caps,'anulables',anulables);
end $$;
grant create on schema privado to yensen_runtime;
alter function privado.acciones_panel owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.acciones_panel from public,anon;
grant execute on function privado.acciones_panel to authenticated;

create or replace function api.panel() returns jsonb language sql stable security invoker set search_path=''
 return privado.panel() || jsonb_build_object('vinculos',privado.vinculos_caja_panel()) || privado.acciones_panel();
