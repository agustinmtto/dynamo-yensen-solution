create or replace function privado.fondos(v negocio.ventas)
returns table(pendiente numeric,reservado numeric,asignado numeric,comision_asignada numeric)
language sql stable set search_path='' as $$
 with resumen as (
 select coalesce(sum(p.importe) filter(where p.concepto='liquidacion'),0) liquidado,
 coalesce(sum(p.importe) filter(where p.destino='titular'),0) directo,
 coalesce(sum(p.importe) filter(where p.concepto<>'liquidacion' and a.id is not null and p.imputacion<>'comision'),0) efectivo,
 coalesce(sum(p.importe) filter(where p.imputacion='titular'),0) titular,
 coalesce(sum(p.importe) filter(where p.imputacion='comision'),0) comision
 from negocio.pagos p left join negocio.acreditaciones a on a.pago_id=p.id
 left join negocio.planes l on l.id=p.plan_id
 where (p.venta_id=v.id or l.venta_id=v.id) and p.estado='confirmado')
 select v.importe_titular-directo-liquidado,
 case when v.mandato_id is not null then greatest(0,least(v.importe_titular-directo-liquidado,efectivo-liquidado)) end,titular,comision from resumen
$$;
