-- Guardar cambios de campos visibles en la auditoría existente. Excluir documentos, teléfonos y notas.
create function privado.campos_panel(tabla text,d jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_strip_nulls(case tabla
 when 'personas' then jsonb_build_object('name',d->'nombre','city',d->'localidad')
 when 'vehiculos' then jsonb_build_object('brand',d->'marca','model',d->'modelo','year',d->'anio','gear',d->'caja','fuel',d->'combustible')
 when 'ingresos_stock' then jsonb_build_object('state',case d->>'estado' when 'preparacion' then 'En preparación' when 'retirado' then 'Fuera de stock' else initcap(d->>'estado') end,'km',d->>'km','color',d->'color')
 when 'mandatos' then jsonb_build_object('status',initcap(d->>'estado'),'date',d->'desde','due',d->'hasta','agreedPrice',d->'precio_acordado')
 when 'publicaciones' then jsonb_build_object('price',d->'precio_ars')
 when 'cheques' then jsonb_build_object('status',case d->>'estado' when 'cartera' then 'En cartera' else initcap(d->>'estado') end,'amount',d->'importe','due',d->'vencimiento')
 else '{}'::jsonb end)
$$;
create function privado.cambio_panel() returns trigger language plpgsql set search_path='' as $$
declare antes jsonb:='{}'; despues jsonb:=privado.campos_panel(tg_table_name,to_jsonb(new)); actor_id uuid:=privado.actor();
begin
 if actor_id is null then return new; end if;
 if tg_op='UPDATE' then antes:=privado.campos_panel(tg_table_name,to_jsonb(old));end if;
 if antes<>despues then
  insert into privado.auditoria(usuario_id,accion,tabla,registro_id,cambios)
  values(actor_id,'panel.cambio','panel.'||tg_table_name,new.id,jsonb_build_object('antes',antes,'despues',despues));
 end if;
 return new;
end $$;
do $$declare t text;
begin
 foreach t in array array['personas','vehiculos','ingresos_stock','mandatos','publicaciones','cheques'] loop
 execute format('create trigger cambio_panel after insert or update on negocio.%I for each row execute function privado.cambio_panel()',t);
 end loop;
end $$;
revoke all on function privado.campos_panel,privado.cambio_panel from public,anon,authenticated;
grant execute on function privado.campos_panel,privado.cambio_panel to yensen_runtime;

create function privado.historial_panel(registro uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caps text[]:=privado.capacidades();
begin
 if not 'auditoria.ver'=any(caps) then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(x),'[]') from (
 select a.created_at as time,jsonb_build_object('v',a.cambios->'antes') as previous,
 jsonb_build_object('v',a.cambios->'despues') as current
 from privado.auditoria a where a.accion='panel.cambio' and (
 (a.registro_id=registro and (
 (a.tabla='panel.personas' and 'personas.ver'=any(caps) and exists(select from negocio.personas where id=registro and deleted_at is null))
 or (a.tabla='panel.cheques' and 'caja.ver'=any(caps))
 or (a.tabla='panel.mandatos' and caps @> array['stock.ver','mandatos.gestionar','personas.ver'])))
 or ('stock.ver'=any(caps) and exists(select from negocio.ingresos_stock i join negocio.vehiculos u on u.id=i.vehiculo_id
 where i.id=registro and u.deleted_at is null and ((a.tabla='panel.ingresos_stock' and a.registro_id=i.id)
 or (a.tabla='panel.vehiculos' and a.registro_id=u.id)
 or (a.tabla='panel.publicaciones' and exists(select from negocio.publicaciones where id=a.registro_id and ingreso_id=i.id))))))
 order by a.created_at desc,a.id limit 50) x);
end $$;
create function api.historial_panel(registro uuid) returns jsonb language sql stable security invoker set search_path='' return privado.historial_panel(registro);
grant create on schema privado to yensen_runtime;
alter function privado.historial_panel owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.historial_panel,api.historial_panel from public,anon;
grant execute on function privado.historial_panel,api.historial_panel to authenticated;
