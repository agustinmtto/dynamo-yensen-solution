insert into privado.permisos(codigo,descripcion) values ('publicaciones.editar','Gestionar anuncios y fotos del portal');
create table negocio.publicaciones(
 id uuid primary key default gen_random_uuid(), ingreso_id uuid not null references negocio.ingresos_stock,
 descripcion varchar(1500) not null check(trim(descripcion)<>''), precio_ars numeric(15,2) check(precio_ars>0),
 estado text not null check(estado in ('borrador','publicado','pausado','retirado')),
 publicada_at timestamptz, orden_destacado smallint check(orden_destacado>0),
 version bigint not null default 1,created_at timestamptz not null default now(),created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(),updated_by uuid not null references privado.usuarios
);
create unique index anuncio_actual on negocio.publicaciones(ingreso_id) where estado<>'retirado';
create index anuncios_ingreso on negocio.publicaciones(ingreso_id);
create table negocio.fotos_publicacion(
 id uuid primary key default gen_random_uuid(),publicacion_id uuid not null references negocio.publicaciones,
 ruta text unique not null check(ruta=id::text||'.webp'),posicion int not null check(posicion>0),texto_alternativo varchar(120),
 version bigint not null default 1,created_at timestamptz not null default now(),created_by uuid not null references privado.usuarios,
 updated_at timestamptz not null default now(),updated_by uuid not null references privado.usuarios,
 deleted_at timestamptz,deleted_by uuid references privado.usuarios,delete_reason varchar(300),
 check(num_nonnulls(deleted_at,deleted_by,delete_reason) in (0,3))
);
create unique index orden_foto on negocio.fotos_publicacion(publicacion_id,posicion) where deleted_at is null;
create index fotos_anuncio on negocio.fotos_publicacion(publicacion_id);
alter table negocio.publicaciones enable row level security;
alter table negocio.fotos_publicacion enable row level security;
create policy gestionar_anuncios on negocio.publicaciones to yensen_runtime using(true) with check(true);
create policy gestionar_fotos on negocio.fotos_publicacion to yensen_runtime using(true) with check(true);
revoke all on negocio.publicaciones,negocio.fotos_publicacion from public,anon,authenticated;
grant select,insert,update on negocio.publicaciones,negocio.fotos_publicacion to yensen_runtime;

create function privado.retirar_anuncio() returns trigger language plpgsql set search_path='' as $$
begin
 update negocio.publicaciones set estado='retirado',updated_at=now(),updated_by=new.updated_by,version=version+1
 where ingreso_id=new.id and estado<>'retirado';
 return new;
end $$;
revoke all on function privado.retirar_anuncio from public,anon,authenticated;
create trigger retirar_anuncio after update of fecha_salida on negocio.ingresos_stock
 for each row when(new.fecha_salida is not null) execute function privado.retirar_anuncio();

create view privado.oferta with(security_invoker=true) as
 select a.id,concat_ws(' ',u.marca,u.modelo) nombre,u.version_modelo,u.anio,i.km,a.precio_ars,
 u.caja,u.combustible,a.descripcion,a.publicada_at,a.orden_destacado
 from negocio.publicaciones a join negocio.ingresos_stock i on i.id=a.ingreso_id
 join negocio.vehiculos u on u.id=i.vehiculo_id
 where a.estado='publicado' and i.estado='disponible' and u.deleted_at is null
 and not exists(select from negocio.reservas r where r.ingreso_id=i.id and r.estado='activa' and (r.vence_at is null or r.vence_at>now()))
 and (i.tipo='propio' or exists(select from negocio.mandatos m where m.ingreso_id=i.id and m.estado='activo'
 and privado.hoy() between m.desde and m.hasta));
grant select on privado.oferta to yensen_runtime;

create function privado.catalogo() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.nombre,'version',a.version_modelo,'year',a.anio,
 'km',a.km,'price',a.precio_ars,'gear',a.caja,'fuel',a.combustible,'note',a.descripcion,'state','Disponible',
 'gallery',coalesce(f.fotos,'[]'),'photo',f.fotos->>0) order by a.orden_destacado nulls last,a.publicada_at desc,a.id),'[]')
 from privado.oferta a left join lateral (
 select jsonb_agg('/api/catalogo/foto/'||id::text order by posicion) fotos
 from negocio.fotos_publicacion where publicacion_id=a.id and deleted_at is null) f on true
