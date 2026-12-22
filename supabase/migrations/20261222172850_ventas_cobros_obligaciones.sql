-- Contratos confirmados. Los importes llegan como texto y se operan en numeric.
insert into privado.permisos(codigo,descripcion) values
 ('comercio.ver','Consultar ventas, deudas y vencimientos'),
 ('ventas.registrar','Confirmar ventas y planes'),
 ('planes.cobrar','Cobrar planes y registrar cargos'),
 ('mandatos.liquidar','Liquidar fondos acreditados'),
 ('obligaciones.registrar','Registrar trabajos, gastos, créditos y cargos'),
 ('obligaciones.pagar','Pagar obligaciones y recibir desembolsos'),
 ('finanzas.ver','Consultar informes financieros');

create table negocio.ventas(
 id uuid primary key default gen_random_uuid(),
 ingreso_id uuid unique not null references negocio.ingresos_stock,
 comprador_id uuid not null references negocio.personas,
 mandato_id uuid unique references negocio.mandatos,
 fecha date not null, precio_base numeric(18,2) not null check(precio_base>0),
 modalidad_interes text not null check(modalidad_interes in ('fija','porcentual')),
 valor_interes numeric(18,4) not null check(valor_interes>=0),
 interes numeric(18,2) not null check(interes>=0),
 total numeric(18,2) not null check(total=precio_base+interes),
 tipo_comision text, valor_comision numeric(18,4),
 comision numeric(18,2) check(comision between 0 and precio_base),
 importe_titular numeric(18,2) check(importe_titular=total-comision),
 check(num_nonnulls(tipo_comision,valor_comision,comision,importe_titular)=case when mandato_id is null then 0 else 4 end),
 condiciones jsonb not null, estado text not null default 'confirmada' check(estado='confirmada'),
 created_at timestamptz not null default now(),created_by uuid not null references privado.usuarios
);
create index ventas_cliente on negocio.ventas(comprador_id);
create index ventas_fecha on negocio.ventas(fecha desc,id);

create table negocio.planes(
 id uuid primary key default gen_random_uuid(),venta_id uuid unique not null references negocio.ventas,
 capital numeric(18,2) not null check(capital>0),interes numeric(18,2) not null check(interes>=0),
 importe_financiado numeric(18,2) not null check(importe_financiado=capital+interes),
 cantidad_cuotas int not null check(cantidad_cuotas between 1 and 120),
 primer_vencimiento date not null, estado text not null default 'confirmado' check(estado='confirmado')
);
create table negocio.creditos(
 id uuid primary key default gen_random_uuid(),acreedor_id uuid not null references negocio.personas,
 concepto varchar(200) not null check(trim(concepto)<>''),fecha date not null,
 capital numeric(18,2) not null check(capital>0),vencimiento date check(vencimiento>=fecha),
 estado text not null default 'confirmado' check(estado='confirmado'),
 created_at timestamptz not null default now(),created_by uuid not null references privado.usuarios
);
create index creditos_acreedor on negocio.creditos(acreedor_id);
create table negocio.trabajos(
 id uuid primary key default gen_random_uuid(),ingreso_id uuid not null references negocio.ingresos_stock,
 taller_id uuid not null references negocio.personas,fecha date not null,
 concepto varchar(200) not null check(trim(concepto)<>''),costo numeric(18,2) not null check(costo>0),
 estado text not null default 'confirmado' check(estado='confirmado'),
 created_at timestamptz not null default now(),created_by uuid not null references privado.usuarios
);
create index trabajos_taller on negocio.trabajos(taller_id);
create index trabajos_ingreso on negocio.trabajos(ingreso_id);
create table negocio.gastos(
 id uuid primary key default gen_random_uuid(),proveedor_id uuid references negocio.personas,
 fecha date not null,concepto varchar(200) not null check(trim(concepto)<>''),
 categoria varchar(80) not null check(trim(categoria)<>''),importe numeric(18,2) not null check(importe>0),
 estado text not null default 'confirmado' check(estado='confirmado'),
 created_at timestamptz not null default now(),created_by uuid not null references privado.usuarios
);
create index gastos_proveedor on negocio.gastos(proveedor_id);
create table negocio.cuotas(
 id uuid primary key default gen_random_uuid(),plan_id uuid references negocio.planes,
 credito_id uuid references negocio.creditos,numero int not null check(numero between 1 and 120),
 vencimiento date not null,importe numeric(18,2) not null check(importe>0),
 estado text not null default 'programada' check(estado='programada'),
 check(num_nonnulls(plan_id,credito_id)=1),unique(plan_id,numero),unique(credito_id,numero)
);
create index agenda_vencimientos on negocio.cuotas(vencimiento,id);
create table negocio.cargos(
 id uuid primary key default gen_random_uuid(),plan_id uuid references negocio.planes,
 credito_id uuid references negocio.creditos,check(num_nonnulls(plan_id,credito_id)=1),
 concepto varchar(200) not null check(trim(concepto)<>''),fecha date not null,
 importe numeric(18,2) not null check(importe>0),estado text not null default 'confirmado' check(estado='confirmado'),
 created_at timestamptz not null default now(),created_by uuid not null references privado.usuarios
);
create index cargos_plan on negocio.cargos(plan_id);
create index cargos_credito on negocio.cargos(credito_id);

