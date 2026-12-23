do $$
declare
 src text:=pg_get_functiondef('privado.panel()'::regprocedure);
 anchor text:=$s$'date',i.fecha_ingreso,$s$;
begin
 if strpos(src,anchor)=0 then raise exception 'Proyección de ingreso inesperada'; end if;
 execute replace(src,anchor,anchor||$s$'entryLoadedAt',i.created_at,'publicationStatus',a.estado,$s$);
end $$;
