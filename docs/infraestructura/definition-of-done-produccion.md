# Yensen Software · Definition of Done para producción

**Dictamen del 23/12/2026.** Candidata para aceptación de Yensen. Posponer la apertura al público y la carga operativa hasta resolver SEG-01, validar el entorno de destino y firmar el [acta de apertura](aceptacion-yensen.md). No se desplegó ni se migró una base operativa.

**Alcance.** Rama `codex/pruebas-funcionales-yensen`, base `ebe99e3`, aplicación `ac86578` y pruebas `999fb32`. Solo se utilizaron datos sintéticos en memoria y en proyectos descartables. El entorno local fue `Yensen_E2E_ebe99e3`, con API 55321, PostgreSQL 55322, Mailpit 55324 y Gestión 3132. La [validación automatizada](../../.github/workflows/validacion.yml) genera otro proyecto aislado. La ejecución de referencia es [GitHub Actions de 999fb32](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51471567469).

## Verificaciones técnicas

**Resultado de la candidata.** Los 31 recorridos pasaron sin omisiones en Edge local (4,7 minutos) y Chromium en CI (2 minutos). Los 65 casos de la suite local y las ocho carreras de PostgreSQL pasaron. La [ejecución completa](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51471567469/job/159061752116) también aprobó la generación de tipos, el build y la recuperación.

| Criterio | Evidencia |
|---|---|
| Compilación y pruebas | Node 24, `npm run check`, `npm test` con 65 aprobadas y `npm run build` con Turbopack. En Node 22.14 se reprodujeron seis fallos del prototipo SQLite. Tras acotar el rollback a la transacción abierta por el comando pasaron las 65. |
| Evolución de base | Actualización local de las primeras 33 migraciones a 40 con `migration up`. Reconstrucción limpia de las 40 sin semillas y base temporal independiente para concurrencia. Los tipos de `api` regenerados y formateados coinciden con [los versionados](../../src/server/database.types.ts). `db advisors` local no informó incidencias. |
| Gestión y portal | [Matriz de seguimiento](../desarrollo/resultados-pruebas-e2e-gestion.md) y [pruebas de navegador](../../tests/e2e). Incluyen publicación con foto, PDF privado, reservas, ventas, cuotas, pagos, papelera, tableros y controles a 390 y 1280 px en los recorridos adaptativos. WhatsApp se intercepta. |
| Dinero y concurrencia | [Ocho carreras con dos sesiones PostgreSQL](../../tests/integration/comercio.ts). En cada una se confirma una operación y se rechaza la competidora por el motivo esperado. Se verifican versiones de mandato, reserva, venta, liquidación, pago a taller, anulación, saldo de cuenta compartida y conciliación del mismo asiento. |
| Permisos | [Identidades de prueba](../../tests/e2e/acceso.spec.ts), revocación con el editor abierto, suspensión, denegaciones RPC y HTTP, costos y chasis ocultos al lector. [Verificación de restauración](../../tests/integration/recuperacion.ts) de RLS en 29 tablas, ausencia de acceso directo de los roles de cliente y ejecución anónima limitada a `api.catalogo()` en el esquema expuesto. Ver excepción SEG-01 más abajo. |
| Recuperación local | Se compararon recuentos y contenido de 29 tablas, catálogo y acreditaciones. Se restauraron y verificaron byte a byte 8 objetos tras los recorridos adicionales (33,3 s) y 7 tras la suite limpia (25,7 s). CI restauró las 29 tablas y 7 objetos. Se comprobó que no quedaran buckets temporales locales. El origen y la copia compartieron clúster. Esos tiempos no determinan el RTO de producción. |

**Control de integridad posterior.** Sobre la instalación limpia quedaron 19 acreditaciones y seis cheques. Los tres cobrados y el debitado tienen cuatro asientos distintos con importe y sentido correctos. Dos se vinculan por pago y acreditación y dos por evento de cheque. El anulado y el que sigue en cartera no tienen asiento. No se encontraron saldos negativos, reservas activas duplicadas ni reversiones con cuenta, importe o sentido incorrectos.

**Repetibilidad.** La instalación local de Chromium no coincidía con la versión requerida por Playwright. Se usó Edge local y la versión de Chromium instalada por CI. En una primera ejecución parcial, la espera del botón Siguiente expiró. El caso pasó aislado y en ambas suites completas sin ampliar los límites. El contenedor local opcional de Postgres Meta no arrancó. La CLI generó los tipos contra PostgreSQL y CI validó la pila completa del workflow.

### Qué cambió en esta revisión