create table negocio.pagos(
 id uuid primary key default gen_random_uuid(),concepto text not null,
 venta_id uuid references negocio.ventas,plan_id uuid references negocio.planes,
 credito_id uuid references negocio.creditos,trabajo_id uuid references negocio.trabajos,gasto_id uuid references negocio.gastos,
 check(num_nonnulls(venta_id,plan_id,credito_id,trabajo_id,gasto_id)=1),
 check((concepto in ('anticipo','liquidacion') and venta_id is not null)
 or (concepto='cobro' and plan_id is not null)
 or (concepto in ('desembolso','credito') and credito_id is not null)
 or (concepto='trabajo' and trabajo_id is not null) or (concepto='gasto' and gasto_id is not null)),
 medio text not null check(medio in ('efectivo','transferencia','cheque','permuta')),
 importe numeric(18,2) not null check(importe>0),fecha date not null,
 destino text not null check(destino in ('yensen','titular')),
 imputacion text not null check(imputacion in ('automatica','comision','titular')),
 cuenta_id uuid references negocio.cuentas,cheque_id uuid unique references negocio.cheques,referencia varchar(150),
 check((medio in ('efectivo','transferencia') and destino='yensen')=(cuenta_id is not null)),
 check((medio='cheque' and destino='yensen')=(cheque_id is not null)),
 check(destino='yensen' or (concepto in ('anticipo','cobro') and imputacion='titular')),
 check(medio<>'permuta' or concepto='anticipo'),
 estado text not null default 'confirmado' check(estado in ('confirmado','anulado')),
 created_at timestamptz not null default now(),created_by uuid not null references privado.usuarios
);
create index pagos_venta on negocio.pagos(venta_id) where venta_id is not null;
create index pagos_plan on negocio.pagos(plan_id) where plan_id is not null;
create index pagos_credito on negocio.pagos(credito_id) where credito_id is not null;
create index pagos_trabajo on negocio.pagos(trabajo_id) where trabajo_id is not null;
create index pagos_gasto on negocio.pagos(gasto_id) where gasto_id is not null;
create index pagos_cuenta on negocio.pagos(cuenta_id) where cuenta_id is not null;
create table negocio.permutas(
 id uuid primary key default gen_random_uuid(),pago_id uuid unique not null references negocio.pagos,
 ingreso_recibido_id uuid unique references negocio.ingresos_stock,
 marca varchar(60) not null check(trim(marca)<>''),modelo varchar(100) not null check(trim(modelo)<>''),
 patente varchar(16) not null check(patente ~ '^[A-Z0-9]+$')
);
create table negocio.aplicaciones_cuota(
 id uuid primary key default gen_random_uuid(),pago_id uuid not null references negocio.pagos,
 cuota_id uuid not null references negocio.cuotas,importe numeric(18,2) not null check(importe>0),
 unique(pago_id,cuota_id)
);
create index aplicaciones_por_cuota on negocio.aplicaciones_cuota(cuota_id);
create table negocio.acreditaciones(
 id uuid primary key default gen_random_uuid(),pago_id uuid unique not null references negocio.pagos,
 movimiento_id uuid unique not null references negocio.movimientos_caja,
 fecha_conciliacion timestamptz not null default now(),usuario_id uuid not null references privado.usuarios
);

do $$
declare t regclass;
begin
 foreach t in array array['negocio.ventas','negocio.planes','negocio.creditos','negocio.trabajos',
 'negocio.gastos','negocio.cuotas','negocio.cargos','negocio.pagos','negocio.permutas',
 'negocio.aplicaciones_cuota','negocio.acreditaciones']::regclass[] loop
  execute format('alter table %s enable row level security',t);
  execute format('revoke all on %s from public,anon,authenticated',t);
  execute format('create policy comercio on %s to yensen_runtime using(true) with check(true)',t);
  execute format('grant select,insert on %s to yensen_runtime',t);
 end loop;
end $$;
-- Permiso por columna para SELECT FOR UPDATE sobre los padres.
grant update(estado) on negocio.ventas to yensen_runtime;
grant update(estado) on negocio.planes to yensen_runtime;
grant update(estado) on negocio.creditos to yensen_runtime;
grant update(estado) on negocio.trabajos to yensen_runtime;
grant update(estado) on negocio.gastos to yensen_runtime;

alter table negocio.cheques drop constraint cheques_check1,
 add constraint cheque_por_tipo check(case tipo when 'propio' then cuenta_emisora_id is not null and librador is null
   and recibido_de is null and estado in ('emitido','entregado','debitado','anulado')
  else cuenta_emisora_id is null and librador is not null and beneficiario is null
   and estado in ('cartera','depositado','cobrado','anulado') end);

create function privado.proteger_acreditacion() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='cheques' then
  if new.estado='anulado' and exists(select from negocio.pagos where cheque_id=new.id and estado='confirmado')
  then raise exception 'pago_vinculado'; end if;
 elsif exists(select from negocio.acreditaciones where movimiento_id=new.reversa_de_id)
 then raise exception 'pago_vinculado'; end if;
 return new;
end $$;
create trigger asegurar_cheque before update of estado on negocio.cheques for each row execute function privado.proteger_acreditacion();
create trigger asegurar_asiento before insert on negocio.movimientos_caja for each row when(new.reversa_de_id is not null)
 execute function privado.proteger_acreditacion();

create function privado.monto(valor text) returns numeric language plpgsql immutable set search_path='' as $$
begin
 if valor is null or valor !~ '^[0-9]{1,16}([.][0-9]{1,2})?$' or valor::numeric<=0 then raise invalid_parameter_value; end if;
 return valor::numeric;
end $$;
create function privado.saldo_cuota(q negocio.cuotas) returns numeric language sql stable set search_path='' as $$
 select q.importe-coalesce(sum(a.importe),0) from negocio.aplicaciones_cuota a join negocio.pagos p on p.id=a.pago_id
 where a.cuota_id=q.id and p.estado='confirmado'
