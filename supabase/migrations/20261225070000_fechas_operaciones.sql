do $$
declare
 src text;
 original text;
begin
 src:=pg_get_functiondef('privado.operar_comercio(text,uuid,jsonb)'::regprocedure);
 original:=$s$if dia is null or not isfinite(dia) or (dia>privado.hoy() and accion<>'gasto') then raise invalid_parameter_value; end if;$s$;
 if strpos(src,original)=0 then raise exception 'Validación de fecha comercial inesperada'; end if;
 src:=replace(src,original,$s$if dia is null or not isfinite(dia) then raise exception 'fecha_operacion_invalida'; end if;
 if dia>privado.hoy() and accion<>'gasto' then raise exception 'fecha_operacion_futura'; end if;$s$);
 src:=replace(src,$s$if deuda.fecha>dia then raise invalid_parameter_value; end if;$s$,$s$if deuda.fecha>dia then raise exception 'fecha_anterior_obligacion'; end if;$s$);
 execute src;
 src:=pg_get_functiondef('privado.operar_caja(text,uuid,jsonb)'::regprocedure);
 original:=$s$if dia is null or dia>hoy or not isfinite(dia) then raise invalid_parameter_value; end if;$s$;
 if strpos(src,original)=0 then raise exception 'Validación de fecha de caja inesperada'; end if;
 execute replace(src,original,$s$if dia is null or not isfinite(dia) then raise exception 'fecha_operacion_invalida'; end if;
  if dia>hoy then raise exception 'fecha_operacion_futura'; end if;$s$);
end $$;
