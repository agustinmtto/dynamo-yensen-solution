-- Solo se exponen las funciones invocadoras de api.
create schema api;
create schema privado;
create schema negocio;
create role yensen_runtime nologin noinherit;
grant yensen_runtime to postgres;
grant usage on schema api, privado to authenticated;
grant usage on schema negocio, privado to yensen_runtime;
create function privado.identidad() returns uuid language sql stable security invoker set search_path='' return auth.uid();

create table privado.usuarios (
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid not null unique references auth.users(id),
 nombre text not null check (length(trim(nombre)) between 1 and 120),
 estado text not null default 'activo' check (estado in ('activo','suspendido')),
 created_at timestamptz not null default now()
);
create table privado.permisos (
 id uuid primary key default gen_random_uuid(),
 codigo text not null unique, descripcion text not null
);
insert into privado.permisos(codigo,descripcion) values
 ('accesos.administrar','Administrar accesos'),
 ('personas.ver','Ver personas'), ('personas.editar','Crear y editar personas'),
 ('registros.dar_baja','Dar de baja'), ('registros.ver_papelera','Ver papelera'),
 ('registros.restaurar','Restaurar registros'), ('auditoria.ver','Consultar historial');

create table privado.usuarios_permisos (
 id uuid primary key default gen_random_uuid(),
 usuario_id uuid not null references privado.usuarios,
 permiso_id uuid not null references privado.permisos,
 otorgado_por uuid not null references privado.usuarios,
 created_at timestamptz not null default now(),
 deleted_at timestamptz, deleted_by uuid references privado.usuarios, delete_reason text,
 check (num_nonnulls(deleted_at,deleted_by,delete_reason) in (0,3))
);
create unique index permiso_activo on privado.usuarios_permisos(usuario_id,permiso_id) where deleted_at is null;
create table privado.solicitudes (
 id uuid primary key default gen_random_uuid(),
 usuario_id uuid not null references privado.usuarios,
 accion text not null, clave uuid not null, huella text not null, resultado jsonb,
 created_at timestamptz not null default now(), unique(usuario_id,accion,clave)
);
create table privado.auditoria (
 id uuid primary key default gen_random_uuid(), usuario_id uuid not null references privado.usuarios,
 canal text not null default 'gestion', solicitud_id uuid references privado.solicitudes,
 accion text not null, tabla text not null, registro_id uuid not null,
 cambios jsonb not null default '{}', motivo text, created_at timestamptz not null default now()
);
create index historial on privado.auditoria(tabla,registro_id,created_at desc);

create table negocio.personas (
 id uuid primary key default gen_random_uuid(),
 tipo text not null check(tipo in ('humana','juridica')),
 nombre text not null check(length(trim(nombre)) between 1 and 120),
 documento_fiscal text check(documento_fiscal ~ '^[0-9]{11}$'),
 telefono varchar(40), localidad varchar(100), notas varchar(1000),
 version bigint not null default 1,
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(), updated_by uuid not null references privado.usuarios,
 deleted_at timestamptz, deleted_by uuid references privado.usuarios, delete_reason varchar(300),
 check(num_nonnulls(deleted_at,deleted_by,delete_reason) in (0,3))
);
create unique index documento_activo on negocio.personas(documento_fiscal) where deleted_at is null;
create index listado on negocio.personas(nombre,id);
create table negocio.roles_persona (
 id uuid primary key default gen_random_uuid(), persona_id uuid not null references negocio.personas,
 rol text not null check(rol in ('cliente','titular','proveedor','taller','acreedor')),
 created_at timestamptz not null default now(), created_by uuid not null references privado.usuarios,
 deleted_at timestamptz, deleted_by uuid references privado.usuarios, delete_reason text,
 check(num_nonnulls(deleted_at,deleted_by,delete_reason) in (0,3))
);
create unique index rol_activo on negocio.roles_persona(persona_id,rol) where deleted_at is null;

-- Rol interno sin login. Los empleados nunca reciben permisos sobre tablas.
do $$
declare t regclass;
begin
 foreach t in array array['privado.usuarios','privado.permisos','privado.usuarios_permisos',
 'privado.solicitudes','privado.auditoria','negocio.personas','negocio.roles_persona']::regclass[] loop
  execute format('alter table %s enable row level security',t);
  execute format('create policy runtime on %s to yensen_runtime using (true) with check (true)',t);
  execute format('grant select on %s to yensen_runtime',t);
 end loop;
