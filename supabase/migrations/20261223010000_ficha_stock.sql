create or replace function privado.operar_stock(accion text,clave_peticion uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=privado.actor(); caps text[]:=privado.capacidades();
 hoy date:=privado.hoy(); v negocio.vehiculos; i negocio.ingresos_stock; m negocio.mandatos;
 r negocio.reservas; d negocio.documentos_mandato; req privado.solicitudes;
 firma text:=encode(sha256(convert_to(datos::text,'UTF8')),'hex');
 objetivo text:='ingresos_stock'; registro uuid; motivo text:=nullif(trim(datos->>'motivo'),'');
 vencimiento date; comprador uuid; es_mandato boolean; fecha date;
begin
 if accion is null or accion not in ('ingresar','editar','reservar','liberar','disponible','preparacion',
  'retirar','baja','restaurar','adjuntar','ocultar_pdf','restaurar_pdf')
  or clave_peticion is null or jsonb_typeof(datos) is distinct from 'object' or octet_length(datos::text)>12000
  then raise invalid_parameter_value; end if;
 if not ('stock.ver'=any(caps)) or not (case
  when accion in ('reservar','liberar') then 'stock.reservar'=any(caps)
  when accion in ('adjuntar','ocultar_pdf','restaurar_pdf') then caps @> array['mandatos.gestionar','mandatos.ver_documentos']
  else 'stock.editar'=any(caps) end)
  or (accion in ('baja','ocultar_pdf') and not ('registros.dar_baja'=any(caps)))
  or (accion in ('restaurar','restaurar_pdf') and not caps @> array['registros.restaurar','registros.ver_papelera'])
  then raise insufficient_privilege; end if;
 if accion in ('baja','restaurar','retirar','ocultar_pdf','restaurar_pdf') and
  (motivo is null or length(motivo)>300) then raise invalid_parameter_value; end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'stock.'||accion,clave_peticion,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes s where s.usuario_id=actor_id and s.accion='stock.'||operar_stock.accion and s.clave=clave_peticion;
  if req.huella<>firma then raise exception 'conflicto'; end if;
  return req.resultado;
 end if;
 if accion='ingresar' then
  fecha:=(datos->>'fecha_ingreso')::date;
  if fecha is null or fecha>hoy then raise invalid_parameter_value; end if;
  es_mandato:=datos->>'tipo'='mandato';
  if es_mandato and not caps @> array['mandatos.gestionar','personas.ver'] then raise insufficient_privilege; end if;
  if datos->>'vehiculo_id' is null then
   insert into negocio.vehiculos(marca,modelo,patente_normalizada,chasis,version_modelo,anio,carroceria,combustible,caja,created_by,updated_by)
    values(trim(datos->>'marca'),trim(datos->>'modelo'),nullif(upper(regexp_replace(datos->>'patente','[ -]','','g')),''),
     nullif(upper(regexp_replace(datos->>'chasis','[ -]','','g')),''),datos->>'version_modelo',(datos->>'anio')::int,
     datos->>'carroceria',datos->>'combustible',datos->>'caja',actor_id,actor_id) returning * into v;
  else
   select * into v from negocio.vehiculos where id=(datos->>'vehiculo_id')::uuid and deleted_at is null for update;
   if not found or exists(select from negocio.ingresos_stock where vehiculo_id=v.id and
     (fecha_salida is null or fecha_salida>fecha)) then raise exception 'conflicto'; end if;
  end if;
  if datos->>'costo_ingreso' is not null and not ('stock.ver_costos'=any(caps)) then raise insufficient_privilege; end if;
  if datos->>'costo_ingreso' !~ '^[0-9]{1,16}([.][0-9]{1,2})?$' then raise invalid_parameter_value; end if;
  insert into negocio.ingresos_stock(vehiculo_id,tipo,fecha_ingreso,km,color,costo_ingreso,estado,nota_interna,created_by,updated_by)
   values(v.id,datos->>'tipo',fecha,(datos->>'km')::int,datos->>'color',(datos->>'costo_ingreso')::numeric,
   'preparacion',datos->>'nota_interna',actor_id,actor_id) returning * into i;
  if es_mandato then
   perform 1 from negocio.personas where id=(datos->>'titular_id')::uuid and deleted_at is null for update;
   if not found or not exists(select from negocio.roles_persona where persona_id=(datos->>'titular_id')::uuid and rol='titular' and deleted_at is null)
    or (datos->>'desde')::date>fecha or (datos->>'hasta')::date<hoy
    or datos->>'precio_acordado' !~ '^[0-9]{1,16}([.][0-9]{1,2})?$'
    or datos->>'valor_comision' !~ '^[0-9]{1,14}([.][0-9]{1,4})?$' then raise invalid_parameter_value; end if;
   insert into negocio.mandatos(ingreso_id,titular_id,desde,hasta,precio_acordado,tipo_comision,valor_comision,referencia,created_by,updated_by)
    values(i.id,(datos->>'titular_id')::uuid,(datos->>'desde')::date,(datos->>'hasta')::date,(datos->>'precio_acordado')::numeric,
    datos->>'tipo_comision',(datos->>'valor_comision')::numeric,datos->>'referencia',actor_id,actor_id) returning * into m;
  end if;
 elsif accion in ('baja','restaurar') then
  select * into v from negocio.vehiculos where id=(datos->>'vehiculo_id')::uuid for update;
  if not found or v.version is distinct from (datos->>'version')::bigint or
    (v.deleted_at is not null)<>(accion='restaurar') or exists(select from negocio.ingresos_stock where vehiculo_id=v.id and fecha_salida is null)
    then raise exception 'conflicto'; end if;
  update negocio.vehiculos set deleted_at=case when accion='baja' then now() end,
    deleted_by=case when accion='baja' then actor_id end,delete_reason=case when accion='baja' then motivo end,
    version=version+1,updated_at=now(),updated_by=actor_id where id=v.id returning * into v;
  objetivo:='vehiculos'; registro:=v.id;
 else
  select * into i from negocio.ingresos_stock where id=(datos->>'id')::uuid for update;
  if not found or i.version is distinct from (datos->>'version')::bigint then raise exception 'conflicto'; end if;
  select * into v from negocio.vehiculos where id=i.vehiculo_id and deleted_at is null for update;
  if not found then raise exception 'conflicto'; end if;
  select * into m from negocio.mandatos where ingreso_id=i.id order by created_at desc limit 1 for update;
  if accion in ('adjuntar','ocultar_pdf','restaurar_pdf') then
   if m.id is null then raise invalid_parameter_value; end if;
   if accion='adjuntar' then
    if not privado.pdf_valido(datos->>'ruta',m.id,(datos->>'tamano')::bigint) then raise insufficient_privilege; end if;
    insert into negocio.documentos_mandato(mandato_id,ruta,nombre,tamano,created_by,updated_by)
    values(m.id,datos->>'ruta',datos->>'nombre',(datos->>'tamano')::bigint,actor_id,actor_id) returning * into d;
   else
    update negocio.documentos_mandato set deleted_at=case when accion='ocultar_pdf' then now() end,
     deleted_by=case when accion='ocultar_pdf' then actor_id end,delete_reason=case when accion='ocultar_pdf' then motivo end,
     version=version+1,updated_at=now(),updated_by=actor_id
     where id=(datos->>'documento_id')::uuid and mandato_id=m.id and (deleted_at is null)=(accion='ocultar_pdf') returning * into d;
    if not found then raise exception 'conflicto'; end if;
   end if;
   objetivo:='documentos_mandato'; registro:=d.id;
  else
   if i.fecha_salida is not null then raise exception 'conflicto'; end if;
   if i.tipo='mandato' and accion not in ('retirar','liberar') and
     (m.id is null or m.estado<>'activo' or hoy not between m.desde and m.hasta) then raise exception 'sin_vigencia'; end if;
   update negocio.reservas set estado='vencida',fin=vence_at,updated_by=actor_id,updated_at=now(),version=version+1
    where ingreso_id=i.id and estado='activa' and vence_at<=now();
   select * into r from negocio.reservas where ingreso_id=i.id and estado='activa' for update;
   if accion='reservar' then
    if r.id is not null then raise exception 'conflicto'; end if;
    comprador:=(datos->>'persona_id')::uuid;
    vencimiento:=(datos->>'vencimiento')::date;
    if vencimiento<hoy or vencimiento>m.hasta then raise exception 'fecha_reserva'; end if;
    if comprador is not null then
     if not ('personas.ver'=any(caps)) then raise insufficient_privilege; end if;
     perform 1 from negocio.personas where id=comprador and deleted_at is null for update;
     if not found or not exists(select from negocio.roles_persona where persona_id=comprador and rol='cliente' and deleted_at is null)
     then raise invalid_parameter_value; end if;
    end if;
    insert into negocio.reservas(ingreso_id,persona_id,vence_at,created_by,updated_by)
     values(i.id,comprador,(vencimiento+1)::timestamp at time zone 'America/Argentina/Buenos_Aires',actor_id,actor_id)
     returning * into r;
   elsif accion='liberar' then
    if r.id is null then raise exception 'conflicto'; end if;
    update negocio.reservas set estado='liberada',fin=now(),version=version+1,updated_at=now(),updated_by=actor_id where id=r.id;
   elsif accion='editar' then
    -- La huella se calculó sobre la solicitud original. Completar después de tomar ambos bloqueos.
    if datos ? 'tipo' and datos->>'tipo' is distinct from i.tipo then raise exception 'tipo_inmutable'; end if;
    if datos ? 'costo_ingreso' then
     if not ('stock.ver_costos'=any(caps)) then raise insufficient_privilege; end if;
     if datos->>'costo_ingreso' !~ '^[0-9]{1,16}([.][0-9]{1,2})?$'
        or (datos->>'costo_ingreso')::numeric is distinct from i.costo_ingreso then raise exception 'costo_inmutable'; end if;
    end if;
    datos:=jsonb_build_object('marca',v.marca,'modelo',v.modelo,'patente',v.patente_normalizada,
     'chasis',v.chasis,'version_modelo',v.version_modelo,'anio',v.anio,'carroceria',v.carroceria,
     'combustible',v.combustible,'caja',v.caja,'km',i.km,'color',i.color,'nota_interna',i.nota_interna) || datos;
    update negocio.vehiculos set marca=trim(datos->>'marca'),modelo=trim(datos->>'modelo'),
     patente_normalizada=nullif(upper(regexp_replace(datos->>'patente','[ -]','','g')),''),
     chasis=nullif(upper(regexp_replace(datos->>'chasis','[ -]','','g')),''),
     version_modelo=datos->>'version_modelo',anio=(datos->>'anio')::int,carroceria=datos->>'carroceria',
     combustible=datos->>'combustible',caja=datos->>'caja',updated_at=now(),updated_by=actor_id,version=version+1 where id=v.id;
    i.km:=(datos->>'km')::int; i.color:=datos->>'color'; i.nota_interna:=datos->>'nota_interna';
   elsif r.id is not null then raise exception 'reservado';
   elsif accion='retirar' then
    if i.tipo='mandato' then
     if not ('mandatos.gestionar'=any(caps)) then raise insufficient_privilege; end if;
     update negocio.mandatos set estado=case when hasta<hoy then 'vencido' else 'devuelto' end,
      updated_at=now(),updated_by=actor_id,version=version+1 where id=m.id;
    end if;
    i.estado:='retirado'; i.fecha_salida:=hoy;
   else
    i.estado:=accion;
   end if;
   if accion in ('reservar','liberar') then objetivo:='reservas'; registro:=r.id; end if;
  end if;
  update negocio.ingresos_stock set estado=i.estado,fecha_salida=i.fecha_salida,km=i.km,color=i.color,nota_interna=i.nota_interna,
   updated_by=actor_id,updated_at=now(),version=version+1 where id=i.id returning * into i;
 end if;
 insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios,motivo)
 values(actor_id,req.id,accion,objetivo,coalesce(registro,i.id),
 jsonb_build_object('vehiculo',v.id,'ingreso',i.id,'version',coalesce(i.version,v.version),'estado',i.estado),motivo);
 update privado.solicitudes set resultado=jsonb_build_object('id',coalesce(i.id,v.id),'version',coalesce(i.version,v.version))
 where id=req.id returning resultado into req.resultado;
 return req.resultado;
