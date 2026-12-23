do $$
declare
 src text:=pg_get_functiondef('privado.operar_comercio(text,uuid,jsonb)'::regprocedure);
 original text:=$s$if dia is null or not isfinite(dia) or (dia>privado.hoy() and accion<>'gasto') then$s$;
begin
 if strpos(src,original)=0 then raise exception 'operar_comercio inesperado'; end if;
 execute replace(src,original,$s$if accion='conciliar' and dia>privado.hoy() then raise exception 'cheque_fecha_futura'; end if;
 if dia is null or not isfinite(dia) or (dia>privado.hoy() and accion<>'gasto') then$s$);
end $$;