- `08c5cf2` y `cc66831` corrigen el cierre de transacciones del prototipo y eliminan el destino implícito de pruebas. Sin sufijo E2E válido o sin la URL local permitida se aborta antes de operar.
- `820f893` y `86ff227` comprueban la conciliación y las fechas. De dos pagos de 80 que compiten por 100 se confirma uno y quedan 20. Dos cheques por 127,35 que eligen el mismo asiento dejan un movimiento, un evento asociado y saldo 127,35. En Gestión, dos asientos de 321,75 exigen elegir uno. El saldo permanece en 643,50, incluso después de anular un cheque libre. Un asiento ya conciliado no admite reversión directa.
- `ac86578` ajusta los controles de Gestión a los permisos existentes. El servidor y PostgreSQL siguen decidiendo si una escritura está autorizada. Se prueban cambios de permisos sin cerrar la sesión.
- `598cf4a` comprueba edición y cierre de mandatos y el límite de 30 registros por página. `999fb32` compara los permisos antes y después de restaurar y elimina únicamente los objetos y el bucket temporal creados por el ensayo.

### Migraciones de la candidata

No se modificaron migraciones aplicadas ni se añadieron tablas. Verificar primero el historial del destino. La [serie versionada](../../supabase/migrations) posterior a `20261224010000` se aplica en este orden.

En un ensayo adicional de PostgreSQL con datos previos se comparó el contenido de cuentas, movimientos, cheques, personas, ingresos, mandatos y auditoría antes y después de actualizar. Las siete comparaciones coincidieron. La conciliación posterior del cheque preexistente mantuvo ARS 37,65 en banco y ARS 50.000 en caja, con solo dos movimientos en total. Este ensayo puntual usó una base temporal con Auth y Storage simulados, como la prueba de concurrencia.

| Versión | Resultado comprobado |
|---|---|
| 20261225010000 | Una conciliación futura explica la fecha permitida y no mueve fondos. |
| 20261225020000 | Cambian precio y comisión, se conserva el historial y la edición simultánea detecta versión obsoleta. |
| 20261225030000 | El listado agrupa estados y desempata por ingreso, carga e identificador. |
| 20261225040000 | El reingreso conserva la identidad del vehículo y el costo histórico del ingreso anterior. |
| 20261225050000 | El acuerdo vencido abierto bloquea reserva y venta. El retiro deja el acuerdo cerrado y de solo lectura. |
| 20261225060000 | La elección explícita de asiento evita duplicar fondos o reutilizar el vínculo. |
| 20261225070000 | El gasto futuro puede quedar pendiente. Se rechazan el pago anticipado a la obligación, el pago futuro y el ajuste de caja futuro. |

## Pendientes antes de abrir

| Responsable propuesto | Decisión o comprobación necesaria |
|---|---|
| Dirección y administración | **SEG-01.** Se reprodujo con el mismo lector sintético y una transacción revertida. Con `stock.ver` sin `stock.editar`, `api.panel()` incluye patente y nota interna mientras `api.listar_stock` las omite. Ambas lecturas preservan el control del costo. Acordar el alcance de cada campo, uniformar ambas consultas y repetir la prueba antes de habilitar lectores reales. Aprobar por persona los permisos de costos, documentos, auditoría, bajas, restauraciones, ajustes, anulaciones y administración. |
| Tesorería y ventas | Validar responsables de cuentas, saldos, conciliación y comprobantes. Acordar rechazos, endosos, anticipos a titulares, corrección de conciliaciones, reversión de ventas cobradas y venta desde preparación. Definir si hay deuda histórica que requiera una apertura trazable. |
| Operaciones e infraestructura | Acordar retención, pérdida máxima de datos y tiempo admisible de recuperación. Restaurar PostgreSQL y Storage fuera del clúster original y verificar accesos. Validar dominio HTTPS, invitaciones, correo de recuperación, sesiones, secretos y alertas en el destino. |
| Producto y responsables de datos | Verificar número de WhatsApp, derechos de medios y anuncios. Completar las nueve prácticas de aceptación, capacitar al equipo y autorizar una sola carga manual en un entorno vacío. Registrar versión, fecha y firma en las seis aprobaciones del acta. |

**Límites.** La matriz funcional histórica de 70 casos combina pruebas de distintas capas. Los escenarios temporales no versionados de aquella jornada no se contabilizan como ejecuciones de esta revisión. Quedan las variantes manuales de la [matriz de equivalencia](paridad-gestion.md), entre ellas cortes de red en ventas y liquidaciones.

**Rendimiento.** La paginación limita la respuesta del listado, pero el servidor aún obtiene la proyección del panel antes de filtrar. En [REN-01](../../tests/integration/rendimiento.ts) con PGlite, el tamaño de la respuesta de apertura creció de 27.441 a 80.123 bytes entre 120 y 360 gastos. El percentil 95 de la simulación de guardado actual fue 48,1 y 62,6 ms respectivamente, sobre 20 muestras por escenario. Medir servidor, red y navegador con volúmenes representativos antes de fijar objetivos de latencia.

**Despliegue y contingencia.** Seguir la [secuencia de entrega](entornos-y-despliegue.md) con respaldo verificado y ensayo previo en pruebas. Si hay diferencias, suspender las escrituras afectadas, preservar los asientos y contrastar por identificador los recibos, saldos y adjuntos. Para un fallo de aplicación volver a un build compatible con las migraciones instaladas. Para datos, aplicar una migración correctiva o restaurar en aislamiento y conciliar las operaciones posteriores antes de reabrir. Nunca ejecutar el reinicio de pruebas en una base operativa.
