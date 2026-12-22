insert into privado.permisos(codigo,descripcion) values
 ('stock.ver','Ver stock'),('stock.editar','Gestionar vehículos e ingresos'),
 ('stock.ver_costos','Ver y registrar costos de ingreso'),('stock.reservar','Reservar y liberar'),
 ('mandatos.gestionar','Gestionar mandatos'),('mandatos.ver_documentos','Ver documentos privados');

-- Los administradores existentes no reciben permisos operativos automáticamente.
create table negocio.vehiculos (
 id uuid primary key default gen_random_uuid(),
 marca varchar(60) not null check(trim(marca)<>''), modelo varchar(100) not null check(trim(modelo)<>''),
 patente_normalizada varchar(16) check(patente_normalizada ~ '^[A-Z0-9]+$'),
 chasis varchar(32) check(chasis ~ '^[A-Z0-9]+$'), version_modelo varchar(100),
 anio int check(anio between 1886 and 2200), carroceria varchar(50), combustible varchar(50), caja varchar(50),
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(), updated_by uuid not null references privado.usuarios,
 version bigint not null default 1, deleted_at timestamptz, deleted_by uuid references privado.usuarios, delete_reason varchar(300),
 check(num_nonnulls(deleted_at,deleted_by,delete_reason) in (0,3))
);
create unique index patente_activa on negocio.vehiculos(patente_normalizada) where deleted_at is null;
create unique index chasis_activo on negocio.vehiculos(chasis) where deleted_at is null;

create table negocio.ingresos_stock (
 id uuid primary key default gen_random_uuid(), vehiculo_id uuid not null references negocio.vehiculos,
 tipo text not null check(tipo in ('propio','mandato')), fecha_ingreso date not null,
 km integer check(km>=0), color varchar(50), costo_ingreso numeric(18,2) check(costo_ingreso>=0 and tipo='propio'),
 estado text not null check(estado in ('preparacion','disponible','retirado','vendido')),
 fecha_salida date check(fecha_salida>=fecha_ingreso), nota_interna varchar(1000),
 check((estado in ('vendido','retirado'))=(fecha_salida is not null)),
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(), updated_by uuid not null references privado.usuarios,
 version bigint not null default 1
);
create unique index ingreso_abierto on negocio.ingresos_stock(vehiculo_id) where fecha_salida is null;
create index ingresos_vehiculo on negocio.ingresos_stock(vehiculo_id,fecha_ingreso);
create index ingresos_fecha on negocio.ingresos_stock(fecha_ingreso,id);

create table negocio.mandatos (
 id uuid primary key default gen_random_uuid(), ingreso_id uuid not null references negocio.ingresos_stock,
 titular_id uuid not null references negocio.personas,
 desde date not null, hasta date not null check(hasta>=desde),
 precio_acordado numeric(18,2) not null check(precio_acordado>0),
 tipo_comision text not null check(tipo_comision in ('fija','porcentual')),
 valor_comision numeric(18,4) not null check(valor_comision>=0 and
   case tipo_comision when 'porcentual' then valor_comision<=100
   else valor_comision<=precio_acordado and valor_comision=round(valor_comision,2) end),
 referencia varchar(250), estado text not null default 'activo'
 check(estado in ('activo','devuelto','cancelado','vencido','vendido')),
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(), updated_by uuid not null references privado.usuarios,
 version bigint not null default 1
);
create unique index mandato_activo on negocio.mandatos(ingreso_id) where estado='activo';
create index mandatos_ingreso on negocio.mandatos(ingreso_id);
create index mandatos_titular on negocio.mandatos(titular_id);
create index mandatos_vigencia on negocio.mandatos(hasta) where estado='activo';

create table negocio.reservas (
 id uuid primary key default gen_random_uuid(), ingreso_id uuid not null references negocio.ingresos_stock,
 persona_id uuid references negocio.personas,
 inicio timestamptz not null default now(), vence_at timestamptz check(vence_at>inicio),
 estado text not null default 'activa' check(estado in ('activa','liberada','vencida','convertida')),
 fin timestamptz, check((estado='activa')=(fin is null)),
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(), updated_by uuid not null references privado.usuarios,
 version bigint not null default 1
);
create unique index reserva_activa on negocio.reservas(ingreso_id) where estado='activa';
create index reservas_ingreso on negocio.reservas(ingreso_id,inicio);
create index reservas_persona on negocio.reservas(persona_id);

