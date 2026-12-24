# Resultados de pruebas end to end de Gestión

## Revalidación desde `ebe99e3`

Consultar la [evaluación de producción](../infraestructura/definition-of-done-produccion.md) para la ejecución actual. La matriz de 62 aprobaciones y 8 casos parciales y los recorridos manuales de este documento corresponden a la ronda anterior. En la revalidación se utilizó exclusivamente un entorno descartable con datos sintéticos.

| Brecha de la matriz original | Evidencia de seguimiento |
|---|---|
| PER-07 y PER-08 | [Baja, desaparición de la lista, papelera y restauración](../../tests/e2e/incidencias.spec.ts) y [conflicto de identidad y auditoría](../../tests/personas.test.ts). |
| INV-07 e INV-09 | [Edición de importe y comisión, adjunto, vencimiento, bloqueo de reserva y venta, retiro y consulta cerrada](../../tests/e2e/panel-mandatos.spec.ts). Se simula el vencimiento solo en el acuerdo sintético identificado por ingreso e ID. |
| FIN-04 | [Ajuste y pago futuros, pago anterior a la obligación](../../tests/jornada.test.ts) y [mensaje de fecha efectiva sin asiento nuevo](../../tests/e2e/incidencias.spec.ts). |
| TES-07 a TES-10 | [Entrega y débito de propio, depósito y cobro de tercero, anulación libre y elección entre dos asientos](../../tests/e2e/gestion.spec.ts). [Conflicto entre dos cheques por el mismo asiento](../../tests/integration/comercio.ts). |
| REP-02 y REP-05 | [Mes, últimos tres meses y año](../../tests/e2e/gestion.spec.ts) frente a informes SQL. [Búsqueda de 32 unidades, filtro a 31, orden por fecha, páginas de 30 y 1, regreso y repetición al recargar](../../tests/e2e/incidencias.spec.ts). |

Los casos de la matriz combinan interfaz, API y base. Un recorrido de Playwright puede verificar varios criterios. La recarga repite la búsqueda y el filtro desde la primera página. La corrección de asientos conciliados requiere un procedimiento aprobado y la reversión directa queda bloqueada.

## Alcance y entorno

Validación manual de recorridos operativos usando la interfaz de Gestión local en `http://127.0.0.1:3120`, con contraste de las escrituras mediante consultas de solo lectura a PostgreSQL. La aplicación estaba conectada a `Yensen_Software` (API local 54321), que ya contenía registros previos. No se borró ni reinició ninguna base. Se agregaron registros sintéticos identificables con el prefijo `E2E`, porque el usuario autorizó usarlos para probar. Los valores de personas, patentes, importes y referencias creados para estos recorridos son de prueba.

La validación combina recorridos desde la interfaz de Gestión, pruebas de navegador, pruebas de dominio/API con base PostgreSQL embebida y dos recorridos de integración contra un stack local descartable. La cobertura es por casos funcionales definidos, no por líneas de código. No equivale a certificar cada combinación posible de permisos, importes y estados. La base principal `Yensen_Software` no se reinició ni se usó para la matriz ampliada; los datos nuevos de esta ronda están en `Yensen_E2E_346e332`.

## Recorridos definidos

1. Alta de unidad propia, guardado de precio y nota, y comprobación de ficha e historial.
2. Registro de trabajo asociado a vehículo/taller y pago parcial, comprobando deuda restante.
3. Reserva y liberación de unidad desde el listado de stock.
4. Alta de vehículo por mandato, titular, condiciones y precio público; publicación y venta con plan de cuotas.
5. Pago parcial de una cuota mediante cheque de tercero; cobro válido de un segundo cheque y rechazo de fecha futura.
6. Apertura de caja y banco, gasto pagado con cheque propio, débito y revisión de movimientos.
7. Crédito recibido en banco y pago parcial en efectivo.
8. Venta de vehículo propio con una permuta recibida y plan de cuotas.
9. Lectura del resumen financiero y sus saldos/obligaciones.
10. Lectura del portal público y comprobación de las unidades visibles.

## Matriz ampliada por módulo · 70 casos definidos

