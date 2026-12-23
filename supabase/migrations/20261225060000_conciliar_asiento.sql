-- Los asientos bancarios existentes se seleccionan de forma explícita.
-- Ambas formas de conciliación toman el bloqueo de la cuenta antes de comprobar el asiento.
do $$
declare
 src text;
 old text;
begin
 src:=pg_get_functiondef('privado.operar_comercio(text,uuid,jsonb)'::regprocedure);
 old:=$s$if datos->>'movimiento_id' is not null or exists(select from negocio.pagos where cheque_id=padre) then raise exception 'conflicto'; end if;$s$;
 if strpos(src,old)=0 then raise exception 'conciliación sin pago inesperada'; end if;
 src:=replace(src,old,$s$if exists(select from negocio.pagos where cheque_id=padre) then raise exception 'conflicto'; end if;$s$);
 old:=$s$if exists(select from negocio.movimientos_caja m where m.cuenta_id=tercero and m.fecha=dia and m.clase='bancario'
    and m.importe=ch.importe and m.sentido=direccion and not exists(select from negocio.acreditaciones where movimiento_id=m.id)
    and not exists(select from negocio.movimientos_caja where reversa_de_id=m.id)) then raise exception 'seleccionar_movimiento'; end if;
   insert into negocio.movimientos_caja(cuenta_id,fecha,sentido,importe,clase,detalle,created_by)
    values(tercero,dia,direccion,ch.importe,'operacion','Cheque · '||ch.numero,actor_id) returning id into asiento_cheque;$s$;
 src:=replace(src,chr(13),''); old:=replace(old,chr(13),'');
 if strpos(src,old)=0 then raise exception 'asiento de cheque inesperado'; end if;
 execute replace(src,old,$s$if datos->>'movimiento_id' is not null then
    select m.id into asiento_cheque from negocio.movimientos_caja m
     where m.id=(datos->>'movimiento_id')::uuid and m.cuenta_id=tercero and m.fecha=dia and m.clase='bancario'
      and m.importe=ch.importe and m.sentido=direccion
      and not exists(select from negocio.acreditaciones where movimiento_id=m.id)
      and not exists(select from negocio.eventos_cheque where movimiento_id=m.id)
      and not exists(select from negocio.movimientos_caja where reversa_de_id=m.id);
    if not found then raise exception 'seleccionar_movimiento'; end if;
   else
    if exists(select from negocio.movimientos_caja m where m.cuenta_id=tercero and m.fecha=dia and m.clase='bancario'
      and m.importe=ch.importe and m.sentido=direccion and not exists(select from negocio.acreditaciones where movimiento_id=m.id)
      and not exists(select from negocio.eventos_cheque where movimiento_id=m.id)
      and not exists(select from negocio.movimientos_caja where reversa_de_id=m.id)) then raise exception 'seleccionar_movimiento'; end if;
    insert into negocio.movimientos_caja(cuenta_id,fecha,sentido,importe,clase,detalle,created_by)
     values(tercero,dia,direccion,ch.importe,'operacion','Cheque · '||ch.numero,actor_id) returning id into asiento_cheque;
   end if;$s$);

 src:=pg_get_functiondef('privado.acreditar(negocio.pagos,uuid,date,uuid,uuid)'::regprocedure);
 old:=$s$and not exists(select from negocio.acreditaciones where movimiento_id=m.id)$s$;
 if strpos(src,old)=0 then raise exception 'acreditación inesperada'; end if;
 execute replace(src,old,old||$s$ and not exists(select from negocio.eventos_cheque where movimiento_id=m.id)$s$);

 src:=pg_get_functiondef('privado.listar_comercio(text,integer)'::regprocedure);
 if strpos(src,old)=0 then raise exception 'consulta de conciliación inesperada'; end if;
 execute replace(src,old,old||$s$ and not exists(select from negocio.eventos_cheque where movimiento_id=m.id)$s$);

 src:=pg_get_functiondef('privado.proteger_acreditacion()'::regprocedure);
 old:=$s$elsif exists(select from negocio.acreditaciones$s$;
 if strpos(src,old)=0 then raise exception 'protección de asiento inesperada'; end if;
 execute replace(src,old,$s$elsif exists(select from negocio.eventos_cheque where movimiento_id=new.reversa_de_id)
 or exists(select from negocio.acreditaciones$s$);

 src:=pg_get_functiondef('privado.vinculos_caja_panel()'::regprocedure);
 old:=$s$and r.id is null and a.id is null then 1 else 0 end$s$;
 if strpos(src,old)=0 then raise exception 'proyección de caja inesperada'; end if;
 execute replace(src,old,$s$and r.id is null and a.id is null
  and not exists(select from negocio.eventos_cheque where movimiento_id=m.id) then 1 else 0 end$s$);

 src:=pg_get_functiondef('privado.listar_caja(uuid,integer,text)'::regprocedure);
 old:=$s$and not exists(select from negocio.acreditaciones a where a.movimiento_id=m.id)$s$;
 if strpos(src,old)=0 then raise exception 'libro inesperado'; end if;
 execute replace(src,old,old||$s$ and not exists(select from negocio.eventos_cheque where movimiento_id=m.id)$s$);
end $$;
