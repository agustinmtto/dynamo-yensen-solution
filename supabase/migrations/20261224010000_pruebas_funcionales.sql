-- Pruebas con operadores. Mantener contratos RPC, permisos e idempotencia.
alter table negocio.mandatos alter column hasta drop not null;
alter table negocio.cheques drop constraint cheque_por_tipo,
 add constraint cheque_por_tipo check(case tipo when 'propio' then cuenta_emisora_id is not null and librador is null
   and recibido_de is null and estado in ('emitido','entregado','debitado','anulado')
  else cuenta_emisora_id is null and beneficiario is null
   and estado in ('cartera','depositado','cobrado','anulado') end);
drop index negocio.cheque_tercero;
create unique index cheque_tercero on negocio.cheques(lower(banco),coalesce(lower(librador),''),numero) where tipo='tercero';
-- Sólo los cheques sin pago asociado necesitan un vínculo directo al asiento.
alter table negocio.eventos_cheque add column movimiento_id uuid unique references negocio.movimientos_caja;

-- Exigir patente en altas y reingresos por mandato. Conservar el historial anterior.
create function privado.controlar_patente_mandato() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='ingresos_stock' then
  if new.tipo='mandato' and not exists(select from negocio.vehiculos where id=new.vehiculo_id and patente_normalizada is not null)
   then raise exception 'patente_mandato'; end if;
 elsif new.patente_normalizada is null and exists(
   select from negocio.ingresos_stock where vehiculo_id=new.id and tipo='mandato' and fecha_salida is null
 ) then raise exception 'patente_mandato'; end if;
 return new;
end $$;
revoke all on function privado.controlar_patente_mandato from public,anon,authenticated;
create trigger patente_al_ingresar before insert on negocio.ingresos_stock
 for each row execute function privado.controlar_patente_mandato();
create trigger patente_al_editar before update of patente_normalizada on negocio.vehiculos
 for each row when (old.patente_normalizada is distinct from new.patente_normalizada)
 execute function privado.controlar_patente_mandato();

-- Serializar por cuenta antes de releer el saldo. Proteger también las reversiones
-- y el saldo al cierre de cada día si se carga un egreso retroactivo.
create function privado.controlar_saldo() returns trigger language plpgsql set search_path='' as $$
begin
 if new.sentido='egreso' then
  perform 1 from negocio.cuentas where id=new.cuenta_id for update;
  if exists (
   select from (
    select fecha,sum(sum(case sentido when 'ingreso' then importe else -importe end)) over(order by fecha) saldo
    from (select fecha,sentido,importe from negocio.movimientos_caja where cuenta_id=new.cuenta_id
          union all select new.fecha,new.sentido,new.importe) as libro group by fecha
   ) diario where fecha>=new.fecha and saldo<0
  ) then raise exception 'saldo_insuficiente'; end if;
 end if;
 return new;
end $$;
revoke all on function privado.controlar_saldo from public,anon,authenticated;
create trigger controlar_saldo before insert on negocio.movimientos_caja
 for each row execute function privado.controlar_saldo();

-- El portal continúa restringido a unidades disponibles con mandato vigente.
create or replace view privado.oferta with(security_invoker=true) as
 select a.id,concat_ws(' ',u.marca,u.modelo) nombre,u.version_modelo,u.anio,i.km,a.precio_ars,
 u.caja,u.combustible,a.descripcion,a.publicada_at,a.orden_destacado
 from negocio.publicaciones a join negocio.ingresos_stock i on i.id=a.ingreso_id
 join negocio.vehiculos u on u.id=i.vehiculo_id
 where a.estado='publicado' and i.estado='disponible' and u.deleted_at is null
 and not exists(select from negocio.reservas r where r.ingreso_id=i.id and r.estado='activa' and (r.vence_at is null or r.vence_at>now()))
 and (i.tipo='propio' or exists(select from negocio.mandatos m where m.ingreso_id=i.id and m.estado='activo'
 and privado.hoy() between m.desde and coalesce(m.hasta,'infinity'::date)));