Esta matriz amplía los diez recorridos iniciales. Cada caso tiene una afirmación verificable en UI y/o PostgreSQL; los casos de interfaz requieren que la suite alcance y conserve la sesión. Los estados empiezan pendientes en esta iteración y se actualizarán con evidencia, no por la mera existencia de pruebas escritas.

| IDs | Módulo | Casos definidos | Cantidad |
|---|---|---|---:|
| ACC-01–08 | Acceso | 01 iniciar/cerrar sesión; 02 alta del primer administrador e invitación; 03 asignar permisos y rechazar duplicación; 04 permiso retirado mientras un formulario sigue abierto; 05 suspender y revocar sesiones; 06 recuperación y enlace de un uso; 07 sesión ausente/usuario sin permiso en UI y RPC; 08 rutas retiradas con y sin sesión. | 8 |
| PER-01–08 | Personas | 01 crear persona; 02 asignar varios roles; 03 listar, buscar y abrir ficha; 04 editar y leer cambios; 05 conflicto por versión vieja; 06 rechazar documento duplicado; 07 baja lógica y exclusión de listados/selecciones; 08 restaurar y rechazar identidad ocupada. | 8 |
| INV-01–10 | Inventario y mandatos | 01 alta propia; 02 edición de ficha/publicación; 03 costos por permiso; 04 retiro con motivo, historial y autor; 05 reingreso sin perder identidad/historial; 06 alta mandato/persona y campos obligatorios; 07 edición autorizada de contacto/acuerdo y condiciones permitidas; 08 archivo correcto, inválido, descarga y reintento; 09 vencimiento/cierre del mandato; 10 reserva/liberación, vencimiento, identidad única y conflicto concurrente. | 10 |
| CAT-01–05 | Catálogo | 01 publicar con precio/foto; 02 reemplazar foto y validar archivo; 03 ocultar al reservar/vender y mostrar al liberar; 04 catálogo vacío/error y reintento; 05 filtros, favoritos y enlace WhatsApp sin almacenar contacto. | 5 |
| VEN-01–10 | Ventas | 01 venta propia en efectivo; 02 transferencia; 03 cheque; 04 pago mixto; 05 permuta y nuevo ingreso; 06 venta propia financiada con interés porcentual; 07 interés fijo y distribución de cuotas; 08 venta por mandato, comisión fija/porcentual y precios de referencia; 09 liquidación parcial al titular y rechazo de exceso; 10 doble venta, fallo transaccional, reintento idéntico y conflicto de clave. | 10 |
| FIN-01–08 | Financiación y obligaciones | 01 generar calendario; 02 pago parcial y saldo; 03 aplicar pago a cuota más antigua/cargos; 04 rechazo de sobrepago y fecha inválida; 05 cargo y actualización de agenda; 06 crédito con desembolso total/parcial; 07 pagar crédito y recalcular saldo; 08 anular pago con motivo, asiento opuesto y reabrir deuda. | 8 |
| TAL-01–05 | Taller | 01 crear/seleccionar proveedor-taller; 02 crear trabajo ligado a un ingreso; 03 sumar trabajos una vez y separar reingresos; 04 pagos parciales/varios medios; 05 rechazar sobrepago y probar reversión autorizada. | 5 |
| TES-01–10 | Tesorería | 01 alta/edición de caja y banco; 02 apertura única; 03 ajuste y reversión con motivo; 04 búsqueda por cuenta/fecha e identificación estable; 05 gasto pendiente y pago inmediato; 06 pagos parciales, sobrepago, transferencia y reversión; 07 cheque propio emitir/entregar/debitar/anular; 08 tercero recibir/aplicar/depositar/cobrar; 09 duplicado, fecha, estado y permisos de cheque; 10 conciliación con movimiento existente, acreditación única y reversión sin doble efecto. | 10 |
| REP-01–06 | Informes y navegación | 01 Inicio y estados de stock; 02 períodos mes/trimestre/año; 03 Finanzas frente a sumas PostgreSQL; 04 agenda de cuotas/cargos vencidos; 05 filtro/orden/paginación/recarga; 06 permisos de lectura y enlaces/rutas retiradas. | 6 |
|  | **Total** |  | **70** |

