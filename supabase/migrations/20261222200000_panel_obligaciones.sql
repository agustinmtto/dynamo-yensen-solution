-- Resolver una cuenta y registrar el movimiento dentro de la misma transacción.
create or replace function privado.movimiento_panel(clave uuid,datos jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cuenta uuid; nombre_cuenta text:=trim(datos->>'account'); tipo text:=datos->>'accountType';
begin
 if not privado.capacidades() @> array['caja.ver','caja.ajustar'] then raise insufficient_privilege;end if;
 if datos->>'accountId' is not null then
  cuenta:=(datos->>'accountId')::uuid;
 else
  if tipo is null or tipo not in ('caja','banco') then raise invalid_parameter_value; end if;
  cuenta:=(privado.operar_caja('cuenta',clave,jsonb_build_object('nombre',nombre_cuenta,'tipo',tipo,
    'banco',case when tipo='banco' then datos->>'bank' end))->>'id')::uuid;
 end if;
 if datos->>'category' not in ('Saldo inicial','Ajuste excepcional','Movimiento bancario') then raise invalid_parameter_value; end if;
 return privado.operar_caja(case when datos->>'category'='Saldo inicial' then 'apertura' when datos->>'category'='Movimiento bancario' then 'bancario' else 'ajuste' end,clave,
 jsonb_build_object('cuenta_id',cuenta,'fecha',datos->>'date','importe',datos->>'amount','sentido',lower(datos->>'operation'),
 'motivo',coalesce(nullif(trim(datos->>'name'),''),'Ajuste de caja')));
end $$;

-- Mantener la proyección del panel y calcular los fondos con la misma regla que la liquidación.
create or replace function privado.panel() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades(); filas jsonb;
begin
 if privado.actor() is null then raise insufficient_privilege; end if;
 with items(kind,id,rev,v) as (
 select case when plan_id is null then 'vencimientos' else 'cuotas' end,id,1,jsonb_build_object('name',concepto,'plan',plan_id,'credit',credito_id,'date',fecha,'amount',importe,'status','Registrado','operation',case when plan_id is null then 'Cargo del crédito' else 'Cargo al cliente' end) from negocio.cargos where 'comercio.ver'=any(caps)
 union all select 'vehiculos',i.id,i.version,jsonb_build_object('name',concat_ws(' ',u.marca,u.modelo),'brand',u.marca,'model',u.modelo,
 'year',u.anio,'km',i.km,'gear',u.caja,'fuel',u.combustible,'plate',u.patente_normalizada,'body',u.carroceria,'color',i.color,
 'entryType',case i.tipo when 'propio' then 'Propio' else 'Mandato' end,'date',i.fecha_ingreso,
 'opening',case when 'stock.ver_costos'=any(caps) then i.costo_ingreso end,'internal',i.nota_interna,'price',a.precio_ars,
 'state',case when exists(select from negocio.reservas r where r.ingreso_id=i.id and r.estado='activa' and (r.vence_at is null or r.vence_at>now()))
 then 'Reservado' when i.estado='disponible' then 'Disponible' when i.estado='vendido' then 'Vendido' when i.estado='retirado' then 'Retirado' else 'En preparación' end)
 from negocio.ingresos_stock i join negocio.vehiculos u on u.id=i.vehiculo_id
 left join negocio.publicaciones a on a.ingreso_id=i.id and a.estado<>'retirado' where u.deleted_at is null and 'stock.ver'=any(caps)
 union all select case r.rol when 'cliente' then 'clientes' else 'mecanicos' end,p.id,p.version,
 jsonb_build_object('name',p.nombre,'phone',p.telefono,'city',p.localidad,'tax',p.documento_fiscal)
 from negocio.personas p join negocio.roles_persona r on p.id=r.persona_id where p.deleted_at is null and r.deleted_at is null
 and r.rol in ('cliente','taller') and 'personas.ver'=any(caps)
 union all select 'mandatos',m.id,m.version,jsonb_build_object('car',m.ingreso_id,'name',p.nombre,'phone',p.telefono,
 'date',m.desde,'due',m.hasta,'agreedPrice',m.precio_acordado,'commission',m.valor_comision,
 'commissionType',case m.tipo_comision when 'fija' then 'Monto fijo' else 'Porcentaje' end,
 'status',case when m.estado='activo' and m.hasta<privado.hoy() then 'Vencido' else initcap(m.estado) end)
 from negocio.mandatos m join negocio.personas p on p.id=m.titular_id where caps @> array['stock.ver','personas.ver','mandatos.gestionar']
 union all select 'ventas',v.id,1,jsonb_build_object('name',concat_ws(' ',condiciones->>'marca',condiciones->>'modelo'),
 'car',ingreso_id,'client',comprador_id,'date',fecha,'amount',total,'basePrice',precio_base,'interestAmount',interes,
 'interestValue',valor_interes,'status','Registrada','entryType',case when mandato_id is null then 'Propio' else 'Mandato' end,
 'mandate',mandato_id,'commissionAmount',comision,'ownerAmount',importe_titular,'ownRevenue',coalesce(comision,total),
 'ownerPending',f.pendiente,'ownerHeld',f.reservado,
 'ownerSettled',s.liquidado,'received',s.recibido,'commissionReceived',s.comision_recibida)
 from negocio.ventas v
 left join lateral privado.fondos(v) f on v.mandato_id is not null
 left join lateral (
   select coalesce(sum(p.importe) filter(where p.concepto='liquidacion'),0) liquidado,
    coalesce(sum(p.importe) filter(where p.concepto<>'liquidacion' and a.id is not null),0) recibido,
    coalesce(sum(p.importe) filter(where p.imputacion='comision' and a.id is not null),0) comision_recibida
   from negocio.pagos p left join negocio.acreditaciones a on a.pago_id=p.id
   left join negocio.planes l on l.id=p.plan_id
   where (p.venta_id=v.id or l.venta_id=v.id) and p.estado='confirmado'
 ) s on v.mandato_id is not null
 where 'comercio.ver'=any(caps)
 union all select 'planes',l.id,1,jsonb_build_object('name','Plan de venta','car',v.ingreso_id,'sale',v.id,'client',v.comprador_id,
 'opening',l.importe_financiado,'capital',l.capital,'interestAmount',l.interes,'number',l.cantidad_cuotas)
 from negocio.planes l join negocio.ventas v on v.id=l.venta_id where 'comercio.ver'=any(caps)
 union all select case when q.plan_id is null then 'vencimientos' else 'cuotas' end,q.id,1,jsonb_build_object('name','Cuota '||numero,
 'plan',plan_id,'credit',credito_id,'due',vencimiento,'amount',privado.saldo_cuota(q),'status','Programado',
 'operation',case when plan_id is null then 'Pago de crédito' else 'Cobro del cliente' end)
 from negocio.cuotas q where privado.saldo_cuota(q)>0 and 'comercio.ver'=any(caps)
 union all select 'trabajos',id,1,jsonb_build_object('name',concepto,'billing','Facturado','shop',taller_id,'car',ingreso_id,'date',fecha,'amount',costo)
 from negocio.trabajos where 'comercio.ver'=any(caps)
 union all select 'gastos',id,1,jsonb_build_object('name',concepto,'category',categoria,'date',fecha,'amount',importe,
 'outstanding',d.saldo,'method',case when d.saldo>0 then 'Pendiente' else 'Pagado' end)
 from negocio.gastos g join (select id as gasto, saldo from privado.deudas where tipo='gasto') d on d.gasto=g.id where 'comercio.ver'=any(caps)
 union all select 'creditos',id,1,jsonb_build_object('name',concepto,'date',fecha,'due',vencimiento,'amount',capital)
 from negocio.creditos where 'comercio.ver'=any(caps)
 union all select 'cuentas',m.id,1,jsonb_build_object('account',c.nombre,'name',m.detalle,'date',m.fecha,
 'amount',m.importe,'operation',initcap(m.sentido),'category',initcap(m.clase))
 from negocio.movimientos_caja m join negocio.cuentas c on c.id=m.cuenta_id where 'caja.ver'=any(caps)
 union all select 'cheques',id,version,jsonb_build_object('name',numero,'bank',banco,'amount',importe,'due',vencimiento,
 'date',emision,'status',case estado when 'cartera' then 'En cartera' else initcap(estado) end,'category',initcap(tipo))
 from negocio.cheques where 'caja.ver'=any(caps)
 union all select case p.concepto when 'cobro' then 'cuotas' when 'trabajo' then 'movimientos' when 'credito' then 'vencimientos' else 'pagos' end,
 p.id,1,jsonb_build_object('sale',p.venta_id,'plan',p.plan_id,'credit',p.credito_id,'work',p.trabajo_id,'shop',t.taller_id,'amount',p.importe,'date',p.fecha,
 'name',initcap(p.medio),'operation',case p.concepto when 'trabajo' then 'Pago al taller' when 'credito' then 'Pago del crédito' else 'Cobro del cliente' end,
 'account',case when 'caja.ver'=any(caps) then c.nombre end,'check',case when 'caja.ver'=any(caps) then p.cheque_id end,
 'destination',initcap(p.destino),'status','Registrado','method',initcap(p.medio))
 from negocio.pagos p left join negocio.cuentas c on c.id=p.cuenta_id left join negocio.trabajos t on t.id=p.trabajo_id where p.estado='confirmado'
 and p.concepto in ('anticipo','cobro','trabajo','credito') and 'comercio.ver'=any(caps))
 select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'id',id,'rev',rev,'v',jsonb_strip_nulls(v),'issue','','suggest','')),'[]')
 into filas from items;
 return jsonb_build_object('rows',filas);
end $$;
