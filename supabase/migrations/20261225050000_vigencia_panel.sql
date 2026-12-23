do $$
declare
 src text:=pg_get_functiondef('privado.panel()'::regprocedure);
 veh text:=$s$'entryType',case i.tipo when 'propio' then 'Propio' else 'Mandato' end,$s$;
 man text:=$s$'status',case when m.estado='activo' and m.hasta<privado.hoy() then 'Vencido' else initcap(m.estado) end$s$;
begin
 if strpos(src,veh)=0 or strpos(src,man)=0 then raise exception 'Proyección de mandatos inesperada'; end if;
 src:=replace(src,veh,veh||$s$'mandateAvailable',case when i.tipo='mandato' then
  case when exists(select from negocio.mandatos m where m.ingreso_id=i.id and m.estado='activo'
   and privado.hoy() between m.desde and coalesce(m.hasta,'infinity'::date)) then 1 else 0 end end,$s$);
 execute replace(src,man,man||$s$,'mandateState',m.estado$s$);
end $$;
