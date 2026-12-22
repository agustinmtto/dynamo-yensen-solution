create function privado.unidad_panel(clave uuid,datos jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; m jsonb:=datos->'mandato'; a negocio.publicaciones; estado text:=datos->>'estado_panel'; i negocio.ingresos_stock;
begin
 if estado not in ('Disponible','En preparación','Reservado') or estado is null then raise invalid_parameter_value;end if;
 if datos->>'id' is null then
  if datos->>'tipo'='mandato' then
   datos:=datos||jsonb_build_object('titular_id',privado.guardar('crear',clave,jsonb_build_object('tipo','humana','nombre',m->>'name','telefono',m->>'phone','roles',jsonb_build_array('titular')))->>'id');
  end if;
  r:=privado.operar_stock('ingresar',clave,datos||jsonb_build_object('fecha_ingreso',privado.hoy()));
 else
  r:=privado.operar_stock('editar',clave,datos);
 end if;
 select * into strict i from negocio.ingresos_stock where id=(r->>'id')::uuid for update;
 if estado='Disponible' and i.estado<>'disponible' then r:=privado.operar_stock('disponible',clave,r);
 elsif estado='En preparación' and i.estado<>'preparacion' then r:=privado.operar_stock('preparacion',clave,r);
 elsif estado='Reservado' and not exists(select from negocio.reservas where ingreso_id=i.id and estado='activa')
 then r:=privado.operar_stock('reservar',clave,r);end if;
 select * into a from negocio.publicaciones where ingreso_id=i.id and estado<>'retirado';
 if datos ? 'precio' or a.id is not null then
 perform privado.editar_publicacion('guardar',clave,jsonb_build_object('id',a.id,'version',coalesce(a.version,0),'ingreso_id',i.id,
 'descripcion',coalesce(a.descripcion,concat_ws(' ',datos->>'marca',datos->>'modelo')),'precio_ars',datos->>'precio'));
 end if;
 return r;
end $$;
create function api.unidad_panel(clave uuid,datos jsonb) returns jsonb language sql security invoker set search_path='' return privado.unidad_panel(clave,datos);
grant create on schema privado to yensen_runtime;
alter function privado.unidad_panel owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.unidad_panel,api.unidad_panel from public,anon;
grant execute on function privado.unidad_panel,api.unidad_panel to authenticated;
grant execute on function privado.operar_stock,privado.editar_publicacion to yensen_runtime;