$$;

create function privado.fondos(v negocio.ventas)
returns table(pendiente numeric,reservado numeric,asignado numeric,comision_asignada numeric)
language sql stable set search_path='' as $$
 with resumen as (
 select coalesce(sum(p.importe) filter(where p.concepto='liquidacion'),0) liquidado,
 coalesce(sum(p.importe) filter(where p.destino='titular'),0) directo,
 coalesce(sum(p.importe) filter(where p.concepto<>'liquidacion' and a.id is not null and p.imputacion<>'comision'),0) efectivo,
 coalesce(sum(p.importe) filter(where p.imputacion='titular'),0) titular,
 coalesce(sum(p.importe) filter(where p.imputacion='comision'),0) comision
 from negocio.pagos p left join negocio.acreditaciones a on a.pago_id=p.id
 left join negocio.planes l on l.id=p.plan_id
 where (p.venta_id=v.id or l.venta_id=v.id) and p.estado='confirmado')
 select v.importe_titular-directo-liquidado,
 greatest(0,least(v.importe_titular-directo-liquidado,efectivo-liquidado)),titular,comision from resumen
$$;

create function privado.acreditar(p negocio.pagos,cuenta uuid,dia date,actor_id uuid,seleccion uuid default null)
returns void language plpgsql set search_path='' as $$
declare c negocio.cuentas; sentido_pago text:=case when p.concepto in ('anticipo','cobro','desembolso') then 'ingreso' else 'egreso' end;
 asiento uuid; candidatos uuid[];
begin
 select * into strict c from negocio.cuentas where id=cuenta and deleted_at is null for update;
 if c.tipo<>(case when p.medio='efectivo' then 'caja' else 'banco' end)
 or dia<p.fecha or exists(select from negocio.movimientos_caja where cuenta_id=cuenta and clase='apertura' and fecha>dia)
 then raise exception 'cuenta_invalida'; end if;
 if p.medio='cheque' then
  select array_agg(m.id) into candidatos from negocio.movimientos_caja m
   where m.cuenta_id=cuenta and m.clase='bancario' and m.importe=p.importe and m.sentido=sentido_pago and m.fecha=dia
    and not exists(select from negocio.acreditaciones where movimiento_id=m.id)
    and not exists(select from negocio.movimientos_caja where reversa_de_id=m.id);
  if seleccion is not null and coalesce(seleccion=any(candidatos),false) then asiento:=seleccion;
  elsif seleccion is not null or candidatos is not null then raise exception 'seleccionar_movimiento'; end if;
 end if;
 if asiento is null then
  insert into negocio.movimientos_caja(cuenta_id,fecha,sentido,importe,clase,detalle,created_by)
  values(cuenta,dia,sentido_pago,p.importe,'operacion',p.concepto||' · '||p.medio,actor_id) returning id into asiento;
 end if;
 insert into negocio.acreditaciones(pago_id,movimiento_id,usuario_id) values(p.id,asiento,actor_id);
end $$;

create function privado.registrar_pago(tipo_pago text,padre uuid,dia date,d jsonb,actor_id uuid)
returns uuid language plpgsql set search_path='' as $$
declare p negocio.pagos; ch negocio.cheques; unidad uuid; ingreso uuid;
 patente text:=upper(regexp_replace(d->>'patente','[[:space:]-]','','g'));
 q negocio.cuotas; resta numeric; aplicado numeric;
begin
 p.importe:=privado.monto(d->>'importe');
 p.medio:=d->>'medio';p.destino:=coalesce(d->>'destino','yensen');
 p.imputacion:=case when p.destino='titular' then 'titular' else coalesce(d->>'imputacion','automatica') end;
 if tipo_pago not in ('anticipo','cobro') and p.imputacion<>'automatica' then raise invalid_parameter_value; end if;
 if p.medio='cheque' and p.destino='yensen' then
  if not 'cheques.conciliar'=any(privado.capacidades()) then raise insufficient_privilege; end if;
  select * into strict ch from negocio.cheques where id=(d->>'cheque_id')::uuid for update;
  if ch.importe<>p.importe or ch.emision>dia or ch.estado<> (case when tipo_pago in ('anticipo','cobro','desembolso')
   then 'cartera' else 'emitido' end) then raise exception 'cheque_invalido'; end if;
 elsif p.medio='cheque' and nullif(trim(d->>'referencia'),'') is null then raise invalid_parameter_value;
 end if;
 insert into negocio.pagos(concepto,venta_id,plan_id,credito_id,trabajo_id,gasto_id,fecha,importe,medio,
  destino,imputacion,cuenta_id,cheque_id,referencia,created_by)
 values(tipo_pago,case when tipo_pago in ('anticipo','liquidacion') then padre end,case when tipo_pago='cobro' then padre end,
  case when tipo_pago in ('credito','desembolso') then padre end,case when tipo_pago='trabajo' then padre end,
  case when tipo_pago='gasto' then padre end,dia,p.importe,p.medio,p.destino,p.imputacion,
  (d->>'cuenta_id')::uuid,ch.id,d->>'referencia',actor_id) returning * into p;
 if p.cuenta_id is not null then perform privado.acreditar(p,p.cuenta_id,dia,actor_id);
 elsif p.medio='permuta' then
  if p.destino='yensen' then
   if not privado.capacidades() @> array['stock.editar','stock.ver_costos'] then raise insufficient_privilege; end if;
   select id into unidad from negocio.vehiculos where patente_normalizada=patente and deleted_at is null for update;
   if not found then
    insert into negocio.vehiculos(marca,modelo,patente_normalizada,created_by,updated_by)
     values(trim(d->>'marca'),trim(d->>'modelo'),patente,actor_id,actor_id) returning id into unidad;
   elsif not exists(select from negocio.vehiculos where id=unidad and lower(marca)=lower(trim(d->>'marca'))
      and lower(modelo)=lower(trim(d->>'modelo'))) or exists(select from negocio.ingresos_stock where vehiculo_id=unidad and fecha_salida>dia)
   then raise exception 'conflicto'; end if;
   insert into negocio.ingresos_stock(vehiculo_id,tipo,fecha_ingreso,costo_ingreso,estado,created_by,updated_by)
    values(unidad,'propio',dia,p.importe,'preparacion',actor_id,actor_id) returning id into ingreso;
  end if;
  insert into negocio.permutas(pago_id,ingreso_recibido_id,marca,modelo,patente)
   values(p.id,ingreso,trim(d->>'marca'),trim(d->>'modelo'),patente);
 end if;
 if tipo_pago in ('cobro','credito') then
  resta:=p.importe;
  for q in select * from negocio.cuotas where plan_id=p.plan_id or credito_id=p.credito_id order by numero loop
   aplicado:=least(resta,privado.saldo_cuota(q));
   if aplicado>0 then
    insert into negocio.aplicaciones_cuota(pago_id,cuota_id,importe) values(p.id,q.id,aplicado);
    resta:=resta-aplicado;
   end if;
   exit when resta=0;
  end loop;
 end if;
 return p.id;
