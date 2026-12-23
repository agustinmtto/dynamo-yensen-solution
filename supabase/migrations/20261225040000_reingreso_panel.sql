do $$
declare
 src text:=pg_get_functiondef('privado.panel()'::regprocedure);
 anchor text:=$s$'entryLoadedAt',i.created_at,$s$;
begin
 if strpos(src,anchor)=0 then raise exception 'Proyección de ingreso inesperada'; end if;
 execute replace(src,anchor,anchor||$s$'vehicleId',u.id,$s$);
end $$;
