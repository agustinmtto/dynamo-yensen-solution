create or replace function privado.unidad_panel(clave uuid,datos jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; m jsonb:=datos->'mandato'; a negocio.publicaciones; estado text:=datos->>'estado_panel'; i negocio.ingresos_stock;
begin
 if estado not in ('Disponible','En preparación','Reservado') or estado is null then raise invalid_parameter_value;end if;
 if datos->>'id' is null then
  if datos->>'tipo'='mandato' then
   datos:=datos||jsonb_build_object('titular_id',privado.guardar('crear',clave,jsonb_build_object('tipo','humana','nombre',m->>'name','telefono',m->>'phone','roles',jsonb_build_array('titular')))->>'id');
  end if;
  r:=privado.operar_stock('ingresar',clave,datos||jsonb_build_object('fecha_ingreso',privado.hoy()));
 else
  r:=privado.operar_stock('editar',clave,datos);
 end if;
 select * into strict i from negocio.ingresos_stock where id=(r->>'id')::uuid for update;
 if estado='Disponible' and i.estado<>'disponible' then r:=privado.operar_stock('disponible',clave,r);
 elsif estado='En preparación' and i.estado<>'preparacion' then r:=privado.operar_stock('preparacion',clave,r);
 elsif estado='Reservado' and not exists(select from negocio.reservas res where res.ingreso_id=i.id and res.estado='activa')
 then r:=privado.operar_stock('reservar',clave,r);end if;
 select * into a from negocio.publicaciones pub where pub.ingreso_id=i.id and pub.estado<>'retirado';
 if datos ? 'precio' or a.id is not null then
 perform privado.editar_publicacion('guardar',clave,jsonb_build_object('id',a.id,'version',coalesce(a.version,0),'ingreso_id',i.id,
 'descripcion',coalesce(a.descripcion,concat_ws(' ',datos->>'marca',datos->>'modelo')),'precio_ars',datos->>'precio'));
 end if;
 return r;
end $$;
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
 'mandate',mandato_id,'commissionAmount',comision,'ownerAmount',importe_titular,'ownRevenue',coalesce(comision,total))
 from negocio.ventas v where 'comercio.ver'=any(caps)
 union all select 'planes',l.id,1,jsonb_build_object('name','Plan de venta','car',v.ingreso_id,'sale',v.id,'client',v.comprador_id,
 'opening',l.importe_financiado,'capital',l.capital,'interestAmount',l.interes,'number',l.cantidad_cuotas)
 from negocio.planes l join negocio.ventas v on v.id=l.venta_id where 'comercio.ver'=any(caps)
 union all select case when q.plan_id is null then 'vencimientos' else 'cuotas' end,q.id,1,jsonb_build_object('name','Cuota '||numero,
 'plan',plan_id,'credit',credito_id,'due',vencimiento,'amount',privado.saldo_cuota(q),'status','Programado',
 'operation',case when plan_id is null then 'Pago de crédito' else 'Cobro del cliente' end)
 from negocio.cuotas q where privado.saldo_cuota(q)>0 and 'comercio.ver'=any(caps)
 union all select 'trabajos',id,1,jsonb_build_object('name',concepto,'shop',taller_id,'car',ingreso_id,'date',fecha,'amount',costo)
 from negocio.trabajos where 'comercio.ver'=any(caps)
 union all select 'gastos',id,1,jsonb_build_object('name',concepto,'category',categoria,'date',fecha,'amount',importe)
 from negocio.gastos where 'comercio.ver'=any(caps)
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
 'destination',initcap(p.destino),'status','Registrado','method',initcap(p.medio))
 from negocio.pagos p left join negocio.trabajos t on t.id=p.trabajo_id where p.estado='confirmado'
 and p.concepto in ('anticipo','cobro','trabajo','credito') and 'comercio.ver'=any(caps))
 select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'id',id,'rev',rev,'v',jsonb_strip_nulls(v),'issue','','suggest','')),'[]')
 into filas from items;
 return jsonb_build_object('rows',filas);
end $$;

-- Componer comandos autorizados para guardar cada formulario en una transacción.
create function api.confirmar_panel(accion text,clave_peticion uuid,datos jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb; cliente uuid; linea jsonb; anticipos jsonb:='[]'; proveedor uuid;
begin
 if accion='venta' then
  if datos->>'comprador_id' is null and datos->>'nuevo_comprador' is not null then
   cliente:=(api.guardar_persona('crear',clave_peticion,jsonb_build_object('tipo','humana','nombre',datos->>'nuevo_comprador',
   'telefono',datos->>'telefono','localidad',datos->>'localidad','documento_fiscal',datos->>'documento','roles',jsonb_build_array('cliente')))->>'id')::uuid;
   datos:=datos||jsonb_build_object('comprador_id',cliente);
  end if;
  if jsonb_array_length(datos->'anticipos')>20 then raise invalid_parameter_value; end if;
  for linea in select value from jsonb_array_elements(datos->'anticipos') loop
   if linea->>'medio'='cheque' and linea->>'destino'='yensen' then
    r:=api.operar_caja('tercero', (md5(clave_peticion::text||':'||jsonb_array_length(anticipos)::text))::uuid,
     jsonb_build_object('numero',linea->>'numero','banco',linea->>'banco','librador',linea->>'librador',
     'importe',linea->>'importe','vencimiento',linea->>'vencimiento'));
    linea:=linea||jsonb_build_object('cheque_id',r->>'id');
   end if;
   anticipos:=anticipos||jsonb_build_array(linea);
  end loop;
  return api.operar_comercio('venta',clave_peticion,datos||jsonb_build_object('anticipos',anticipos));
 elsif accion='credito' then
  proveedor:=(api.guardar_persona('crear',clave_peticion,jsonb_build_object('tipo','humana','nombre',datos->>'concepto',
    'roles',jsonb_build_array('acreedor')))->>'id')::uuid;
  datos:=datos||jsonb_build_object('persona_id',proveedor);
 elsif accion not in ('gasto','trabajo') then raise invalid_parameter_value;
 end if;
 r:=api.operar_comercio(accion,clave_peticion,datos);
 if datos ? 'pago' then
  perform api.operar_comercio(case when accion='credito' then 'desembolso' else 'pagar_'||accion end,
   clave_peticion,(datos->'pago')||jsonb_build_object('id',r->>'id','importe',datos->>'importe','fecha',datos->>'fecha'));
 end if;
 return r;
end $$;
revoke all on function api.confirmar_panel from public,anon;
grant execute on function api.confirmar_panel to authenticated;