end $$;

create function privado.validar_fondos(v negocio.ventas) returns void language plpgsql set search_path='' as $$
declare f record;
begin
 select * into f from privado.fondos(v);
 if f.pendiente<0 or f.asignado>coalesce(v.importe_titular,0) or f.comision_asignada>coalesce(v.comision,0)
 then raise exception 'imputacion_invalida'; end if;
end $$;

create function privado.vender(d jsonb,dia date,actor_id uuid) returns uuid language plpgsql set search_path='' as $$
declare i negocio.ingresos_stock; m negocio.mandatos; r negocio.reservas; v negocio.ventas;
 cliente uuid:=(d->>'comprador_id')::uuid; nombre_cliente text; titular text;
 base numeric:=privado.monto(d->>'precio_base'); anticipos jsonb:=coalesce(d->'anticipos','[]');
 capital numeric; interes numeric; comision numeric; linea jsonb;
 modo text:=coalesce(d->>'modalidad_interes','fija'); tasa text:=coalesce(d->>'valor_interes','0');
 n int:=(d->>'cantidad_cuotas')::int; primero date:=(d->>'primer_vencimiento')::date;
 plan uuid; centavos numeric;
begin
 select * into strict i from negocio.ingresos_stock where id=(d->>'ingreso_id')::uuid for update;
 if i.fecha_salida is not null or i.version is distinct from (d->>'version')::bigint or dia<i.fecha_ingreso
 then raise exception 'conflicto'; end if;
 if cliente is null and d ? 'nuevo_comprador' then
  cliente:=(privado.guardar('crear',gen_random_uuid(),jsonb_build_object('tipo','humana',
   'nombre',d->>'nuevo_comprador','roles',jsonb_build_array('cliente')))->>'id')::uuid;
 end if;
 select nombre into strict nombre_cliente from negocio.personas where id=cliente and deleted_at is null for update;
 if not exists(select from negocio.roles_persona where persona_id=cliente and rol='cliente' and deleted_at is null)
 then raise invalid_parameter_value; end if;
 select * into r from negocio.reservas where ingreso_id=i.id and estado='activa' for update;
 if (r.vence_at is null or r.vence_at>now()) and r.persona_id<>cliente then raise exception 'reserva_ajena'; end if;
 if i.tipo='mandato' then
  select * into m from negocio.mandatos where ingreso_id=i.id and estado='activo' for update;
  if not found or dia not between m.desde and m.hasta or privado.hoy() not between m.desde and m.hasta
  then raise exception 'mandato_vencido'; end if;
  select nombre into strict titular from negocio.personas where id=m.titular_id and deleted_at is null for update;
  comision:=case m.tipo_comision when 'fija' then m.valor_comision else round(base*m.valor_comision/100,2) end;
 end if;
 if jsonb_typeof(anticipos)<>'array' or jsonb_array_length(anticipos)>20 or tasa !~ '^[0-9]{1,14}([.][0-9]{1,4})?$'
 or (modo='fija' and tasa::numeric<>round(tasa::numeric,2)) then raise invalid_parameter_value; end if;
 select base-coalesce(sum(privado.monto(value->>'importe')),0) into capital from jsonb_array_elements(anticipos);
 if capital<0 or (capital>0 and (n is null or n not between 1 and 120 or primero is null or primero<dia))
 or (capital=0 and (tasa::numeric<>0 or n is not null or primero is not null)) then raise invalid_parameter_value; end if;
 interes:=case modo when 'fija' then tasa::numeric else round(capital*tasa::numeric/100,2) end;
 insert into negocio.ventas(ingreso_id,comprador_id,mandato_id,fecha,precio_base,modalidad_interes,valor_interes,
 interes,total,tipo_comision,valor_comision,comision,importe_titular,condiciones,created_by)
 select i.id,cliente,m.id,dia,base,modo,tasa::numeric,interes,base+interes,m.tipo_comision,m.valor_comision,
 comision,base+interes-comision,jsonb_build_object('comprador',nombre_cliente,'titular',titular,'marca',u.marca,
 'modelo',u.modelo,'patente',u.patente_normalizada,'chasis',u.chasis,'precio_acordado',m.precio_acordado),actor_id
 from negocio.vehiculos u where u.id=i.vehiculo_id returning * into strict v;
 for linea in select value from jsonb_array_elements(anticipos) loop
  perform privado.registrar_pago('anticipo',v.id,dia,linea,actor_id);
 end loop;
 perform privado.validar_fondos(v);
 if capital>0 then
  insert into negocio.planes(venta_id,capital,interes,importe_financiado,cantidad_cuotas,primer_vencimiento)
   values(v.id,capital,interes,capital+interes,n,primero) returning id into plan;
  centavos:=(capital+interes)*100;
  insert into negocio.cuotas(plan_id,numero,vencimiento,importe)
   select plan,k,(primero+make_interval(months=>k-1))::date,
    (div(centavos,n)+case when k<=mod(centavos,n) then 1 else 0 end)/100 from generate_series(1,n) k;
 end if;
 update negocio.reservas set estado=case when vence_at<=now() then 'vencida' else 'convertida' end,
  fin=now(),updated_at=now(),updated_by=actor_id,version=version+1 where id=r.id;
 update negocio.mandatos set estado='vendido',updated_at=now(),updated_by=actor_id,version=version+1 where id=m.id;
 update negocio.ingresos_stock set estado='vendido',fecha_salida=dia,updated_at=now(),updated_by=actor_id,version=version+1 where id=i.id;
 return v.id;
