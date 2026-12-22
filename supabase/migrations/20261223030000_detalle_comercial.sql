-- Componer comandos autorizados para guardar cada formulario en una transacción.
create or replace function api.confirmar_panel(accion text,clave_peticion uuid,datos jsonb)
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
  if coalesce(nullif(datos->>'categoria',''),nullif(datos->>'category','')) is not null then
   raise exception 'categoria_credito';
  end if;
  if datos->>'persona_id' is null then
   proveedor:=(api.guardar_persona('crear',clave_peticion,jsonb_build_object('tipo','humana','nombre',datos->>'concepto',
    'roles',jsonb_build_array('acreedor')))->>'id')::uuid;
   datos:=datos||jsonb_build_object('persona_id',proveedor);
  end if;
 elsif accion not in ('gasto','trabajo') then raise invalid_parameter_value;
 end if;
 r:=api.operar_comercio(accion,clave_peticion,datos);
 if datos ? 'pago' then
  perform api.operar_comercio(case when accion='credito' then 'desembolso' else 'pagar_'||accion end,
   clave_peticion,(datos->'pago')||jsonb_build_object('id',r->>'id','importe',datos->>'importe','fecha',datos->>'fecha'));
 end if;
 return r;
end $$;

-- Ampliar solo las proyecciones comerciales de la función vigente.
-- Validar los puntos de inserción para fallar ante una versión inesperada.
do $migration$
declare
 source text := pg_get_functiondef('privado.panel()'::regprocedure);
 old_credit text := $sql$'due',vencimiento,'amount',capital)$sql$;
 old_payment text := $sql$'sale',p.venta_id,'plan',p.plan_id$sql$;
 old_return text := $sql$return jsonb_build_object('rows',filas);$sql$;
begin
 if strpos(source,old_credit)=0 or strpos(source,old_payment)=0 or strpos(source,old_return)=0 then
  raise exception 'Proyección comercial de panel inesperada';
 end if;
 source:=replace(source,old_credit,$sql$'due',vencimiento,'amount',capital,
   'creditor',case when 'personas.ver'=any(caps) then acreedor_id end,
   'receivable',(select d.por_recibir from privado.deudas d where d.tipo='credito' and d.id=creditos.id))$sql$);
 source:=replace(source,old_payment,$sql$'sale',p.venta_id,'plan',p.plan_id,
   'reference',p.referencia,
   'allocation',case p.imputacion when 'comision' then 'Comisión' when 'titular' then 'Fondos del titular' else 'Automática' end,
   'tradeCar',case when 'stock.ver'=any(caps) then (select t.ingreso_recibido_id from negocio.permutas t where t.pago_id=p.id) end,
   'tradeDetail',case when 'stock.ver'=any(caps) then (select concat_ws(' ',t.marca,t.modelo,t.patente) from negocio.permutas t where t.pago_id=p.id) end$sql$);
 source:=replace(source,old_return,$sql$return jsonb_build_object('rows',filas,'creditors',
   case when caps @> array['personas.ver','comercio.ver'] then coalesce((
    select jsonb_agg(jsonb_build_object('id',p.id,'name',p.nombre) order by p.nombre,p.id)
    from negocio.personas p join negocio.roles_persona r on r.persona_id=p.id
    where r.rol='acreedor' and r.deleted_at is null and p.deleted_at is null
   ),'[]'::jsonb) else '[]'::jsonb end);$sql$);
 execute source;
end $migration$;
