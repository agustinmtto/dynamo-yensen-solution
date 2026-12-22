-- La cantidad de fotos activas ya se conoce en listar_publicaciones.
-- Conservar los mismos permisos y nunca devolver rutas ni IDs privados.
do $migration$
declare
 source text := pg_get_functiondef('privado.panel()'::regprocedure);
 anchor text := $sql$'adRev',coalesce(a.version,0),'adId',a.id$sql$;
begin
 if strpos(source,anchor)=0 then raise exception 'Proyección de stock inesperada'; end if;
 source:=replace(source,anchor,anchor||$sql$,
   'photoCount',case when caps @> array['stock.ver','publicaciones.editar'] and i.fecha_salida is null
    then (select count(*) from negocio.fotos_publicacion f where f.publicacion_id=a.id and f.deleted_at is null)
   end$sql$);
 execute source;
end $migration$;
