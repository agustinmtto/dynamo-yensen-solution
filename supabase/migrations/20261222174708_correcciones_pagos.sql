insert into privado.permisos(codigo,descripcion) values ('pagos.anular','Revertir pagos y cobros simples');
grant update(estado) on negocio.pagos to yensen_runtime;

-- La reversión solo puede insertarse después de anular el pago dentro del mismo comando.
create or replace function privado.proteger_acreditacion() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='cheques' then
  if new.estado='anulado' and exists(select from negocio.pagos where cheque_id=new.id and estado='confirmado')
  then raise exception 'pago_vinculado'; end if;
 elsif exists(select from negocio.acreditaciones a join negocio.pagos p on p.id=a.pago_id
 where a.movimiento_id=new.reversa_de_id and p.estado='confirmado')
 then raise exception 'pago_vinculado'; end if;
 return new;
end $$;

create function privado.pago_simple(p negocio.pagos) returns boolean language sql stable set search_path='' as $$
 select p.estado='confirmado' and p.medio in ('efectivo','transferencia') and p.destino='yensen'
 and (p.concepto in ('trabajo','gasto','credito') or (p.concepto='cobro' and exists(
 select from negocio.planes l join negocio.ventas v on v.id=l.venta_id where l.id=p.plan_id and v.mandato_id is null)))
$$;
revoke all on function privado.pago_simple from public,anon,authenticated;
grant execute on function privado.pago_simple to yensen_runtime;

create function privado.anular_pago(pago uuid,clave_peticion uuid,razon text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=privado.actor(); req privado.solicitudes; p negocio.pagos; m negocio.movimientos_caja;
 firma text:=encode(sha256(convert_to(pago::text||razon,'UTF8')),'hex'); reversa uuid; persona uuid;
begin
 if actor_id is null or not privado.capacidades() @> array['comercio.ver','caja.ver','pagos.anular']
 then raise insufficient_privilege; end if;
 if pago is null or clave_peticion is null or razon is null or length(trim(razon))=0 or length(razon)>300
 then raise invalid_parameter_value; end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'pagos.anular',clave_peticion,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes where usuario_id=actor_id and accion='pagos.anular' and clave=clave_peticion;
  if req.huella<>firma then raise exception 'conflicto'; end if;
  return req.resultado;
 end if;
 select * into strict p from negocio.pagos where id=pago for update;
 if not privado.pago_simple(p) then raise exception 'conflicto'; end if;
 if p.trabajo_id is not null then select taller_id into strict persona from negocio.trabajos where id=p.trabajo_id for update;
 elsif p.gasto_id is not null then select proveedor_id into strict persona from negocio.gastos where id=p.gasto_id for update;
 elsif p.credito_id is not null then select acreedor_id into strict persona from negocio.creditos where id=p.credito_id for update;
 else select v.comprador_id into strict persona from negocio.planes l join negocio.ventas v on v.id=l.venta_id where l.id=p.plan_id for update of l,v;
 end if;
 if persona is not null then
  perform 1 from negocio.personas where id=persona and deleted_at is null for update;
  if not found then raise exception 'persona_inactiva'; end if;
 end if;
 select x.* into strict m from negocio.movimientos_caja x join negocio.acreditaciones a on a.movimiento_id=x.id
 where a.pago_id=pago and x.clase='operacion';
 perform 1 from negocio.cuentas where id=m.cuenta_id and deleted_at is null for update;
 if not found then raise exception 'cuenta_inactiva'; end if;
 update negocio.pagos set estado='anulado' where id=pago;
 insert into negocio.movimientos_caja(cuenta_id,fecha,sentido,importe,clase,detalle,reversa_de_id,created_by)
 values(m.cuenta_id,privado.hoy(),case m.sentido when 'ingreso' then 'egreso' else 'ingreso' end,
 m.importe,'reversion',trim(razon),m.id,actor_id) returning id into reversa;
 insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios,motivo)
 values(actor_id,req.id,'pagos.anular','pagos',p.id,jsonb_build_object('reversion',reversa),trim(razon));
 update privado.solicitudes set resultado=jsonb_build_object('id',reversa) where id=req.id returning resultado into req.resultado;
 return req.resultado;
end $$;

create function privado.historial_pagos(pagina int) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades();
begin
 if not caps @> array['comercio.ver','caja.ver'] then raise insufficient_privilege; end if;
 if pagina is null or pagina not between 0 and 100000 then raise invalid_parameter_value; end if;
 return (select coalesce(jsonb_agg(x),'[]') from (
 select p.id,p.fecha,p.concepto,p.medio,p.importe::text importe,p.estado,c.nombre cuenta,
 coalesce(p.trabajo_id,p.credito_id,p.gasto_id,p.plan_id,p.venta_id) origen,
 ('pagos.anular'=any(caps) and privado.pago_simple(p)) reversible
 from negocio.pagos p left join negocio.cuentas c on c.id=p.cuenta_id
 order by p.created_at desc,p.id limit 21 offset pagina*20) x);
end $$;
create index pagos_historial on negocio.pagos(created_at desc,id);
create function api.historial_pagos(pagina int) returns jsonb language sql stable security invoker set search_path=''
 return privado.historial_pagos(pagina);
create function api.anular_pago(pago uuid,clave_peticion uuid,razon text) returns jsonb language sql security invoker set search_path=''
 return privado.anular_pago(pago,clave_peticion,razon);
grant create on schema privado to yensen_runtime;
alter function privado.historial_pagos owner to yensen_runtime;
alter function privado.anular_pago owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.historial_pagos,privado.anular_pago,api.historial_pagos,api.anular_pago from public,anon;
grant execute on function privado.historial_pagos,privado.anular_pago,api.historial_pagos,api.anular_pago to authenticated;