$$;
create function api.catalogo() returns jsonb language sql stable security invoker set search_path='' return privado.catalogo();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('anuncios','anuncios',false,1200000,array['image/webp']);
create function privado.foto_publica(archivo text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from negocio.fotos_publicacion f join privado.oferta a on a.id=f.publicacion_id
 where f.ruta=archivo and f.deleted_at is null)
$$;
create function privado.subir_foto(archivo text) returns boolean language sql stable security definer set search_path='' as $$
 select privado.capacidades() @> array['stock.ver','publicaciones.editar'] and archivo ~ '^[a-f0-9-]{36}[.]webp$'
$$;
create policy mostrar_foto on storage.objects for select to anon,authenticated using(bucket_id='anuncios' and privado.foto_publica(name));
create policy crear_foto on storage.objects for insert to authenticated with check(bucket_id='anuncios' and privado.subir_foto(name));
create function privado.foto_propia(archivo text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from storage.objects o where o.bucket_id='anuncios' and o.name=archivo
 and o.owner_id=auth.uid()::text and o.metadata->>'mimetype'='image/webp' and (o.metadata->>'size')::int between 1 and 1200000)
$$;
revoke all on function privado.foto_propia from public,anon,authenticated;
grant execute on function privado.foto_propia to yensen_runtime;