end $$;

-- Una reserva activa manda sobre el estado de stock. No recrearla al editar la ficha.
create or replace function privado.unidad_panel(clave uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 r jsonb; m jsonb:=datos->'mandato'; estado text:=datos->>'estado_panel';
 i negocio.ingresos_stock; titular negocio.personas; titular_id uuid;
begin
 if estado is not null and estado not in ('Disponible','En preparación','Reservado') then raise invalid_parameter_value;end if;
 if datos->>'id' is null then
  if datos->>'tipo'='mandato' then
   if not privado.capacidades() @> array['stock.ver','stock.editar','personas.ver','mandatos.gestionar'] then raise insufficient_privilege; end if;
   if nullif(trim(m->>'note'),'') is not null then raise exception 'nota_no_admitida'; end if;
   -- Identidad por documento activo, nunca por coincidencia de nombres.
   select * into titular from negocio.personas p where p.documento_fiscal=m->>'tax' and p.deleted_at is null for update;
   if found then
    if titular.nombre is distinct from trim(m->>'name') or titular.telefono is distinct from (m->>'phone')
       or not exists(select from negocio.roles_persona where persona_id=titular.id and rol='titular' and deleted_at is null)
       then raise exception 'revisar_titular'; end if;
    titular_id:=titular.id;
   else
    titular_id:=(privado.guardar('crear',clave,jsonb_build_object('tipo','humana','nombre',m->>'name',
      'telefono',m->>'phone','documento_fiscal',m->>'tax','roles',jsonb_build_array('titular')))->>'id')::uuid;
   end if;
   datos:=datos||jsonb_build_object('titular_id',titular_id,'referencia',m->>'agreement');
  end if;
  r:=privado.operar_stock('ingresar',clave,datos||jsonb_build_object('fecha_ingreso',privado.hoy()));
 else
  r:=privado.operar_stock('editar',clave,datos);
  if m is not null and m <> '{}' then raise exception 'editar_mandato_aparte';end if;
 end if;
 select * into strict i from negocio.ingresos_stock where id=(r->>'id')::uuid for update;
 if estado='Reservado' and not exists(select from negocio.reservas res where res.ingreso_id=i.id and res.estado='activa') then
  r:=privado.operar_stock('reservar',clave,r);
 elsif estado in ('Disponible','En preparación') then
  if exists(select from negocio.reservas res where res.ingreso_id=i.id and res.estado='activa') then raise exception 'reservado'; end if;
  if estado='Disponible' and i.estado<>'disponible' then r:=privado.operar_stock('disponible',clave,r);
  elsif estado='En preparación' and i.estado<>'preparacion' then r:=privado.operar_stock('preparacion',clave,r);end if;
 end if;
 return r;
end $$;

-- Idempotencia de toda la ficha antes de reconstruir subcomandos dependientes del estado actual.
create or replace function privado.guardar_unidad(clave uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 r jsonb; a negocio.publicaciones; f jsonb; ingreso uuid; actor_id uuid:=privado.actor();
 req privado.solicitudes; firma text:=encode(sha256(convert_to(datos::text,'UTF8')),'hex');
 publicar boolean:=coalesce(datos->>'estado_panel'='Disponible',false);
begin
 if actor_id is null or not privado.capacidades() @> array['stock.ver','stock.editar'] then raise insufficient_privilege;end if;
 if clave is null or jsonb_typeof(datos) is distinct from 'object' then raise invalid_parameter_value;end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'panel.unidad',clave,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes s where s.usuario_id=actor_id and s.accion='panel.unidad' and s.clave=guardar_unidad.clave;
  if req.huella<>firma then raise exception 'conflicto';end if;
  return req.resultado;
 end if;
 r:=privado.unidad_panel(clave,datos);
 ingreso:=(r->>'id')::uuid;
 if datos ? 'precio' or datos ? 'descripcion' or datos ? 'foto_id' or publicar then
  select * into a from negocio.publicaciones where ingreso_id=ingreso and estado<>'retirado' for update;
  if datos->>'id' is not null and (a.id is distinct from (datos->>'publicacion_id')::uuid
    or coalesce(a.version,0) is distinct from (datos->>'version_publicacion')::bigint) then raise exception 'conflicto_publicacion'; end if;
  if a.id is null or datos ? 'precio' or datos ? 'descripcion' then
   f:=privado.editar_publicacion('guardar',clave,jsonb_build_object('id',a.id,'version',coalesce(a.version,0),'ingreso_id',ingreso,
     'descripcion',coalesce(case when datos ? 'descripcion' then nullif(trim(datos->>'descripcion'),'') else a.descripcion end,(select concat_ws(' ',v.marca,v.modelo)
        from negocio.ingresos_stock i join negocio.vehiculos v on v.id=i.vehiculo_id where i.id=ingreso)),
     'precio_ars',case when datos ? 'precio' then datos->>'precio' else a.precio_ars::text end));
   select * into strict a from negocio.publicaciones where id=(f->>'id')::uuid;
  end if;
  if datos ? 'foto_id' then
   f:=privado.editar_publicacion('foto',clave,jsonb_build_object('id',a.id,'version',a.version,'ingreso_id',ingreso,'foto_id',datos->>'foto_id'));
   a.version:=(f->>'version')::bigint;
  end if;
  if publicar and a.estado in ('borrador','pausado') then
   perform privado.editar_publicacion('publicar',clave,jsonb_build_object('id',a.id,'version',a.version,'ingreso_id',ingreso));
  end if;
 end if;
 update privado.solicitudes set resultado=r where id=req.id;
 return r;
end $$;

create or replace function privado.panel() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades(); filas jsonb;
begin
 if privado.actor() is null then raise insufficient_privilege; end if;
 with items(kind,id,rev,v) as (
 select case when plan_id is null then 'vencimientos' else 'cuotas' end,id,1,jsonb_build_object('name',concepto,'plan',plan_id,'credit',credito_id,'date',fecha,'amount',importe,'status','Registrado','operation',case when plan_id is null then 'Cargo del crédito' else 'Cargo al cliente' end) from negocio.cargos where 'comercio.ver'=any(caps)
 union all select 'vehiculos',i.id,i.version,jsonb_build_object('name',concat_ws(' ',u.marca,u.modelo),'brand',u.marca,'model',u.modelo,
 'chassis',case when 'stock.editar'=any(caps) then u.chasis end,'modelVersion',u.version_modelo,
 'note',case when 'publicaciones.editar'=any(caps) then a.descripcion end,'adRev',coalesce(a.version,0),'adId',a.id,'year',u.anio,'km',i.km,'gear',u.caja,'fuel',u.combustible,'plate',u.patente_normalizada,'body',u.carroceria,'color',i.color,
 'entryType',case i.tipo when 'propio' then 'Propio' else 'Mandato' end,'date',i.fecha_ingreso,
 'opening',case when 'stock.ver_costos'=any(caps) then i.costo_ingreso end,'internal',i.nota_interna,'price',a.precio_ars,
 'state',case when exists(select from negocio.reservas r where r.ingreso_id=i.id and r.estado='activa' and (r.vence_at is null or r.vence_at>now()))
 then 'Reservado' when i.estado='disponible' then 'Disponible' when i.estado='vendido' then 'Vendido' when i.estado='retirado' then 'Retirado' else 'En preparación' end)
 from negocio.ingresos_stock i join negocio.vehiculos u on u.id=i.vehiculo_id
 left join negocio.publicaciones a on a.ingreso_id=i.id and a.estado<>'retirado' where u.deleted_at is null and 'stock.ver'=any(caps)
 union all select case r.rol when 'cliente' then 'clientes' else 'mecanicos' end,p.id,p.version,
 jsonb_build_object('name',p.nombre,'phone',p.telefono,'city',p.localidad,'tax',p.documento_fiscal,'note',p.notas)
 from negocio.personas p join negocio.roles_persona r on p.id=r.persona_id where p.deleted_at is null and r.deleted_at is null
 and r.rol in ('cliente','taller') and 'personas.ver'=any(caps)
 union all select 'mandatos',m.id,m.version,jsonb_build_object('car',m.ingreso_id,'agreement',m.referencia,'tax',p.documento_fiscal,'holderId',p.id,'holderRev',p.version,'name',p.nombre,'phone',p.telefono,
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
