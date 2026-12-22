insert into privado.permisos(codigo,descripcion) values
 ('caja.ver','Consultar caja y cheques'),
 ('caja.ajustar','Gestionar cuentas, movimientos y reversiones'),
 ('cheques.conciliar','Registrar cheques y cambios de estado');

create table negocio.cuentas (
 id uuid primary key default gen_random_uuid(),
 nombre varchar(100) not null check (trim(nombre)<>''),
 tipo text not null check (tipo in ('caja','banco')),
 banco varchar(100), referencia varchar(120),
 check ((tipo='banco')=(banco is not null)),
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(), updated_by uuid not null references privado.usuarios,
 version bigint not null default 1,
 deleted_at timestamptz, deleted_by uuid references privado.usuarios, delete_reason varchar(300),
 check (num_nonnulls(deleted_at,deleted_by,delete_reason) in (0,3))
);
create unique index cuenta_activa on negocio.cuentas(lower(nombre)) where deleted_at is null;

create table negocio.movimientos_caja (
 id uuid primary key default gen_random_uuid(),
 cuenta_id uuid not null references negocio.cuentas,
 fecha date not null, sentido text not null check (sentido in ('ingreso','egreso')),
 importe numeric(18,2) not null check (importe>0),
 clase text not null check (clase in ('apertura','ajuste','bancario','operacion','reversion')),
 detalle varchar(300) not null check (trim(detalle)<>''),
 reversa_de_id uuid unique references negocio.movimientos_caja,
 created_by uuid not null references privado.usuarios, created_at timestamptz not null default now(),
 check ((clase='reversion')=(reversa_de_id is not null))
);
create unique index apertura_unica on negocio.movimientos_caja(cuenta_id) where clase='apertura';
create index libro_cuenta on negocio.movimientos_caja(cuenta_id,fecha desc,created_at desc,id);
create index libro_fecha on negocio.movimientos_caja(fecha desc,created_at desc,id);

create table negocio.cheques (
 id uuid primary key default gen_random_uuid(),
 tipo text not null check(tipo in ('propio','tercero')),
 numero varchar(40) not null check(numero ~ '^[A-Z0-9]+$'),
 banco varchar(100) not null, librador varchar(120),
 cuenta_emisora_id uuid references negocio.cuentas,
 recibido_de varchar(120), beneficiario varchar(120),
 importe numeric(18,2) not null check(importe>0),
 emision date, vencimiento date not null check(vencimiento>=emision),
 estado text not null, version bigint not null default 1,
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(), updated_by uuid not null references privado.usuarios,
 check (case tipo when 'propio' then cuenta_emisora_id is not null and librador is null
   and recibido_de is null and estado in ('emitido','entregado','anulado')
  else cuenta_emisora_id is null and librador is not null and beneficiario is null
   and estado in ('cartera','depositado','anulado') end)
);
create unique index cheque_propio on negocio.cheques(cuenta_emisora_id,numero) where tipo='propio';
create unique index cheque_tercero on negocio.cheques(lower(banco),lower(librador),numero) where tipo='tercero';
create index cheques_vencimiento on negocio.cheques(vencimiento,id);
create table negocio.eventos_cheque (
 id uuid primary key default gen_random_uuid(),
 cheque_id uuid not null references negocio.cheques,
 estado_anterior text, estado_nuevo text not null,
 fecha timestamptz not null default now(), motivo varchar(300),
 usuario_id uuid not null references privado.usuarios
);
create index historial_cheque on negocio.eventos_cheque(cheque_id,fecha,id);

-- El rol de comandos solo puede agregar asientos y eventos.
do $$
declare t regclass;
begin
 foreach t in array array['negocio.cuentas','negocio.movimientos_caja','negocio.cheques','negocio.eventos_cheque']::regclass[] loop
  execute format('alter table %s enable row level security',t);
  execute format('revoke all on %s from public,anon,authenticated',t);
  execute format('create policy tesoreria on %s to yensen_runtime using (true) with check (true)',t);
  execute format('grant select,insert on %s to yensen_runtime',t);
 end loop;
end $$;
grant update on negocio.cuentas,negocio.cheques to yensen_runtime;

create function privado.saldo_cuenta(cuenta uuid) returns numeric
language sql stable security invoker set search_path='' as $$
 select coalesce(sum(case sentido when 'ingreso' then importe else -importe end),0.00)
 from negocio.movimientos_caja where cuenta_id=cuenta
$$;
revoke all on function privado.saldo_cuenta from public,anon,authenticated;
grant execute on function privado.saldo_cuenta to yensen_runtime;