end $$;
grant insert,update on privado.usuarios_permisos,privado.solicitudes,negocio.personas,negocio.roles_persona to yensen_runtime;
grant insert on privado.auditoria to yensen_runtime;

-- Ejecutar como postgres con el UUID de una identidad ya creada por invitación.
create function privado.alta_usuario(identidad uuid, nombre_usuario text) returns uuid
language plpgsql set search_path='' as $$
declare nuevo uuid; primero boolean;
begin
 lock table privado.usuarios in share row exclusive mode;
 primero := not exists(select from privado.usuarios);
 insert into privado.usuarios(auth_user_id,nombre) values(identidad,nombre_usuario) returning id into nuevo;
 if primero then
  insert into privado.usuarios_permisos(usuario_id,permiso_id,otorgado_por)
   select nuevo,id,nuevo from privado.permisos;
 end if;
 insert into privado.auditoria(usuario_id,canal,accion,tabla,registro_id,cambios)
 values(nuevo,'bootstrap','alta','usuarios',nuevo,jsonb_build_object('administrador_inicial',primero,'operador',session_user));
 return nuevo;
end $$;
revoke all on function privado.alta_usuario from public,anon,authenticated;

create function privado.actor() returns uuid language sql stable set search_path='' as $$
 select id from privado.usuarios where auth_user_id=privado.identidad() and estado='activo'
$$;
create function privado.capacidades() returns text[] language sql stable set search_path='' as $$
 select array(select p.codigo from privado.usuarios_permisos u join privado.permisos p on p.id=u.permiso_id
 where u.usuario_id=privado.actor() and u.deleted_at is null order by p.codigo)
$$;

create function privado.asignar(destino uuid, codigo_permiso text, conceder boolean) returns void
language plpgsql security definer set search_path='' as $$
declare actor_id uuid; permiso uuid;
begin
 perform pg_advisory_xact_lock(793313);
 actor_id := privado.actor();
 if not ('accesos.administrar'=any(privado.capacidades())) or destino=actor_id or conceder is null then
  raise insufficient_privilege;
 end if;
 select id into strict permiso from privado.permisos where codigo=codigo_permiso;
 if conceder then
  insert into privado.usuarios_permisos(usuario_id,permiso_id,otorgado_por) values(destino,permiso,actor_id);
 else
  update privado.usuarios_permisos set deleted_at=now(),deleted_by=actor_id,delete_reason='Revocación'
  where usuario_id=destino and permiso_id=permiso and deleted_at is null;
  if not found then raise exception 'sin_asignacion'; end if;
 end if;
 insert into privado.auditoria(usuario_id,accion,tabla,registro_id,cambios)
 values(actor_id,case when conceder then 'otorgar' else 'revocar' end,'usuarios',destino,jsonb_build_object('permiso',codigo_permiso));
end $$;