create table negocio.documentos_mandato (
 id uuid primary key default gen_random_uuid(), mandato_id uuid not null references negocio.mandatos,
 ruta text not null unique, nombre varchar(200) not null,
 tamano bigint not null check(tamano between 1 and 700000),
 tipo_mime text not null default 'application/pdf' check(tipo_mime='application/pdf'),
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(), updated_by uuid not null references privado.usuarios,
 version bigint not null default 1, deleted_at timestamptz, deleted_by uuid references privado.usuarios, delete_reason varchar(300),
 check(num_nonnulls(deleted_at,deleted_by,delete_reason) in (0,3))
);
create index documentos_acuerdo on negocio.documentos_mandato(mandato_id,created_at);

do $$
declare t regclass;
begin
 foreach t in array array['negocio.vehiculos','negocio.ingresos_stock','negocio.reservas',
  'negocio.mandatos','negocio.documentos_mandato']::regclass[] loop
  execute format('alter table %s enable row level security',t);
  execute format('create policy operaciones on %s to yensen_runtime using (true) with check (true)',t);
  execute format('grant select,insert,update on %s to yensen_runtime',t);
 end loop;
end $$;

-- No perder al titular o comprador durante un compromiso abierto.
create function privado.proteger_persona_stock() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.deleted_at is null and new.deleted_at is not null and (
  exists(select from negocio.mandatos where titular_id=new.id and estado='activo')
  or exists(select from negocio.reservas where persona_id=new.id and estado='activa' and (vence_at is null or vence_at>now()))
 ) then raise exception 'persona_comprometida'; end if;
 return new;
end $$;
revoke all on function privado.proteger_persona_stock from public;
create trigger proteger_persona_stock before update of deleted_at on negocio.personas
 for each row execute function privado.proteger_persona_stock();