create function privado.operar_caja(accion text,clave_peticion uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=privado.actor(); caps text[]:=privado.capacidades(); hoy date:=privado.hoy();
 req privado.solicitudes; cuenta negocio.cuentas; mov negocio.movimientos_caja; ch negocio.cheques;
 firma text:=encode(sha256(convert_to(datos::text,'UTF8')),'hex');
 objetivo text; registro uuid; anterior text; monto numeric; dia date; sentido_nuevo text;
 motivo text:=nullif(trim(datos->>'motivo'),'');
 entidad text:=nullif(trim(regexp_replace(datos->>'banco','[[:space:]]+',' ','g')),'');
 emisor text:=nullif(trim(regexp_replace(datos->>'librador','[[:space:]]+',' ','g')),'');
begin
 if accion is null or accion not in ('cuenta','baja','restaurar','apertura','ajuste','bancario','revertir',
    'propio','tercero','entregar','depositar','anular') or clave_peticion is null
    or jsonb_typeof(datos) is distinct from 'object' or octet_length(datos::text)>5000
 then raise invalid_parameter_value; end if;
 if actor_id is null or not caps @> array['caja.ver',
    case when accion in ('propio','tercero','entregar','depositar','anular') then 'cheques.conciliar' else 'caja.ajustar' end]
    or (accion='baja' and not 'registros.dar_baja'=any(caps))
    or (accion='restaurar' and not caps @> array['registros.ver_papelera','registros.restaurar'])
 then raise insufficient_privilege; end if;
 if accion not in ('cuenta','propio','tercero') and (motivo is null or length(motivo)>300)
 then raise invalid_parameter_value; end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'caja.'||accion,clave_peticion,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes s where s.usuario_id=actor_id
    and s.accion='caja.'||operar_caja.accion and s.clave=clave_peticion;
  if req.huella<>firma then raise exception 'conflicto'; end if;
  return req.resultado;
 end if;

 if accion in ('apertura','ajuste','bancario','propio','tercero') then
  if jsonb_typeof(datos->'importe') is distinct from 'string'
    or datos->>'importe' !~ '^[0-9]{1,16}([.][0-9]{1,2})?$' then raise invalid_parameter_value; end if;
  monto:=(datos->>'importe')::numeric;
  if monto<=0 then raise invalid_parameter_value; end if;
 end if;
 if accion in ('apertura','ajuste','bancario','revertir') then
  dia:=(datos->>'fecha')::date;
  if dia is null or dia>hoy or not isfinite(dia) then raise invalid_parameter_value; end if;
 end if;
 -- La cuenta serializa la apertura, los asientos, las bajas y la emisión.
 if accion='revertir' then
  select * into mov from negocio.movimientos_caja where id=(datos->>'id')::uuid;
  if not found or mov.clase not in ('apertura','ajuste','bancario') or dia<mov.fecha then raise exception 'conflicto'; end if;
 end if;
 if accion in ('apertura','ajuste','bancario','revertir','baja','restaurar','propio') then
  select * into cuenta from negocio.cuentas
   where id=coalesce(mov.cuenta_id,(datos->>'cuenta_id')::uuid) for update;
  if not found or (cuenta.deleted_at is not null)<>(accion='restaurar') then raise exception 'conflicto'; end if;
 end if;

 if accion='cuenta' then
  insert into negocio.cuentas(nombre,tipo,banco,referencia,created_by,updated_by)
   values(trim(regexp_replace(datos->>'nombre','[[:space:]]+',' ','g')),datos->>'tipo',entidad,
     nullif(trim(datos->>'referencia'),''),actor_id,actor_id) returning * into cuenta;
  objetivo:='cuentas'; registro:=cuenta.id;
 elsif accion in ('baja','restaurar') then
  if (datos->>'version')::bigint is distinct from cuenta.version then raise exception 'conflicto'; end if;
  if accion='baja' and (privado.saldo_cuenta(cuenta.id)<>0 or exists(
    select from negocio.cheques where cuenta_emisora_id=cuenta.id and estado in ('emitido','entregado')))
  then raise exception 'cuenta_ocupada'; end if;
  update negocio.cuentas set deleted_at=case when accion='baja' then now() end,
   deleted_by=case when accion='baja' then actor_id end,delete_reason=case when accion='baja' then motivo end,
   updated_by=actor_id,updated_at=now(),version=version+1 where id=cuenta.id returning * into cuenta;
  objetivo:='cuentas'; registro:=cuenta.id;
 elsif accion in ('apertura','ajuste','bancario','revertir') then
  if accion='apertura' and (exists(select from negocio.movimientos_caja where cuenta_id=cuenta.id)
    or exists(select from negocio.cheques where cuenta_emisora_id=cuenta.id)) then raise exception 'apertura_tardia'; end if;
  if accion='bancario' and cuenta.tipo<>'banco' then raise invalid_parameter_value; end if;
  if exists(select from negocio.movimientos_caja where cuenta_id=cuenta.id and clase='apertura' and fecha>dia)
    then raise exception 'fecha_anterior'; end if;
  if accion='revertir' then
   if exists(select from negocio.movimientos_caja where reversa_de_id=mov.id) then raise exception 'conflicto'; end if;
   monto:=mov.importe;
   sentido_nuevo:=case mov.sentido when 'ingreso' then 'egreso' else 'ingreso' end;
  else
   sentido_nuevo:=datos->>'sentido';
  end if;
  insert into negocio.movimientos_caja(cuenta_id,fecha,sentido,importe,clase,detalle,reversa_de_id,created_by)
   values(cuenta.id,dia,sentido_nuevo,monto,case when accion='revertir' then 'reversion' else accion end,
    motivo,mov.id,actor_id) returning * into mov;
  objetivo:='movimientos_caja'; registro:=mov.id;
 else
  if accion in ('propio','tercero') then
   if accion='propio' then
    if cuenta.tipo<>'banco' then raise invalid_parameter_value; end if;
    entidad:=cuenta.banco;
   end if;
   insert into negocio.cheques(tipo,numero,banco,librador,cuenta_emisora_id,recibido_de,beneficiario,
    importe,emision,vencimiento,estado,created_by,updated_by)
   values(accion,upper(regexp_replace(datos->>'numero','[[:space:]-]','','g')),entidad,emisor,cuenta.id,
    nullif(trim(datos->>'recibido_de'),''),nullif(trim(datos->>'beneficiario'),''),monto,
    (datos->>'emision')::date,(datos->>'vencimiento')::date,
    case accion when 'propio' then 'emitido' else 'cartera' end,actor_id,actor_id) returning * into ch;
   if not isfinite(ch.vencimiento) or not isfinite(ch.emision) or ch.emision>hoy then raise invalid_parameter_value; end if;
  else
   select * into ch from negocio.cheques where id=(datos->>'id')::uuid for update;
   if not found or ch.version is distinct from (datos->>'version')::bigint
    or not ((accion='entregar' and ch.estado='emitido') or (accion='depositar' and ch.estado='cartera')
      or (accion='anular' and ch.estado in ('emitido','cartera'))) then raise exception 'conflicto'; end if;
   anterior:=ch.estado;
   update negocio.cheques set estado=case accion when 'entregar' then 'entregado' when 'depositar' then 'depositado' else 'anulado' end,
    version=version+1,updated_by=actor_id,updated_at=now() where id=ch.id returning * into ch;
  end if;
  insert into negocio.eventos_cheque(cheque_id,estado_anterior,estado_nuevo,motivo,usuario_id)
   values(ch.id,anterior,ch.estado,motivo,actor_id);
  objetivo:='cheques'; registro:=ch.id;
 end if;
 insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios,motivo)
 values(actor_id,req.id,accion,objetivo,registro,
  jsonb_strip_nulls(jsonb_build_object('cuenta',cuenta.id,'reversa_de',mov.reversa_de_id,
   'importe',monto::text,'sentido',sentido_nuevo,'estado',ch.estado,'anterior',anterior)),motivo);
 update privado.solicitudes set resultado=jsonb_build_object('id',registro,'version',coalesce(ch.version,cuenta.version,1))
 where id=req.id returning resultado into req.resultado;
 return req.resultado;
end $$;

create function privado.listar_caja(cuenta_id_filtro uuid,pagina int,vista text) returns jsonb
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
    (c.deleted_at is null and m.clase in ('apertura','ajuste','bancario') and r.id is null) reversible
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

create function api.listar_caja(cuenta_id_filtro uuid,pagina int,vista text) returns jsonb
 language sql stable security invoker set search_path='' as $$select privado.listar_caja($1,$2,$3)$$;
create function api.operar_caja(accion text,clave_peticion uuid,datos jsonb) returns jsonb
 language sql security invoker set search_path='' as $$select privado.operar_caja($1,$2,$3)$$;
grant create on schema privado to yensen_runtime;
alter function privado.listar_caja owner to yensen_runtime;
alter function privado.operar_caja owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.listar_caja,privado.operar_caja,api.listar_caja,api.operar_caja from public,anon;
grant execute on function privado.listar_caja,privado.operar_caja,api.listar_caja,api.operar_caja to authenticated;