end $$;

-- Un renglón por obligación. El costo no se multiplica al haber varios pagos.
create view privado.deudas with (security_invoker=true) as
 with origen as (
 select 'trabajo' tipo,t.id,t.fecha,t.concepto::text,t.taller_id persona_id,t.ingreso_id,t.costo importe from negocio.trabajos t
 union all select 'gasto',g.id,g.fecha,g.concepto,g.proveedor_id,null,g.importe from negocio.gastos g
 union all select 'credito',c.id,c.fecha,c.concepto,c.acreedor_id,null,c.capital from negocio.creditos c
 union all select 'cobro',l.id,v.fecha,'Plan de venta',v.comprador_id,v.ingreso_id,l.importe_financiado
 from negocio.planes l join negocio.ventas v on v.id=l.venta_id
 ), abonos as (
 select concepto tipo,coalesce(plan_id,credito_id,gasto_id,trabajo_id) id,sum(importe) importe
 from negocio.pagos where estado='confirmado' and venta_id is null group by 1,2
 ), extras as (
 select coalesce(plan_id,credito_id) id,sum(importe) importe from negocio.cargos group by 1
 )
 select o.*,o.importe+coalesce(e.importe,0)-coalesce(a.importe,0) saldo,o.importe-coalesce(b.importe,0) por_recibir
 from origen o left join abonos a on a.tipo=o.tipo and a.id=o.id left join extras e on e.id=o.id
 left join abonos b on b.tipo='desembolso' and b.id=o.id;
grant select on privado.deudas to yensen_runtime;

create function privado.proteger_deuda() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from privado.deudas where persona_id=new.id and (saldo>0 or (tipo='credito' and por_recibir>0)))
 or exists(select from negocio.mandatos m join negocio.ventas v on v.mandato_id=m.id
 cross join lateral privado.fondos(v) f where m.titular_id=new.id and f.pendiente>0)
 then raise exception 'contrato_abierto'; end if;
 return new;
end $$;
create trigger asegurar_deuda before update of deleted_at on negocio.personas for each row
 when(old.deleted_at is null and new.deleted_at is not null) execute function privado.proteger_deuda();

