-- La relación entre cheque, asiento y cuenta no se deduce de sus nombres.
create or replace function privado.vinculos_caja_panel() returns jsonb
language sql stable security definer set search_path='' as $$
 select case when 'caja.ver'=any(privado.capacidades()) then
   coalesce(jsonb_object_agg(id,datos),'{}'::jsonb) else '{}'::jsonb end
 from (
   select m.id,jsonb_strip_nulls(jsonb_build_object(
     'operationId',case when 'comercio.ver'=any(privado.capacidades()) and p.estado='confirmado' and p.concepto in ('anticipo','cobro','credito','trabajo') then p.id end,
     'accountId',m.cuenta_id,
     'category',case m.clase when 'apertura' then 'Saldo inicial'
       when 'ajuste' then 'Ajuste excepcional' when 'bancario' then 'Movimiento bancario'
       when 'reversion' then 'Reversión' else 'Operación' end,
     'reversible',case when m.clase in ('apertura','ajuste','bancario')
        and r.id is null and a.id is null then 1 else 0 end
   )) datos
   from negocio.movimientos_caja m
   left join negocio.movimientos_caja r on r.reversa_de_id=m.id
   left join negocio.acreditaciones a on a.movimiento_id=m.id
   left join negocio.pagos p on p.id=a.pago_id
   union all
   select ch.id,jsonb_strip_nulls(jsonb_build_object('accountId',ch.cuenta_emisora_id,
      'assigned',case when p.id is null then 0 else 1 end))
   from negocio.cheques ch left join negocio.pagos p on p.cheque_id=ch.id and p.estado='confirmado'
 ) vinculos
$$;