### Ejecución de la matriz ampliada

| Módulo | Casos evaluados | Pasaron | Parciales / brecha | Evidencia o límite |
|---|---:|---:|---:|---|
| Acceso | 8/8 | 8 | 0 | Playwright cubre sesión, permisos, revocación, recuperación y rutas retiradas con sesión administrativa. |
| Personas | 8/8 | 6 | 2 | Alta, roles, búsqueda/ficha, edición, conflicto de versión y documento duplicado verificados. Baja/restauración existen y pasan en pruebas de dominio/BD; Gestión no expone controles para ejecutarlas desde la UI (REQ-08). |
| Inventario y mandatos | 10/10 | 8 | 2 | Altas, edición de stock, publicación, reserva/liberación, historial/reingreso y adjuntos tienen cobertura automatizada. La edición de condiciones del mandato no está implementada (INC-03); el ciclo de vencimiento/cierre no quedó recorrido completo desde la UI. |
| Catálogo | 5/5 | 5 | 0 | Playwright cubre anuncio/foto, catálogo vacío/error, filtros/enlaces y WhatsApp; dominio contrasta anuncios vigentes. |
| Ventas | 10/10 | 10 | 0 | UI cubre venta financiada y medios efectivo/transferencia/cheque; pruebas de dominio e integración cubren ventas mixtas, mandato, interés fijo/porcentual, comisión, permuta, idempotencia y doble venta. |
| Financiación y obligaciones | 8/8 | 7 | 1 | Cuotas, cargos, créditos, pagos, reversión y recálculo tienen cobertura de dominio/BD e UI. El rechazo de fecha futura se valida, pero el texto sigue siendo genérico (INC-01/04). |
| Taller | 5/5 | 5 | 0 | Alta de trabajo, vínculo al ingreso/taller, pagos múltiples, saldo, sobrepago y reversión cubiertos por UI, dominio e integración concurrente. |
| Tesorería | 10/10 | 9 | 1 | Cuentas, apertura, gastos, ajustes/reversión, pagos, emisión/debito/cobro de cheques, acreditación y concurrencia cubiertos. Falta un recorrido de conciliación completo para todos los estados de cheque en UI; el rechazo por fecha futura conserva mensaje genérico. |
| Informes y navegación | 6/6 | 4 | 2 | Inicio, finanzas/saldos, agenda y rutas retiradas tienen pruebas. La matriz no demuestra por separado todos los períodos (mes/trimestre/año) ni el conjunto filtro+orden+paginación+recarga en una sola prueba de interfaz. |
| **Total** | **70/70 evaluados** | **62** | **8** | **62 casos pasan con evidencia; 8 tienen brecha parcial o limitación existente. No se declaran aprobados solo por estar escritos.** |

#### Suites ejecutadas en el entorno de prueba

- `npm run check`: pasó.
- `npm test`: 65 pruebas pasaron, 0 fallaron.
- `next build --webpack`: pasó. El comando estándar `npm run build` falló en el worktree temporal porque Next/Turbopack no resuelve el `node_modules` enlazado externamente; el build con Webpack terminó correctamente.
- Playwright en navegador: 28 casos pasaron en total (27 en la corrida completa y 1 prueba adicional de Personas ejecutada aparte), 0 fallaron. Incluyó dos escenarios complementarios temporales para ventas sin cuotas y mandato con interés fijo; no se incorporaron al repositorio.
- `tests/integration/comercio.ts`: pasó los seis rechazos esperados de concurrencia/saldo/sobrepago.
- `tests/integration/recuperacion.ts`: pasó en `Yensen_E2E_346e332`; verificó restauración local de 29 tablas y 7 objetos. Una primera invocación abortó antes de operar porque no tenía configurado el identificador del stack; se repitió con el destino E2E explícito. El bucket sintético temporal se vació y eliminó por la API de Storage.
- Consultas de integridad posteriores confirmaron persistencia de las operaciones sintéticas y relaciones entre venta, cuotas, cobros, movimientos, trabajos, pagos, cheques y cuentas. La prueba de recuperación crea un bucket temporal de Storage en el stack E2E.