create function privado.operar_comercio(accion text,clave_peticion uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=privado.actor(); caps text[]:=privado.capacidades(); req privado.solicitudes;
 firma text:=encode(sha256(convert_to(datos::text,'UTF8')),'hex');
 dia date; objetivo text; registro uuid; padre uuid; tercero uuid; rol_necesario text; inicio date;
 v negocio.ventas; ch negocio.cheques; pago negocio.pagos; deuda privado.deudas; monto numeric;
 etiqueta text:=trim(datos->>'concepto'); necesaria text; nuevo_estado text; vence date;
begin
 necesaria:=case accion when 'venta' then 'ventas.registrar' when 'liquidacion' then 'mandatos.liquidar'
  when 'conciliar' then 'cheques.conciliar' when 'cobro' then 'planes.cobrar' when 'cargo_plan' then 'planes.cobrar'
  when 'pagar_trabajo' then 'obligaciones.pagar' when 'pagar_gasto' then 'obligaciones.pagar'
  when 'pagar_credito' then 'obligaciones.pagar' when 'desembolso' then 'obligaciones.pagar'
  when 'trabajo' then 'obligaciones.registrar' when 'credito' then 'obligaciones.registrar'
  when 'gasto' then 'obligaciones.registrar' when 'cargo_credito' then 'obligaciones.registrar' end;
 if necesaria is null or clave_peticion is null or jsonb_typeof(datos) is distinct from 'object' or octet_length(datos::text)>24000
 then raise invalid_parameter_value; end if;
 if actor_id is null or not caps @> array['comercio.ver',necesaria] or
  (accion='venta' and not caps @> array['stock.ver','personas.ver']) or
  (accion='trabajo' and not 'stock.ver'=any(caps)) or
  (accion in ('trabajo','gasto','credito') and not 'personas.ver'=any(caps)) or
  (accion not in ('trabajo','gasto','credito','cargo_plan','cargo_credito') and not 'caja.ver'=any(caps))
 then raise insufficient_privilege; end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'comercio.'||accion,clave_peticion,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes s where s.usuario_id=actor_id
   and s.accion='comercio.'||operar_comercio.accion and s.clave=clave_peticion;
  if req.huella<>firma then raise exception 'conflicto'; end if;
  return req.resultado;
 end if;
 dia:=(datos->>'fecha')::date; padre:=(datos->>'id')::uuid;
 if dia is null or not isfinite(dia) or dia>privado.hoy() then raise invalid_parameter_value; end if;
 if accion not in ('venta','conciliar') then monto:=privado.monto(datos->>'importe'); end if;
 if accion='venta' then
  objetivo:='ventas';registro:=privado.vender(datos,dia,actor_id);
 elsif accion in ('trabajo','credito','gasto') then
  tercero:=(datos->>'persona_id')::uuid;
  rol_necesario:=case accion when 'trabajo' then 'taller' when 'credito' then 'acreedor' else 'proveedor' end;
  if tercero is not null then
   perform 1 from negocio.personas where id=tercero and deleted_at is null for update;
   if not found or not exists(select from negocio.roles_persona where persona_id=tercero and rol=rol_necesario and deleted_at is null)
    then raise invalid_parameter_value; end if;
  end if;
  objetivo:=accion||'s';
  if accion='trabajo' then
   perform 1 from negocio.ingresos_stock where id=padre and dia between fecha_ingreso and coalesce(fecha_salida,dia) for update;
   if not found then raise exception 'conflicto'; end if;
   insert into negocio.trabajos(ingreso_id,taller_id,fecha,concepto,costo,created_by)
   values(padre,tercero,dia,etiqueta,monto,actor_id) returning id into registro;
  elsif accion='gasto' then
   insert into negocio.gastos(proveedor_id,fecha,concepto,categoria,importe,created_by)
   values(tercero,dia,etiqueta,trim(datos->>'categoria'),monto,actor_id) returning id into registro;
  else
   vence:=(datos->>'vencimiento')::date;
   insert into negocio.creditos(acreedor_id,fecha,concepto,capital,vencimiento,created_by)
   values(tercero,dia,etiqueta,monto,vence,actor_id) returning id into registro;
   if vence is not null then
    insert into negocio.cuotas(credito_id,numero,vencimiento,importe) values(registro,1,vence,monto);
   end if;
  end if;
 elsif accion='conciliar' then
  objetivo:='cheques';registro:=padre;
  select * into strict ch from negocio.cheques where id=padre for update;
  select * into strict pago from negocio.pagos where cheque_id=padre and estado='confirmado';
  if ch.estado not in ('depositado','entregado') or ch.vencimiento>dia
   or ch.version is distinct from (datos->>'version')::bigint
   or ch.cuenta_emisora_id<>(datos->>'cuenta_id')::uuid then raise exception 'conflicto'; end if;
  perform privado.acreditar(pago,(datos->>'cuenta_id')::uuid,dia,actor_id,(datos->>'movimiento_id')::uuid);
  nuevo_estado:=case when ch.tipo='propio' then 'debitado' else 'cobrado' end;
  update negocio.cheques set estado=nuevo_estado,updated_at=now(),updated_by=actor_id,version=version+1 where id=padre;
  insert into negocio.eventos_cheque(cheque_id,estado_anterior,estado_nuevo,usuario_id,motivo)
   values(padre,ch.estado,nuevo_estado,actor_id,'Conciliación bancaria');
 elsif accion='liquidacion' then
  objetivo:='pagos';
  select * into strict v from negocio.ventas where id=padre and mandato_id is not null for update;
  if dia<v.fecha or monto>(select reservado from privado.fondos(v)) then raise exception 'fondos_insuficientes'; end if;
  registro:=privado.registrar_pago('liquidacion',padre,dia,datos,actor_id);
 else
  -- El lock se adquiere antes de consultar el saldo para releer tras otra sesión.
  if accion in ('cobro','cargo_plan') then
   select x.* into strict v from negocio.ventas x join negocio.planes l on x.id=l.venta_id where l.id=padre for update of x,l;
  elsif accion='pagar_trabajo' then perform 1 from negocio.trabajos where id=padre for update;
  elsif accion='pagar_gasto' then perform 1 from negocio.gastos where id=padre for update;
  else perform 1 from negocio.creditos where id=padre for update;
  end if;
  if not found then raise exception 'conflicto'; end if;
  select * into strict deuda from privado.deudas where id=padre;
  if deuda.fecha>dia then raise invalid_parameter_value; end if;
  if accion in ('cargo_plan','cargo_credito') then
   objetivo:='cargos';
   insert into negocio.cargos(plan_id,credito_id,concepto,fecha,importe,created_by)
    values(case when accion='cargo_plan' then padre end,case when accion='cargo_credito' then padre end,etiqueta,dia,monto,actor_id)
    returning id into registro;
  else
   if monto>(case when accion='desembolso' then deuda.por_recibir else deuda.saldo end)
    then raise exception 'sobrepago'; end if;
   objetivo:='pagos';
   registro:=privado.registrar_pago(case when accion='desembolso' then accion else deuda.tipo end,padre,dia,datos,actor_id);
   if accion='cobro' then perform privado.validar_fondos(v); end if;
  end if;
 end if;
 insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios)
 values(actor_id,req.id,'comercio.'||accion,objetivo,registro,jsonb_strip_nulls(jsonb_build_object(
 'fecha',dia,'importe',monto::text,'origen',padre,'estado',nuevo_estado)));
 update privado.solicitudes set resultado=jsonb_build_object('id',registro) where id=req.id returning resultado into req.resultado;
 return req.resultado;