create function privado.hoy() returns date language sql stable set search_path='' as $$
 select (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;

-- Un único contrato de comandos, con revisión del ingreso para todos sus cambios.
create function privado.operar_stock(accion text,clave_peticion uuid,datos jsonb) returns jsonb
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

create function privado.listar_stock(vista text,pagina int,buscar text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades(); filas jsonb;
begin
 if not ('stock.ver'=any(caps)) or (vista='papelera' and not ('registros.ver_papelera'=any(caps))) then raise insufficient_privilege; end if;
 if pagina is null or pagina not between 0 and 100000 or vista not in ('actual','mandatos','historial','papelera') or length(buscar)>80 then raise invalid_parameter_value; end if;
 select coalesce(jsonb_agg(f),'[]') into filas from (
 select i.id,i.version,i.tipo,i.estado,i.fecha_ingreso,i.fecha_salida,i.km,i.color,
  v.id vehiculo_id,v.version version_vehiculo,v.marca,v.modelo,v.version_modelo,v.anio,v.carroceria,v.combustible,v.caja,
  case when 'stock.editar'=any(caps) then v.patente_normalizada end patente,
  case when 'stock.editar'=any(caps) then v.chasis end chasis,
  case when 'stock.editar'=any(caps) then i.nota_interna end nota_interna,
  case when 'stock.ver_costos'=any(caps) then i.costo_ingreso::text end costo_ingreso,
  not exists(select from negocio.ingresos_stock x where x.vehiculo_id=v.id and x.fecha_salida is null) libre,
  case when r.id is not null then jsonb_build_object('hasta',(r.vence_at at time zone 'America/Argentina/Buenos_Aires')::date-1,
   'comprador',case when 'personas.ver'=any(caps) then c.nombre end) end reserva,
  case when m.id is not null then jsonb_build_object('id',m.id,'desde',m.desde,'hasta',m.hasta,
   'estado',case when m.estado='activo' and m.hasta<privado.hoy() then 'vencido' else m.estado end,
   'titular',case when caps @> array['mandatos.gestionar','personas.ver'] then t.nombre end,
   'precio',case when 'mandatos.gestionar'=any(caps) then m.precio_acordado::text end,
   'comision',case when 'mandatos.gestionar'=any(caps) then m.valor_comision::text end,
   'modalidad',case when 'mandatos.gestionar'=any(caps) then m.tipo_comision end,
   'referencia',case when 'mandatos.gestionar'=any(caps) then m.referencia end) end mandato,
  case when 'mandatos.ver_documentos'=any(caps) and v.deleted_at is null then
   coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'ruta',case when d.deleted_at is null then d.ruta end,
    'nombre',d.nombre) order by d.created_at desc) from negocio.documentos_mandato d
    where d.mandato_id=m.id and (d.deleted_at is null or 'registros.ver_papelera'=any(caps))),'[]') else '[]' end documentos
 from negocio.ingresos_stock i join negocio.vehiculos v on v.id=i.vehiculo_id
 left join negocio.reservas r on r.ingreso_id=i.id and r.estado='activa' and (r.vence_at is null or r.vence_at>now())
 left join negocio.personas c on c.id=r.persona_id and c.deleted_at is null
 left join lateral (select * from negocio.mandatos where ingreso_id=i.id order by created_at desc limit 1) m on true
 left join negocio.personas t on t.id=m.titular_id and t.deleted_at is null
 where (v.deleted_at is not null)=(vista='papelera')
 and case vista when 'papelera' then i.id=(select id from negocio.ingresos_stock where vehiculo_id=v.id order by created_at desc limit 1)
 when 'historial' then i.fecha_salida is not null when 'mandatos' then i.tipo='mandato' and i.fecha_salida is null
 else i.fecha_salida is null end
 and (concat_ws(' ',v.marca,v.modelo,case when 'stock.editar'=any(caps) then v.patente_normalizada end) ilike '%'||buscar||'%')
 order by i.fecha_ingreso desc,i.created_at desc,i.id limit 21 offset pagina*20
 ) f;
 return jsonb_build_object('permisos',caps,'hoy',privado.hoy(),'filas',filas);
end $$;

create function privado.contactos_stock(buscar text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades();
begin
 if not caps @> array['stock.ver','personas.ver'] or not caps && array['stock.reservar','mandatos.gestionar']
 then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(f),'[]') from (
  select p.id,p.nombre,p.localidad,r.rol from negocio.personas p join negocio.roles_persona r on r.persona_id=p.id
  where p.deleted_at is null and r.deleted_at is null and p.nombre ilike '%'||left(buscar,80)||'%'
   and ((r.rol='titular' and 'mandatos.gestionar'=any(caps)) or (r.rol='cliente' and 'stock.reservar'=any(caps)))
  order by p.nombre,p.id,r.rol limit 40) f);
end $$;
create function api.contactos_stock(buscar text) returns jsonb language sql stable security invoker set search_path=''
as $$select privado.contactos_stock($1)$$;
create function api.listar_stock(vista text,pagina int,buscar text) returns jsonb language sql stable security invoker set search_path=''
as $$select privado.listar_stock($1,$2,$3)$$;
create function api.operar_stock(accion text,clave_peticion uuid,datos jsonb) returns jsonb language sql security invoker set search_path=''
as $$select privado.operar_stock($1,$2,$3)$$;
grant create on schema privado to yensen_runtime;
alter function privado.operar_stock owner to yensen_runtime;
alter function privado.listar_stock owner to yensen_runtime;
alter function privado.contactos_stock owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.hoy,privado.operar_stock,privado.listar_stock,privado.contactos_stock,
 api.operar_stock,api.listar_stock,api.contactos_stock from public,anon;
grant execute on function privado.hoy to yensen_runtime;
grant execute on function privado.operar_stock,privado.listar_stock,privado.contactos_stock,
 api.operar_stock,api.listar_stock,api.contactos_stock to authenticated;
