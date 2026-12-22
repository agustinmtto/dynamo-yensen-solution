# Flujo de trabajo para ingeniería y agentes

## Antes de implementar

1. Leer [AGENTS.md](../../AGENTS.md), revisar `git status --short`, el diff relevante y los archivos nuevos. Conservar trabajo ajeno. Antes de etiquetar el prototipo comprobar que el commit elegido incluya la versión validada. Una etiqueta no captura ediciones locales pendientes.
2. Ubicar la etapa del [roadmap](../arquitectura/roadmap.md). Escribir el resultado esperable, el permiso necesario, las tablas afectadas y al menos un caso de rechazo. Si una decisión pendiente cambia saldos o acceso, resolverla antes de habilitar ese comportamiento.
3. Cuando corresponda crear rama, usar `codex/<descripcion-breve>`. Mantener cada entrega centrada en un flujo demostrable. Separar cambios masivos de formato y reorganizaciones.

## Durante el cambio

- Reproducir el caso con una prueba. Mantener los cambios de datos, autorización, contrato de servidor e interfaz coordinados.
- Versionar migraciones y regenerar tipos en el mismo cambio. Actualizar documentación y diagramas si cambian relaciones. Si una decisión cambia, registrar el motivo en [decisiones](../arquitectura/decisiones/README.md).
- Ejecutar las [pruebas](./testing.md) pertinentes. Si se modifica la interfaz, revisar los estados de carga, vacío, éxito, error, permiso denegado y conflicto.
- Revisar `git diff --check`, el diff completo de los archivos propios y los archivos nuevos. Confirmar que no se incluyan credenciales, datos reales ni archivos de trabajo.

## Criterio de terminado

La entrega cumple su caso de aceptación, preserva las invariantes, tiene pruebas reproducibles, aplica permisos en servidor y base cuando corresponde y cuenta con una vía de recuperación. Para cambios exclusivamente documentales, comprobar enlaces, consistencia de conceptos y correspondencia de diagramas.

## Resumen de revisión

Incluir objetivo, decisiones tomadas, archivos y migraciones, usuarios afectados, pruebas ejecutadas con resultado, comprobaciones pendientes, recuperación y riesgos conocidos. Para una PR usar borrador por defecto. Una corrección que afecta datos reales requiere distinguir el despliegue de código de la reparación de registros.