end $$;

create function privado.listar_comercio(vista text,pagina int) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades(); filas jsonb; opciones jsonb:='{}';
begin
 if not 'comercio.ver'=any(caps) then raise insufficient_privilege; end if;
 if vista is null or vista not in ('ventas','trabajo','credito','gasto','cobro','agenda','conciliar')
 or pagina is null or pagina not between 0 and 100000 then raise invalid_parameter_value; end if;
 if 'personas.ver'=any(caps) and vista in ('ventas','trabajo','credito','gasto') then
  opciones:=opciones||jsonb_build_object('personas',(select jsonb_agg(jsonb_build_object('id',p.id,'nombre',p.nombre) order by p.nombre,p.id)
   from negocio.personas p join negocio.roles_persona r on r.persona_id=p.id where p.deleted_at is null and r.deleted_at is null
   and r.rol=case vista when 'ventas' then 'cliente' when 'trabajo' then 'taller' when 'credito' then 'acreedor' else 'proveedor' end));
 end if;
 if 'stock.ver'=any(caps) and vista in ('ventas','trabajo') then
  opciones:=opciones||jsonb_build_object('stock',(select jsonb_agg(jsonb_build_object('id',i.id,'version',i.version,
   'nombre',concat_ws(' ',u.marca,u.modelo,u.patente_normalizada,i.tipo)) order by i.fecha_ingreso desc,i.id)
   from negocio.ingresos_stock i join negocio.vehiculos u on u.id=i.vehiculo_id where i.fecha_salida is null));
 end if;
 if 'caja.ver'=any(caps) then
  opciones:=opciones||jsonb_build_object('cuentas',(select jsonb_agg(jsonb_build_object('id',id,'tipo',tipo,'nombre',nombre) order by nombre)
   from negocio.cuentas where deleted_at is null));
  if 'cheques.conciliar'=any(caps) then
   opciones:=opciones||jsonb_build_object('cheques',(select jsonb_agg(jsonb_build_object('id',ch.id,'tipo',ch.tipo,
    'nombre',concat_ws(' ',ch.banco,ch.numero,ch.importe::text)) order by ch.vencimiento)
    from negocio.cheques ch where ch.estado in ('cartera','emitido') and not exists(select from negocio.pagos where cheque_id=ch.id)));
  end if;
 end if;
 if vista='ventas' then
  select jsonb_agg(x) into filas from (
   select v.id,v.fecha,concat_ws(' · ',concat_ws(' ',condiciones->>'marca',condiciones->>'modelo',condiciones->>'patente'),
    case when 'personas.ver'=any(caps) then condiciones->>'comprador' end) nombre,
    v.total::text importe,v.comision::text comision,f.pendiente::text saldo,f.reservado::text reservado
   from negocio.ventas v cross join lateral privado.fondos(v) f order by v.fecha desc,v.created_at desc,v.id limit 21 offset pagina*20) x;
 elsif vista='conciliar' then
  if not caps @> array['caja.ver','cheques.conciliar'] then raise insufficient_privilege; end if;
  select jsonb_agg(x) into filas from (
   select ch.id,ch.version,ch.vencimiento fecha,ch.importe::text importe,concat_ws(' ',ch.tipo,ch.banco,ch.numero) nombre,
    (select jsonb_agg(jsonb_build_object('id',m.id,'nombre',concat_ws(' · ',m.fecha,c.nombre,m.detalle)) order by m.fecha desc,m.id)
     from negocio.movimientos_caja m join negocio.cuentas c on c.id=m.cuenta_id
     where m.clase='bancario' and m.importe=ch.importe and m.fecha>=greatest(p.fecha,ch.vencimiento)
     and (ch.tipo='tercero' or ch.cuenta_emisora_id=c.id) and m.sentido=case ch.tipo when 'propio' then 'egreso' else 'ingreso' end
     and not exists(select from negocio.acreditaciones where movimiento_id=m.id)
     and not exists(select from negocio.movimientos_caja where reversa_de_id=m.id)) movimientos
   from negocio.cheques ch join negocio.pagos p on p.cheque_id=ch.id where ch.estado in ('depositado','entregado')
   order by ch.vencimiento,ch.id limit 21 offset pagina*20) x;
 elsif vista='agenda' then
  select jsonb_agg(x) into filas from (
   select q.id,q.vencimiento fecha,q.importe::text importe,privado.saldo_cuota(q)::text saldo,
   concat_ws(' · ',case when q.plan_id is null then 'Pagar' else 'Cobrar' end,'Cuota '||q.numero,
   case when 'personas.ver'=any(caps) then p.nombre end,d.concepto) nombre
   from negocio.cuotas q join privado.deudas d on d.id=coalesce(q.plan_id,q.credito_id)
   join negocio.personas p on p.id=d.persona_id where privado.saldo_cuota(q)>0
   order by q.vencimiento,q.id limit 21 offset pagina*20) x;
 else
  select jsonb_agg(x) into filas from (
   select d.id,d.fecha,concat_ws(' · ',d.concepto,case when 'personas.ver'=any(caps) then p.nombre end,
    case when 'stock.ver'=any(caps) then u.patente_normalizada end) nombre,d.importe::text importe,d.saldo::text saldo,
    case when vista='credito' then d.por_recibir::text end por_recibir,
    case when vista='trabajo' then (sum(d.importe) over (partition by d.ingreso_id))::text end preparacion,
    case when vista='trabajo' then (sum(d.saldo) over (partition by d.persona_id))::text end deuda_taller
   from privado.deudas d left join negocio.personas p on p.id=d.persona_id
   left join negocio.ingresos_stock i on i.id=d.ingreso_id left join negocio.vehiculos u on u.id=i.vehiculo_id
   where d.tipo=vista order by d.fecha desc,d.id limit 21 offset pagina*20) x;
 end if;
 return jsonb_strip_nulls(opciones)||jsonb_build_object('hoy',privado.hoy(),'permisos',caps,'filas',coalesce(filas,'[]'));