## Resultados

| # | Recorrido | Resultado | Evidencia observada |
|---|---|---|---|
| 1 | Unidad propia e inventario | Pasó con límite | Se creó Toyota `E2EQA-1223`, patente `E2E777`, precio publicado ARS 14.500.000 y nota sintética. Ficha y trabajo asociado se vieron en Gestión. Al intentar pasarla a «Disponible», el formulario exigió foto; la publicación no se completó y se dejó «En preparación». Luego se vendió como parte del recorrido 8. |
| 2 | Trabajo y pago parcial a taller | Pasó | Se registró `E2E preparación y service` por ARS 120.000. Se pagaron ARS 60.000 en efectivo desde Caja E2E. La ficha mostró ARS 60.000 pagados y ARS 60.000 pendientes. PostgreSQL confirma un pago asociado a ese trabajo. |
| 3 | Reserva y liberación | Pasó | La unidad sintética pasó de «En preparación» a «Reservado» y volvió a «En preparación» al liberarla. Ambas acciones se hicieron desde Gestión y el listado mostró cada estado. |
| 4 | Mandato, titular y venta financiada | Pasó | Se creó Ford `E2EMandato-1223`, patente `E2M777`, con precio público ARS 12.500.000 y precio acordado ARS 10.000.000. Se vendió al comprador sintético con 2 cuotas de ARS 5.000.000; la ficha informó comisión ARS 200.000 y saldo titular ARS 9.800.000. La base muestra mandato y venta confirmados, 2 cuotas por ARS 10.000.000 y estado vendido. |
| 5 | Cobros y cheques de tercero | Pasó con incidencia de mensaje | Cheque `E2ECHK1223` por ARS 40.000, vencimiento 30/12, se vinculó a un cobro parcial de cuota: el saldo de la venta por cuotas disminuyó ARS 40.000 y el cheque quedó en cartera, sin movimiento de caja todavía. Un segundo cheque `E2ECHKDUE1223` por ARS 25.000 se cobró con fecha efectiva del día y generó un movimiento de ingreso. Intentar cobrar el primero con fecha 30/12, futura al día de Gestión 23/12, se rechazó correctamente, pero mostró el error genérico documentado como INC-04. Quedó en cartera y no se generó movimiento. |
| 6 | Caja, gasto y cheque propio | Pasó | Se abrieron Caja E2E y Banco E2E con ARS 100.000 cada una. El cheque propio `E2EOWN1223` por ARS 25.000 quedó vinculado al gasto `E2E mantenimiento sintético`, marcado pagado, y luego debitado. La consulta confirma un gasto, un pago y una acreditación, sin duplicación; el banco sintético cerró en ARS 200.000 al incluir además el desembolso del crédito del recorrido 7. |
| 7 | Crédito recibido y pago | Pasó | Se creó `Acreedor Sintético E2E` por ARS 100.000 con desembolso en Banco E2E. Se pagaron ARS 25.000 desde Caja E2E. La ficha reflejó ARS 75.000 pendientes y un movimiento de pago. La base guarda por separado el desembolso y el pago; no deben sumarse como dos amortizaciones del capital. |
| 8 | Venta propia, permuta y cuotas | Pasó | Se vendió Toyota E2EQA-1223 por ARS 14.500.000, se recibió un Fiat sintético `E2E Permuta 1223`, patente `E2P123`, valuado en ARS 3.500.000, y se generó un plan de 2 cuotas de ARS 5.500.000. La interfaz confirmó la venta. PostgreSQL muestra una venta confirmada, permuta vinculada al pago/ingreso, el vehículo Toyota vendido y el Fiat recibido en preparación. |
| 9 | Resumen financiero | Pasó | El resumen mostró saldos por cuenta, por cobrar, cheques pendientes, fondos de titulares y deuda de taller. Antes del crédito y la venta propia coincidían con los registros previos más los datos sintéticos: ARS 590.000 de caja y bancos, ARS 9.960.000 por cobrar, ARS 9.800.000 por liquidar y ARS 60.000 pendientes de taller. La consulta posterior a las operaciones nuevas confirmó los asientos sintéticos en banco y caja. |
| 10 | Catálogo público | Pasó | La página pública cargó marcas, filtros y enlaces de consulta por WhatsApp. Mostró Fiat Fire y Ford F100 disponibles; no filtró los vehículos sintéticos que estaban vendidos o en preparación. |

