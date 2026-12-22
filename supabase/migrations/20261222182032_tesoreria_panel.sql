-- Datos de cheques para el editor original, sin leer el resto del libro.
create function privado.cheques_panel() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(ch.id,jsonb_strip_nulls(jsonb_build_object(
 'issuer',ch.librador,'received',ch.recibido_de,'beneficiary',ch.beneficiario,'account',e.nombre,
 'settlementAccount',b.nombre,'settlementDate',m.fecha,'bankMovement',m.id,
 'operationId',case when 'comercio.ver'=any(privado.capacidades()) then p.id end))),'{}')
 from negocio.cheques ch left join negocio.cuentas e on e.id=ch.cuenta_emisora_id
 left join negocio.pagos p on p.cheque_id=ch.id left join negocio.acreditaciones a on a.pago_id=p.id
 left join negocio.movimientos_caja m on m.id=a.movimiento_id left join negocio.cuentas b on b.id=m.cuenta_id
 where 'caja.ver'=any(privado.capacidades())
$$;
create function api.cheques_panel() returns jsonb language sql stable security invoker set search_path='' return privado.cheques_panel();
grant create on schema privado to yensen_runtime;
alter function privado.cheques_panel owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.cheques_panel,api.cheques_panel from public,anon;
grant execute on function privado.cheques_panel,api.cheques_panel to authenticated;