end $$;

create function api.listar_comercio(vista text,pagina int default 0) returns jsonb
 language sql stable security invoker set search_path='' as $$select privado.listar_comercio($1,$2)$$;
create function api.operar_comercio(accion text,clave_peticion uuid,datos jsonb) returns jsonb
 language sql security invoker set search_path='' as $$select privado.operar_comercio($1,$2,$3)$$;
grant create on schema privado to yensen_runtime;
alter function privado.operar_comercio owner to yensen_runtime;
alter function privado.listar_comercio owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.operar_comercio,privado.listar_comercio,api.operar_comercio,api.listar_comercio from public,anon;
grant execute on function privado.operar_comercio,privado.listar_comercio,api.operar_comercio,api.listar_comercio to authenticated;
revoke all on function privado.proteger_acreditacion from public,anon,authenticated;
grant execute on function privado.proteger_acreditacion to yensen_runtime;
revoke all on function privado.proteger_deuda from public,anon,authenticated;
grant execute on function privado.proteger_deuda to yensen_runtime;
revoke all on function privado.monto from public,anon,authenticated;
grant execute on function privado.monto to yensen_runtime;
revoke all on function privado.saldo_cuota from public,anon,authenticated;
grant execute on function privado.saldo_cuota to yensen_runtime;
revoke all on function privado.fondos from public,anon,authenticated;
grant execute on function privado.fondos to yensen_runtime;
revoke all on function privado.acreditar from public,anon,authenticated;
grant execute on function privado.acreditar to yensen_runtime;
revoke all on function privado.registrar_pago from public,anon,authenticated;
grant execute on function privado.registrar_pago to yensen_runtime;
revoke all on function privado.validar_fondos from public,anon,authenticated;
grant execute on function privado.validar_fondos to yensen_runtime;
revoke all on function privado.vender from public,anon,authenticated;
grant execute on function privado.vender to yensen_runtime;

create or replace function privado.listar_caja(cuenta_id_filtro uuid,pagina int,vista text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades(); cuentas jsonb; movimientos jsonb; cheques jsonb;
begin
 if not 'caja.ver'=any(caps) or (vista='papelera' and not 'registros.ver_papelera'=any(caps))
 then raise insufficient_privilege; end if;
 if pagina is null or pagina not between 0 and 100000 or vista is null or vista not in ('libro','cheques','papelera')
 then raise invalid_parameter_value; end if;
 select jsonb_agg(f order by f.nombre,f.id) into cuentas from (
  select c.id,c.nombre,c.tipo,c.banco,c.referencia,c.version,c.delete_reason motivo,
   privado.saldo_cuenta(c.id)::text saldo,
   not exists(select from negocio.movimientos_caja where cuenta_id=c.id)
    and not exists(select from negocio.cheques where cuenta_emisora_id=c.id) permite_apertura
  from negocio.cuentas c where (c.deleted_at is not null)=(vista='papelera')
 ) f;
 if vista='libro' then
  select jsonb_agg(f) into movimientos from (
   select m.id,m.cuenta_id,c.nombre cuenta,m.fecha,m.sentido,m.importe::text,m.clase,m.detalle,
    m.reversa_de_id,r.id revertido_por,u.nombre autor,
    (c.deleted_at is null and m.clase in ('apertura','ajuste','bancario') and r.id is null
     and not exists(select from negocio.acreditaciones a where a.movimiento_id=m.id)) reversible
   from negocio.movimientos_caja m
   join negocio.cuentas c on c.id=m.cuenta_id
   join privado.usuarios u on u.id=m.created_by
   left join negocio.movimientos_caja r on r.reversa_de_id=m.id
   where cuenta_id_filtro is null or m.cuenta_id=cuenta_id_filtro
   order by m.fecha desc,m.created_at desc,m.id limit 21 offset pagina*20
  ) f;
 elsif vista='cheques' then
  select jsonb_agg(f) into cheques from (
   select ch.id,ch.tipo,ch.numero,ch.banco,ch.librador,c.nombre cuenta,ch.recibido_de,ch.beneficiario,
    ch.importe::text,ch.emision,ch.vencimiento,ch.estado,ch.version,
    (select jsonb_agg(jsonb_build_object('estado',e.estado_nuevo,'fecha',e.fecha,'autor',u.nombre,'motivo',e.motivo)
       order by e.fecha,e.id) from negocio.eventos_cheque e join privado.usuarios u on u.id=e.usuario_id
       where e.cheque_id=ch.id) eventos
   from negocio.cheques ch left join negocio.cuentas c on c.id=ch.cuenta_emisora_id
   order by ch.vencimiento,ch.id limit 21 offset pagina*20
  ) f;
 end if;
 return jsonb_build_object('hoy',privado.hoy(),'permisos',caps,'cuentas',coalesce(cuentas,'[]'),
   'movimientos',coalesce(movimientos,'[]'),'cheques',coalesce(cheques,'[]'));
end $$;
