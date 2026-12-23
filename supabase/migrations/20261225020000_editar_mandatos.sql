create or replace function privado.acuerdo_panel(clave uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=privado.actor(); caps text[]:=privado.capacidades();
 r jsonb; m negocio.mandatos; i negocio.ingresos_stock; antes jsonb; condiciones jsonb:=datos->'condiciones'; p negocio.personas; documento uuid; req privado.solicitudes;
 archivo uuid:=coalesce((datos->>'pdf_id')::uuid,clave);
 ruta_pdf text:=archivo::text||'/'||archivo::text||'.pdf';
 tamano_pdf bigint:=(datos->>'tamano_pdf')::bigint;
 firma text:=encode(sha256(convert_to(datos::text,'UTF8')),'hex');
begin
 if actor_id is null or not caps @> array['stock.ver','mandatos.gestionar','personas.ver']
 or (tamano_pdf is not null and not 'mandatos.ver_documentos'=any(caps))
 or (datos ? 'telefono' and not 'personas.editar'=any(caps)) then raise insufficient_privilege; end if;
 if clave is null or jsonb_typeof(datos) is distinct from 'object'
 or (datos ? 'pdf_id' and tamano_pdf is null) then raise invalid_parameter_value; end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'panel.acuerdo',clave,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes s where s.usuario_id=actor_id and s.accion='panel.acuerdo' and s.clave=acuerdo_panel.clave;
  if req.huella<>firma then raise exception 'conflicto';end if;
  return req.resultado;
 end if;
 if tamano_pdf is not null and not privado.pdf_valido(ruta_pdf,archivo,tamano_pdf) then raise insufficient_privilege; end if;
 if datos ? 'mandato_id' then
  if datos-array['mandato_id','version','version_titular','telefono','referencia','tamano_pdf','pdf_id','condiciones']<>'{}'::jsonb
  or (tamano_pdf is null and not datos ?| array['telefono','referencia','condiciones']) then raise invalid_parameter_value; end if;
  select * into i from negocio.ingresos_stock where id=(select ingreso_id from negocio.mandatos where id=(datos->>'mandato_id')::uuid) for update;
  if not found or i.fecha_salida is not null then raise exception 'mandato_cerrado'; end if;
  select * into m from negocio.mandatos where id=(datos->>'mandato_id')::uuid and estado='activo' for update;
  if not found or m.version is distinct from (datos->>'version')::bigint then raise exception 'conflicto';end if;
  antes:=jsonb_build_object('holderId',m.titular_id,'date',m.desde,'due',m.hasta,'agreedPrice',m.precio_acordado,
   'commissionType',m.tipo_comision,'commission',m.valor_comision,'agreement',m.referencia);
  if condiciones is not null then
   if jsonb_typeof(condiciones) <> 'object' or condiciones-array['titular_documento','desde','hasta','precio_acordado','tipo_comision','valor_comision'] <> '{}'::jsonb then raise invalid_parameter_value; end if;
   if condiciones ? 'titular_documento' then
    if datos ? 'telefono' then raise exception 'titular_telefono'; end if;
    select * into p from negocio.personas where documento_fiscal=condiciones->>'titular_documento' and deleted_at is null for update;
    if not found or not exists(select from negocio.roles_persona where persona_id=p.id and rol='titular' and deleted_at is null) then raise exception 'titular_no_encontrado'; end if;
    m.titular_id:=p.id;
   end if;
   if condiciones ? 'desde' then m.desde:=(condiciones->>'desde')::date; end if;
   if condiciones ? 'hasta' then m.hasta:=(condiciones->>'hasta')::date; end if;
   if condiciones ? 'precio_acordado' then
    if condiciones->>'precio_acordado' !~ '^[0-9]{1,16}([.][0-9]{1,2})?$' then raise exception 'mandato_importe'; end if;
    m.precio_acordado:=(condiciones->>'precio_acordado')::numeric;
   end if;
   if condiciones ? 'tipo_comision' then m.tipo_comision:=condiciones->>'tipo_comision'; end if;
   if condiciones ? 'valor_comision' then
    if condiciones->>'valor_comision' !~ '^[0-9]{1,14}([.][0-9]{1,4})?$' then raise exception 'mandato_comision'; end if;
    m.valor_comision:=(condiciones->>'valor_comision')::numeric;
   end if;
   if m.desde is null or m.desde>i.fecha_ingreso or (m.hasta is not null and (m.hasta<privado.hoy() or m.hasta<m.desde))
    or exists(select from negocio.reservas where ingreso_id=i.id and estado='activa' and (vence_at is null or vence_at>now()) and m.hasta is not null and (vence_at is null or (vence_at at time zone 'America/Argentina/Buenos_Aires')::date>m.hasta+1))
    then raise exception 'mandato_fechas'; end if;
   if m.precio_acordado is null or m.precio_acordado<=0 then raise exception 'mandato_importe'; end if;
   if m.valor_comision is null or m.tipo_comision not in ('fija','porcentual') or m.valor_comision<0 or
    (m.tipo_comision='porcentual' and m.valor_comision>100) or (m.tipo_comision='fija' and (m.valor_comision>m.precio_acordado or m.valor_comision<>round(m.valor_comision,2)))
    then raise exception 'mandato_comision'; end if;
  elsif m.hasta<privado.hoy() then raise exception 'mandato_fechas'; end if;
  if datos ? 'telefono' then
   select * into strict p from negocio.personas where id=m.titular_id and deleted_at is null for update;
   perform privado.guardar('editar',clave,jsonb_build_object('id',p.id,'version',datos->'version_titular',
    'roles',array(select rol from negocio.roles_persona where persona_id=p.id and deleted_at is null order by rol),
    'tipo',p.tipo,'notas',p.notas,'nombre',p.nombre,'telefono',nullif(datos->>'telefono',''),
    'documento_fiscal',p.documento_fiscal,'localidad',p.localidad));
  end if;
  if datos ? 'referencia' then m.referencia:=nullif(trim(datos->>'referencia'),''); end if;
  r:=jsonb_build_object('id',m.id);
 else
  if datos->>'tipo' is distinct from 'mandato' or datos ? 'id' or tamano_pdf is null then raise invalid_parameter_value; end if;
  r:=privado.guardar_unidad(clave,datos);
  select * into strict m from negocio.mandatos where ingreso_id=(r->>'id')::uuid and estado='activo' for update;
 end if;
 if tamano_pdf is not null then
  insert into negocio.documentos_mandato(mandato_id,ruta,nombre,tamano,created_by,updated_by)
  values(m.id,ruta_pdf,'Acuerdo Yensen.pdf',tamano_pdf,actor_id,actor_id) returning id into documento;
  insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios)
  values(actor_id,req.id,'adjuntar','documentos_mandato',documento,jsonb_build_object('mandato',m.id));
 end if;
 update negocio.mandatos set titular_id=m.titular_id,desde=m.desde,hasta=m.hasta,precio_acordado=m.precio_acordado,tipo_comision=m.tipo_comision,valor_comision=m.valor_comision,referencia=m.referencia,version=version+1,updated_by=actor_id,updated_at=now() where id=m.id;
 insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios)
 values(actor_id,req.id,'panel.cambio','panel.mandatos',m.id,jsonb_build_object('antes',coalesce(antes,'{}'::jsonb),'despues',
  jsonb_build_object('holderId',m.titular_id,'date',m.desde,'due',m.hasta,'agreedPrice',m.precio_acordado,'commissionType',m.tipo_comision,'commission',m.valor_comision,'agreement',m.referencia) || jsonb_strip_nulls(jsonb_build_object(
  'phone',case when datos ? 'telefono' then 'Actualizado' end,'attachment',case when documento is not null then 'PDF adjuntado' end))));
 update privado.solicitudes set resultado=r where id=req.id;
 return r;
end $$;