create function privado.listar(papelera boolean, pagina integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare caps text[] := privado.capacidades(); filas jsonb;
begin
 if privado.actor() is null or not ('personas.ver'=any(caps))
    or (papelera and not ('registros.ver_papelera'=any(caps))) then raise insufficient_privilege; end if;
 if pagina is null or pagina not between 0 and 100000 or papelera is null then raise invalid_parameter_value; end if;
 select coalesce(jsonb_agg(f),'[]') into filas from (
  select p.id,p.nombre,p.tipo,p.telefono,p.localidad,p.documento_fiscal,p.notas,p.version,p.delete_reason,
    array(select rol from negocio.roles_persona where persona_id=p.id and deleted_at is null order by rol) roles,
    case when 'auditoria.ver'=any(caps) then
     (select jsonb_agg(h) from (select a.accion,a.created_at,u.nombre autor,a.motivo from privado.auditoria a
      join privado.usuarios u on u.id=a.usuario_id where tabla='personas' and registro_id=p.id order by a.created_at desc limit 10) h)
    end historial
  from negocio.personas p where (p.deleted_at is not null)=papelera order by p.nombre,p.id limit 21 offset pagina*20
 ) f;
 return jsonb_build_object('permisos',caps,'filas',filas);
end $$;

create function privado.guardar(accion text, clave_peticion uuid, datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid := privado.actor(); caps text[] := privado.capacidades();
 ficha negocio.personas; peticion privado.solicitudes;
 firma text := encode(sha256(convert_to(datos::text,'UTF8')),'hex');
 motivo_baja text := nullif(trim(datos->>'motivo'),'');
 roles text[];
begin
 if not caps @> array['personas.ver','personas.editar']
 or (accion='baja' and not ('registros.dar_baja'=any(caps)))
 or (accion='restaurar' and not caps @> array['registros.ver_papelera','registros.restaurar'])
 then raise insufficient_privilege; end if;
 if accion is null or accion not in ('crear','editar','baja','restaurar') or jsonb_typeof(datos) is distinct from 'object'
 or clave_peticion is null or octet_length(datos::text)>16000 then raise invalid_parameter_value; end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,accion,clave_peticion,firma)
 on conflict do nothing returning * into peticion;
 if not found then
  select s.* into strict peticion from privado.solicitudes s where s.usuario_id=actor_id and s.accion=guardar.accion and s.clave=clave_peticion;
  if peticion.huella<>firma then raise exception 'conflicto'; end if;
  return peticion.resultado;
 end if;
 if accion<>'crear' then
  select * into ficha from negocio.personas where id=(datos->>'id')::uuid for update;
  if not found or ficha.version is distinct from (datos->>'version')::bigint
    or (ficha.deleted_at is not null)<>(accion='restaurar') then raise exception 'conflicto'; end if;
 end if;
 if accion in ('crear','editar') then
  roles := array(select distinct jsonb_array_elements_text(datos->'roles'));
  if cardinality(roles)=0 then raise invalid_parameter_value; end if;
  if accion='crear' then
   insert into negocio.personas(tipo,nombre,telefono,documento_fiscal,localidad,notas,created_by,updated_by)
   values(datos->>'tipo',trim(datos->>'nombre'),datos->>'telefono',datos->>'documento_fiscal',datos->>'localidad',datos->>'notas',actor_id,actor_id)
   returning * into ficha;
  else
   update negocio.personas set nombre=trim(datos->>'nombre'),tipo=datos->>'tipo',telefono=datos->>'telefono',
    documento_fiscal=datos->>'documento_fiscal',localidad=datos->>'localidad',notas=datos->>'notas',
    updated_at=now(),updated_by=actor_id,version=version+1 where id=ficha.id returning * into ficha;
   update negocio.roles_persona set deleted_at=now(),deleted_by=actor_id,delete_reason='Cambio de roles'
    where persona_id=ficha.id and deleted_at is null and not (rol=any(roles));
  end if;
  insert into negocio.roles_persona(persona_id,rol,created_by)
   select ficha.id,r,actor_id from unnest(roles) r on conflict do nothing;
 else
  if motivo_baja is null or length(motivo_baja)>300 then raise invalid_parameter_value; end if;
  update negocio.personas set deleted_at=case when accion='baja' then now() end,
   deleted_by=case when accion='baja' then actor_id end,delete_reason=case when accion='baja' then motivo_baja end,
   updated_at=now(),updated_by=actor_id,version=version+1 where id=ficha.id returning * into ficha;
 end if;
 insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios,motivo)
 values(actor_id,peticion.id,accion,'personas',ficha.id,jsonb_build_object('version',ficha.version,'roles',roles),motivo_baja);
 update privado.solicitudes set resultado=jsonb_build_object('id',ficha.id,'version',ficha.version)
 where id=peticion.id returning resultado into peticion.resultado;
 return peticion.resultado;
end $$;

create function api.listar_personas(papelera boolean,pagina integer) returns jsonb
language sql stable security invoker set search_path='' as $$select privado.listar($1,$2)$$;
create function api.guardar_persona(accion text,clave_peticion uuid,datos jsonb) returns jsonb
language sql security invoker set search_path='' as $$select privado.guardar($1,$2,$3)$$;
create function api.asignar_permiso(destino uuid,codigo_permiso text,conceder boolean) returns void
language sql security invoker set search_path='' as $$select privado.asignar($1,$2,$3)$$;

grant create on schema privado to yensen_runtime;
alter function privado.listar owner to yensen_runtime;
alter function privado.guardar owner to yensen_runtime;
alter function privado.asignar owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on all functions in schema privado,api from public,anon,authenticated;
grant execute on function privado.identidad,privado.actor,privado.capacidades to yensen_runtime;
grant execute on function privado.listar,privado.guardar,privado.asignar to authenticated;
grant execute on all functions in schema api to authenticated;