-- Las funciones siguen siendo las dueñas de cada transacción. Comprobar los
-- fragmentos modificados para abortar ante cambios inesperados de esquema.
do $migration$
declare src text; original text; firma text;
begin
 foreach firma in array array['privado.operar_stock(text,uuid,jsonb)','privado.vender(jsonb,date,uuid)'] loop
  src:=pg_get_functiondef(firma::regprocedure);
  if strpos(src,'between m.desde and m.hasta')=0 then raise exception 'vigencia inesperada'; end if;
  execute replace(src,'between m.desde and m.hasta','between m.desde and coalesce(m.hasta,''infinity''::date)');
 end loop;

 src:=pg_get_functiondef('api.confirmar_panel(text,uuid,jsonb)'::regprocedure);
 original:=$s$elsif accion not in ('gasto','trabajo')$s$;
 if strpos(src,original)=0 then raise exception 'confirmar_panel inesperado'; end if;
 execute replace(src,original,$s$elsif accion='trabajo' and datos ? 'nuevo_taller' then
  if datos->>'persona_id' is not null or nullif(trim(datos->>'nuevo_taller'),'') is null then raise invalid_parameter_value; end if;
  proveedor:=(api.guardar_persona('crear',clave_peticion,jsonb_build_object('tipo','humana','nombre',datos->>'nuevo_taller',
    'roles',jsonb_build_array('taller')))->>'id')::uuid;
  datos:=datos||jsonb_build_object('persona_id',proveedor);
 elsif accion not in ('gasto','trabajo')$s$);

 -- Tomar el bloqueo exclusivo antes de que la FK del pago tome KEY SHARE.
 -- De lo contrario dos pagos distintos pueden intentar elevar el bloqueo a la vez.
 src:=pg_get_functiondef('privado.registrar_pago(text,uuid,date,jsonb,uuid)'::regprocedure);
 original:='insert into negocio.pagos(';
 if strpos(src,original)=0 then raise exception 'registrar_pago inesperado'; end if;
 execute replace(src,original,$s$if d->>'cuenta_id' is not null then
  perform 1 from negocio.cuentas where id=(d->>'cuenta_id')::uuid and deleted_at is null for update;
  if not found then raise exception 'cuenta_invalida'; end if;
 end if;
 insert into negocio.pagos($s$);

 src:=pg_get_functiondef('privado.movimiento_panel(uuid,jsonb)'::regprocedure);
 original:=$s$if datos->>'accountId' is not null then$s$;
 if strpos(src,original)=0 then raise exception 'movimiento_panel inesperado'; end if;
 execute replace(src,original,$s$if datos->>'category' is distinct from 'Saldo inicial' or datos->>'operation' is distinct from 'Ingreso'
 then raise invalid_parameter_value; end if;
 if datos->>'accountId' is not null then$s$);

 src:=pg_get_functiondef('privado.operar_comercio(text,uuid,jsonb)'::regprocedure);
 if strpos(src,'or dia>privado.hoy() then')=0 or strpos(src,'perform privado.acreditar(pago,')=0 then
  raise exception 'operar_comercio inesperado';
 end if;
 src:=replace(src,'or dia>privado.hoy() then',$s$or (dia>privado.hoy() and accion<>'gasto') then$s$);
 src:=replace(src,'nuevo_estado text;', 'nuevo_estado text; asiento_cheque uuid; direccion text;');
 src:=replace(src,'select * into strict pago from negocio.pagos where cheque_id=padre','select * into pago from negocio.pagos where cheque_id=padre');
 src:=replace(src,$s$if ch.estado not in ('depositado','entregado') or ch.vencimiento>dia$s$,
 $s$if ch.vencimiento>dia then raise exception 'cheque_anticipado'; end if;
  if ch.estado not in ('cartera','emitido','depositado','entregado')$s$);
 original:=$s$perform privado.acreditar(pago,(datos->>'cuenta_id')::uuid,dia,actor_id,(datos->>'movimiento_id')::uuid);$s$;
 if strpos(src,original)=0 then raise exception 'conciliación inesperada'; end if;
 src:=replace(src,original,$s$if pago.id is not null then
   perform privado.acreditar(pago,(datos->>'cuenta_id')::uuid,dia,actor_id,(datos->>'movimiento_id')::uuid);
  else
   if datos->>'movimiento_id' is not null or exists(select from negocio.pagos where cheque_id=padre) then raise exception 'conflicto'; end if;
   tercero:=(datos->>'cuenta_id')::uuid;
   perform 1 from negocio.cuentas where id=tercero and tipo='banco' and deleted_at is null for update;
   if not found or exists(select from negocio.movimientos_caja where cuenta_id=tercero and clase='apertura' and fecha>dia)
    then raise exception 'cuenta_invalida'; end if;
   direccion:=case when ch.tipo='propio' then 'egreso' else 'ingreso' end;
   if exists(select from negocio.movimientos_caja m where m.cuenta_id=tercero and m.fecha=dia and m.clase='bancario'
    and m.importe=ch.importe and m.sentido=direccion and not exists(select from negocio.acreditaciones where movimiento_id=m.id)
    and not exists(select from negocio.movimientos_caja where reversa_de_id=m.id)) then raise exception 'seleccionar_movimiento'; end if;
   insert into negocio.movimientos_caja(cuenta_id,fecha,sentido,importe,clase,detalle,created_by)
    values(tercero,dia,direccion,ch.importe,'operacion','Cheque · '||ch.numero,actor_id) returning id into asiento_cheque;
  end if;$s$);
 src:=replace(src,'estado_nuevo,usuario_id,motivo)','estado_nuevo,usuario_id,motivo,movimiento_id)');
 src:=replace(src,$s$'Conciliación bancaria')$s$,$s$'Conciliación bancaria',asiento_cheque)$s$);
 if strpos(src,'bancaria'',asiento_cheque')=0 or strpos(src,'if ch.vencimiento>dia')=0 then raise exception 'evento inesperado'; end if;
 execute src;

 src:=pg_get_functiondef('privado.operar_caja(text,uuid,jsonb)'::regprocedure);
 original:=$s$'propio','tercero','entregar','depositar','anular'$s$;
 if strpos(src,original)=0 or strpos(src,$s$if accion='cuenta' then$s$)=0 then raise exception 'operar_caja inesperado'; end if;
 src:=replace(src,original,original||$s$,'editar_cheque'$s$);
 src:=replace(src,$s$accion not in ('cuenta','baja'$s$,$s$accion not in ('editar_cuenta','cuenta','baja'$s$);
 execute replace(src,$s$if accion='cuenta' then$s$,$s$if accion='editar_cuenta' then
  update negocio.cuentas set nombre=trim(regexp_replace(datos->>'nombre','[[:space:]]+',' ','g')),
   banco=entidad,updated_by=actor_id,updated_at=now(),version=version+1
   where id=(datos->>'id')::uuid and version=(datos->>'version')::bigint and deleted_at is null returning * into cuenta;
  if not found then raise exception 'conflicto'; end if;
  objetivo:='cuentas'; registro:=cuenta.id;
 elsif accion='editar_cheque' then
  select * into strict ch from negocio.cheques where id=(datos->>'id')::uuid for update;
  if ch.version is distinct from (datos->>'version')::bigint or ch.estado not in ('emitido','cartera','entregado','depositado')
   then raise exception 'conflicto'; end if;
  monto:=privado.monto(datos->>'importe');
  if (monto<>ch.importe or (datos->>'vencimiento')::date<>ch.vencimiento) and
    (ch.estado in ('entregado','depositado') or exists(select from negocio.pagos where cheque_id=ch.id)) then raise exception 'conflicto'; end if;
  update negocio.cheques set numero=upper(regexp_replace(datos->>'numero','[[:space:]-]','','g')),
   banco=case when tipo='tercero' then entidad else banco end,librador=emisor,
   recibido_de=nullif(trim(datos->>'recibido_de'),''),beneficiario=nullif(trim(datos->>'beneficiario'),''),
   importe=monto,emision=(datos->>'emision')::date,vencimiento=(datos->>'vencimiento')::date,
   version=version+1,updated_by=actor_id,updated_at=now() where id=ch.id returning * into ch;
  if not isfinite(ch.vencimiento) or not isfinite(ch.emision) or ch.emision>hoy then raise invalid_parameter_value; end if;
  objetivo:='cheques'; registro:=ch.id;
 elsif accion='cuenta' then$s$);

 src:=pg_get_functiondef('privado.cheques_panel()'::regprocedure);
 if strpos(src,'m.id=a.movimiento_id')=0 then raise exception 'cheques_panel inesperado'; end if;
 execute replace(src,'m.id=a.movimiento_id','m.id=coalesce(a.movimiento_id,(select e.movimiento_id from negocio.eventos_cheque e where e.cheque_id=ch.id and e.movimiento_id is not null))');
 src:=pg_get_functiondef('privado.vinculos_caja_panel()'::regprocedure);
 execute replace(src,$s$'accountId',m.cuenta_id$s$,$s$'accountId',m.cuenta_id,'createdAt',m.created_at$s$);
end $migration$;

-- El personal autorizado puede leer portadas privadas sin exponerlas en el portal.
create or replace function privado.archivos_panel() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'documentos',case when privado.capacidades() @> array['stock.ver','mandatos.ver_documentos','mandatos.gestionar']
 then (select jsonb_object_agg(mandato_id,ruta order by created_at,id) from negocio.documentos_mandato where deleted_at is null) end,
 'fotos',case when 'stock.ver'=any(privado.capacidades()) then
 (select jsonb_object_agg(a.ingreso_id,f.id order by f.posicion desc) from negocio.fotos_publicacion f
 join negocio.publicaciones a on a.id=f.publicacion_id join privado.oferta o on o.id=a.id where f.deleted_at is null) end,
 'privadas',case when privado.capacidades() @> array['stock.ver','publicaciones.editar'] then
 (select jsonb_object_agg(a.ingreso_id,f.id order by f.posicion desc) from negocio.fotos_publicacion f
 join negocio.publicaciones a on a.id=f.publicacion_id join negocio.ingresos_stock i on i.id=a.ingreso_id
 join negocio.vehiculos v on v.id=i.vehiculo_id where f.deleted_at is null and v.deleted_at is null) end)
$$;
create policy portada_interna on storage.objects for select to authenticated using(
 bucket_id='anuncios' and name in (select value||'.webp' from jsonb_each_text(nullif(privado.archivos_panel()->'privadas','null'::jsonb)))
);
