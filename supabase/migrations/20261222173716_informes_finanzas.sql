-- Los períodos filtran flujos. Los saldos siempre se leen al presente.
create function privado.informes(desde date,hasta date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare hoy date:=privado.hoy(); inicio date:=coalesce(desde,date_trunc('month',hoy)::date);
 fin date:=coalesce(hasta,hoy); saldo numeric; reservado numeric; meses jsonb; periodo jsonb; deudas jsonb;
begin
 if not 'finanzas.ver'=any(privado.capacidades()) then raise insufficient_privilege; end if;
 if not isfinite(inicio) or not isfinite(fin) or inicio>fin or fin>hoy then raise invalid_parameter_value; end if;
 select coalesce(sum(case when sentido='ingreso' then importe else -importe end),0.00),
 jsonb_build_object('entradas',coalesce(sum(importe) filter(where fecha between inicio and fin and sentido='ingreso'),0.00)::text,
 'salidas',coalesce(sum(importe) filter(where fecha between inicio and fin and sentido='egreso'),0.00)::text)
 into saldo,periodo from negocio.movimientos_caja;
 select coalesce(sum(f.reservado),0.00) into reservado from negocio.ventas v
 cross join lateral privado.fondos(v) f where v.mandato_id is not null;
 select periodo||jsonb_build_object('operaciones',count(*),'ventas',coalesce(sum(total),0.00)::text,
 'ingreso_comercial',coalesce(sum(coalesce(comision,total)),0.00)::text) into periodo
 from negocio.ventas where fecha between inicio and fin;
 select jsonb_agg(x order by mes) into meses from (
  select m::date mes,count(v.id) filter(where mandato_id is null) propios,count(mandato_id) mandatos,
  coalesce(sum(v.total),0.00)::text importe
  from generate_series(date_trunc('month',hoy)-interval '5 months',date_trunc('month',hoy),interval '1 month') m
  left join negocio.ventas v on v.fecha>=m::date and v.fecha<(m+interval '1 month')::date group by m) x;
 select jsonb_build_object(
 'cobrar',coalesce(sum(d.saldo) filter(where tipo='cobro'),0.00)::text,
 'taller',coalesce(sum(d.saldo) filter(where tipo='trabajo'),0.00)::text,
 'gastos',coalesce(sum(d.saldo) filter(where tipo='gasto'),0.00)::text,
 'creditos',coalesce(sum(d.saldo) filter(where tipo='credito'),0.00)::text)
 into deudas from privado.deudas d;
 return jsonb_build_object('desde',inicio,'hasta',fin,'hoy',hoy,'saldo',saldo::text,
 'reservado',round(reservado,2)::text,'disponible',round(saldo-reservado,2)::text,
 'periodo',periodo,'meses',meses,'deudas',deudas,'permisos',privado.capacidades());
end $$;
create function api.informes(desde date default null,hasta date default null) returns jsonb
 language sql stable security invoker set search_path='' as $$select privado.informes($1,$2)$$;
grant create on schema privado to yensen_runtime;
alter function privado.informes owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.informes,api.informes from public,anon;
grant execute on function privado.informes,api.informes to authenticated;