## Comprobaciones de integridad

- Las ventas sintéticas de mandato y vehículo propio quedaron confirmadas y cada plan tiene dos cuotas que suman su capital financiado.
- La venta por mandato conserva precio total ARS 10.000.000, comisión ARS 200.000 e importe a liquidar al titular ARS 9.800.000.
- La permuta se vincula al pago de la venta propia y al ingreso de stock del Fiat recibido por ARS 3.500.000.
- El trabajo tiene una sola factura de ARS 120.000 y un pago confirmado de ARS 60.000; la deuda remanente coincide con la ficha.
- Los cheques sintéticos mantienen sus estados esperados: tercero pendiente en cartera, tercero cobrado con un evento que referencia el movimiento y propio debitado con un pago/acreditación.
- Caja E2E: apertura ARS 100.000 menos ARS 60.000 de taller y ARS 25.000 de crédito = ARS 15.000. Banco E2E: apertura ARS 100.000 más ARS 25.000 de cheque cobrado más ARS 100.000 de desembolso menos ARS 25.000 de cheque debitado = ARS 200.000.
- No se hizo limpieza de datos. La primera consulta de saldo usó etiquetas `entrada/salida` que no existen en el modelo y devolvió una cifra incorrecta; se corrigió usando los valores reales `ingreso/egreso` y se contrastó el cálculo con el resumen de Gestión.

## Limitaciones y pendientes

- El intento de pasar a «Disponible» requiere adjuntar una foto. No se pudo adjuntar con las capacidades de automatización disponibles, así que no se probó la publicación pública de una unidad nueva. Se dejó la ficha en «En preparación» antes de continuar.
- La venta propia se completó desde estado «En preparación»; el flujo la aceptó y registró venta/permuta/plan. No se comprobó si el negocio quiere impedir vender una unidad en preparación.
- Las bajas/restauraciones de personas pasan en pruebas de dominio y PostgreSQL, pero faltan controles en Gestión para hacer esos recorridos desde la interfaz (REQ-08).
- No queda demostrada la edición completa de condiciones comerciales de mandatos; el editor actual bloquea esos campos (INC-03).
- El orden requerido de inventario (REQ-01/02), todos los filtros/paginaciones y todos los períodos de informes necesitan un recorrido visual dedicado con datos ordenados y estados variados; no se atribuye cobertura completa a pruebas de cálculo o consulta.
- El rechazo correcto de cobros futuros sigue mostrando un error genérico (INC-01/04). No se debe confundir validación correcta con mensaje correcto.
- No se repitió en esta ronda la comprobación de publicación nueva con carga manual de foto desde el flujo manual; sí hay cobertura automatizada de carga/lectura de adjuntos y portal.
- Los registros sintéticos permanecen en `Yensen_Software`; no se borraron. Se distinguen por `E2E` en marca/modelo/concepto y por las cuentas `Caja E2E 23-12` y `Banco E2E 23-12`. Si se quiere limpiar, revisar esas fichas y sus dependencias antes de eliminar; no ejecutar un reset indiscriminado sobre la base compartida.

## Conclusión histórica de la primera ronda

Las suites de esta ronda pasaron, y la base E2E conservó la integridad de las transacciones cubiertas. La evidencia revisó 70 casos de nueve módulos: 62 pasan y 8 quedan parciales por límites de interfaz, funciones no implementadas o recorridos visuales pendientes. El problema del aviso genérico de cheque persiste, editar condiciones del mandato no está soportado y la baja/restauración de personas no está disponible desde Gestión. No se modificó código de aplicación. La base compartida `Yensen_Software` quedó intacta; la matriz ampliada usó el stack descartable `Yensen_E2E_346e332`.