create function privado.editar_publicacion(accion text,clave_peticion uuid,datos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=privado.actor(); caps text[]:=privado.capacidades(); req privado.solicitudes;
 firma text:=encode(sha256(convert_to(datos::text,'UTF8')),'hex');
 a negocio.publicaciones; i negocio.ingresos_stock; foto uuid:=(datos->>'foto_id')::uuid;
 motivo text:=nullif(trim(datos->>'motivo'),''); precio numeric; ruta_foto text; siguiente int;
begin
 if actor_id is null or not caps @> array['stock.ver','publicaciones.editar']
 or (accion='ocultar' and not 'registros.dar_baja'=any(caps))
 or (accion='restaurar' and not caps @> array['registros.ver_papelera','registros.restaurar'])
 then raise insufficient_privilege; end if;
 if accion is null or accion not in ('guardar','publicar','pausar','retirar','foto','ocultar','restaurar')
 or clave_peticion is null or jsonb_typeof(datos) is distinct from 'object' or octet_length(datos::text)>8000
 or (accion in ('ocultar','restaurar','retirar') and (motivo is null or length(motivo)>300))
 then raise invalid_parameter_value; end if;
 insert into privado.solicitudes(usuario_id,accion,clave,huella) values(actor_id,'anuncio.'||accion,clave_peticion,firma)
 on conflict do nothing returning * into req;
 if not found then
  select * into strict req from privado.solicitudes s where s.usuario_id=actor_id
   and s.accion='anuncio.'||editar_publicacion.accion and s.clave=clave_peticion;
  if req.huella<>firma then raise exception 'conflicto'; end if;
  return req.resultado;
 end if;
 select * into strict i from negocio.ingresos_stock where id=(datos->>'ingreso_id')::uuid and fecha_salida is null for update;
 select * into a from negocio.publicaciones where ingreso_id=i.id and estado<>'retirado' for update;
 if coalesce(a.version,0) is distinct from (datos->>'version')::bigint or (a.id is null and accion<>'guardar')
 or a.id is distinct from (datos->>'id')::uuid then raise exception 'conflicto'; end if;
 if accion='guardar' and datos->>'precio_ars' is not null then precio:=privado.monto(datos->>'precio_ars'); end if;
 if a.id is null then
  insert into negocio.publicaciones(ingreso_id,descripcion,precio_ars,estado,created_by,updated_by)
  values(i.id,trim(datos->>'descripcion'),precio,'borrador',actor_id,actor_id) returning * into a;
 else
  if accion='foto' then
   ruta_foto:=foto::text||'.webp';
   if foto is null or not privado.foto_propia(ruta_foto) then raise invalid_parameter_value; end if;
   select coalesce(max(posicion),0)+1 into siguiente from negocio.fotos_publicacion where publicacion_id=a.id;
   insert into negocio.fotos_publicacion(id,publicacion_id,ruta,posicion,created_by,updated_by)
    values(foto,a.id,ruta_foto,siguiente,actor_id,actor_id);
  elsif accion in ('ocultar','restaurar') then
   update negocio.fotos_publicacion set deleted_at=case when accion='ocultar' then now() end,
    deleted_by=case when accion='ocultar' then actor_id end,delete_reason=case when accion='ocultar' then motivo end,
    updated_at=now(),updated_by=actor_id,version=version+1
    where id=foto and publicacion_id=a.id and (deleted_at is null)=(accion='ocultar');
   if not found then raise exception 'conflicto'; end if;
  elsif accion='publicar' and (i.estado<>'disponible' or a.estado='publicado')
     or accion='pausar' and a.estado<>'publicado' then raise exception 'conflicto';
  end if;
  update negocio.publicaciones set version=version+1,updated_by=actor_id,updated_at=now(),
   estado=case accion when 'publicar' then 'publicado' when 'pausar' then 'pausado' when 'retirar' then 'retirado' else estado end,
   descripcion=case when accion='guardar' then trim(datos->>'descripcion') else descripcion end,
   precio_ars=case when accion='guardar' then precio else precio_ars end,
   publicada_at=case when accion='publicar' then now() else publicada_at end
   where id=a.id returning * into a;
  if accion='publicar' and not exists(select from privado.oferta where id=a.id) then raise exception 'conflicto'; end if;
 end if;
 insert into privado.auditoria(usuario_id,solicitud_id,accion,tabla,registro_id,cambios,motivo)
 values(actor_id,req.id,'anuncio.'||accion,'publicaciones',a.id,jsonb_build_object('version',a.version,'foto',foto),motivo);
 update privado.solicitudes set resultado=jsonb_build_object('id',a.id,'version',a.version) where id=req.id returning resultado into req.resultado;
 return req.resultado;
end $$;

create function privado.listar_publicaciones(pagina int) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades();filas jsonb;
begin
 if not caps @> array['stock.ver','publicaciones.editar'] then raise insufficient_privilege; end if;
 if pagina is null or pagina not between 0 and 100000 then raise invalid_parameter_value; end if;
 select jsonb_agg(x) into filas from (
 select i.id ingreso_id,concat_ws(' ',u.marca,u.modelo,u.patente_normalizada) unidad,i.estado stock,a.id,
 coalesce(a.version,0) version,a.estado,a.descripcion,a.precio_ars::text precio_ars,
 exists(select from privado.oferta where id=a.id) visible,
 (select jsonb_agg(jsonb_build_object('id',f.id,'posicion',f.posicion,'baja',f.deleted_at is not null) order by f.posicion)
 from negocio.fotos_publicacion f where f.publicacion_id=a.id and (f.deleted_at is null or 'registros.ver_papelera'=any(caps))) fotos
 from negocio.ingresos_stock i join negocio.vehiculos u on u.id=i.vehiculo_id
 left join negocio.publicaciones a on a.ingreso_id=i.id and a.estado<>'retirado'
 where i.fecha_salida is null and u.deleted_at is null order by i.fecha_ingreso desc,i.id limit 21 offset pagina*20) x;
 return jsonb_build_object('permisos',caps,'filas',coalesce(filas,'[]'));
end $$;

create function api.listar_publicaciones(pagina int default 0) returns jsonb
 language sql stable security invoker set search_path='' return privado.listar_publicaciones(pagina);
create function api.editar_publicacion(accion text,clave_peticion uuid,datos jsonb) returns jsonb
 language sql security invoker set search_path='' return privado.editar_publicacion(accion,clave_peticion,datos);
grant create on schema privado to yensen_runtime;
alter function privado.subir_foto owner to yensen_runtime;
alter function privado.foto_publica owner to yensen_runtime;
alter function privado.catalogo owner to yensen_runtime;
alter function privado.editar_publicacion owner to yensen_runtime;
alter function privado.listar_publicaciones owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
grant usage on schema api to anon;
revoke all on function privado.catalogo,api.catalogo,privado.foto_publica from public;
grant execute on function privado.catalogo,api.catalogo,privado.foto_publica to anon,authenticated;
revoke all on function privado.editar_publicacion,api.editar_publicacion,privado.listar_publicaciones,
 api.listar_publicaciones,privado.subir_foto from public,anon;
grant execute on function privado.editar_publicacion,api.editar_publicacion,privado.listar_publicaciones,
 api.listar_publicaciones,privado.subir_foto to authenticated;
