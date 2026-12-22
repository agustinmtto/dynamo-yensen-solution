-- En un mandato el costo es NULL. NULL >= 0 AND false se evalúa como false.
alter table negocio.ingresos_stock
  drop constraint ingresos_stock_check,
  add constraint costo_solo_propio check (
    costo_ingreso is null or (tipo = 'propio' and costo_ingreso >= 0)
  );
