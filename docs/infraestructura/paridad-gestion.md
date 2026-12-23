# Gestión · Control de equivalencia antes de abrir

Referencia de interacción `prototipo-v1.0`. Base histórica de la revisión `04e0852` en `codex/etapa-5-venta-integrada`. Conservar navegación, nombres, pasos y disposición de `/gestion`. Aplicar las [decisiones del roadmap](../arquitectura/roadmap.md) sobre el prototipo, incluido el acceso individual con correo y la eliminación de contactos del portal.

## Estado del piloto · 23/12/2026

La [matriz de evidencia vigente](../desarrollo/piloto-gestion.md) y el [registro de ejecuciones](../desarrollo/estabilizacion-gestion.md) actualizan las comprobaciones técnicas. Se conserva abajo el inventario anterior para la aceptación manual. En [a83e318](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51214099389) pasaron Chromium, dos operadores y recuperación. Se verificaron ficha multirrol, historial con autor, foto, reemplazo y corte del acuerdo, detalle de permuta y referencia, crédito y Agenda. Las pruebas de corte de pago y PDF usan navegador. Las de otros comandos comparten el transporte simulado. La pestaña conserva una huella y UUID por actor hasta revisar la confirmación. El control de puestos y SEG-01 quedan diferidos.

## Cómo leer el avance histórico

Las etapas 1 a 6 tienen implementación y pruebas de alcance parcial. La 7 tiene agenda, informes y ensayos locales. Las nueve prácticas de la [guía de aceptación](aceptacion-yensen.md) y sus seis aprobaciones siguen sin constancia firmada en Git. Ninguna fila se considera aceptada por la mera existencia de código.

En la base revisada, `git diff --stat prototipo-v1.0 -- app/gestion` muestra cambios en page.tsx y Sales.tsx. También cambian las reglas compartidas, el adaptador y la persistencia. La prueba de comercio abría el asistente a 390 y 1280 px, pero confirmaba la venta y anulaba el cobro desde las vistas auxiliares.

## Matriz original para aceptación manual

Cada fila requiere operar desde Gestión, recargar, contrastar el registro y sus efectos con el libro o el informe pertinente y repetir con permisos insuficientes. Verificar errores de validación, cancelación sin cambios, doble envío y conflicto entre dos sesiones cuando corresponda. Registrar versión, navegador, rol, fecha, resultado esperado y observado, diferencia e incidencia sin datos personales. Repetir en móvil y escritorio. Las referencias a pruebas auxiliares y de base de datos delimitan la evidencia disponible.

| Etapa y responsable | Formulario u operación | Evidencia parcial | Comprobación restante |
|---|---|---|---|
| 1 Administración | Ingreso, salida, recuperación, Equipo | Navegador en acceso y Personas | Se comprobó revocación de pagos con el editor abierto. Probar sesión vencida. Revisar costos y exportaciones por rol. |
| 1 Administración | Clientes y talleres | API de alta y edición | Alta rápida y completa, teléfono, localidad, documento duplicado, edición concurrente, relaciones, baja y restauración. Comprobar una persona con varios roles. |
| 2 Stock | Vehículo propio | Stock auxiliar y API | Alta, edición sin perder foto, preparación, disponibilidad, costo restringido, retiro con motivo y reingreso sin perder historial. |
| 2 Stock | Mandato de venta | Alta por API, PDF privado, historial | Adjuntar desde el editor, reemplazar y descargar, rechazar archivo inválido, comprobar vencimiento, cierre, comisión fija y porcentual. |
| 2 y 3 Ventas | Reservar y liberar, anuncios, fotos, WhatsApp | Navegador y API de catálogo | Acciones desde la ficha, vencimiento, dos operadores, cambio de foto, visibilidad al reservar, liberar y vender. Comprobar el número comercial. |
| 4 Caja | Cuentas y libro | Gestión con cuenta sin movimientos y apertura única de 500.000. El segundo intento devuelve conflicto. Movimiento bancario, búsqueda, ajuste y reversión con motivo comprobados. Prueba de saldos por identificador, con cuentas vacías y nombres parecidos | Creación desde el ajuste, filtros de período, arqueo, baja, restauración y conflicto entre operadores en pantalla. |
| 4 y 5 Tesorería | Cheque propio y de tercero | Gestión registra un cheque de tercero, lo aplica a una cuota y lo deposita sin aumentar el banco. Al conciliar se acreditan 2.500. Cheque propio por 1.200 aplicado a un gasto y entregado sin mover fondos. Al debitar se exige vincular el egreso existente y el saldo queda en −1.200 | Anulación de cheque libre, conciliación con varios candidatos y casos de permisos insuficientes. Resolver rechazo y endoso con negocio. |
| 5 Ventas | Operación, forma de pago, confirmación | Asistente en escritorio con cliente nuevo, elección de caja, banco vacío seleccionable, permuta y tres cuotas con 10 % de interés. Verificados libro, plan y stock persistidos | Cliente existente, confirmar transferencia y cheque, volver y corregir, reintento, detalle y confirmación móvil. |
| 5 Tesorería | Venta por mandato y liquidación | Venta preparada por RPC y liquidación en Gestión. Se comprobaron 880.000 disponibles, pago de 600.000, rechazo de 280.001 y saldo persistido de 280.000 | Venta por mandato desde el asistente, pagos directos al titular, imputación de comisión, fondos de cheques pendientes y liquidación por banco. |
| 5 Cobranzas | Planes, cuotas, cargos, cobros e historial | Cobro con cheque y pago parcial en efectivo desde la ficha. Sobre una cuota de 2.500 se cobran 1.000 y quedan 1.500. El libro y Finanzas reconocen un solo ingreso por ese pago. Anulación simple en vista auxiliar | Interés fijo y porcentual, redondeo, mora, cargos, transferencia, cancelación, anulación con motivo y actualización inmediata de Agenda. |
| 6 Taller | Trabajo y pago al taller | Gestión registra trabajos por 100.000 y 40.000. Dos pagos de 30.000 y 20.000 dejan 50.000 en el primero y 40.000 en el segundo | Pago inmediato, otros medios y sobrepago desde el editor. Contrastar el informe de preparación. |
| 6 Caja | Gastos | Gestión registra 1.500 sin mover caja. Paga 500, rechaza 1.001 y completa 1.000 con saldo cero. Finanzas conserva el gasto original del período y descuenta los pagos del pendiente | Pago inmediato con cheque propio comprobado. Quedan transferencia, pago en efectivo al crear y anulación. |
| 6 Caja | Créditos y vencimientos | Comandos de crédito | Alta, ingreso sin venta, cargo, cuota, pago parcial y cancelación. Comparar deuda con libro y agenda. |
| 7 Dirección | Inicio, Finanzas, Agenda y reportes | Comparación automática de Gestión con informes de Supabase antes y después de anular un pago. Coinciden saldo, disponible, reserva, deudas de clientes y gastos, cantidad de ventas, total vendido e ingreso comercial | Verificados el mes, los últimos tres meses y el año con apertura previa y ajuste actual. Coinciden flujos del libro, saldos, deudas y seis meses de unidades propias y por mandato. Quedan filtros, vencidos, tareas, detalle e impresión disponible. Distinguir ventas, disponible y fondos de terceros. |
| Todas | Navegación, buscador, editor, historial | Ancho de cuatro secciones | Volver desde relaciones, filtros, campos obligatorios, errores, historial con autor, foco y teclado. Inventariar diferencias de edición o baja sin comando equivalente. |

## Diferencias concretas que requieren resolución

- **Caja y obligaciones**. El [adaptador](../../app/api/panel/route.ts) registra pagos posteriores de gastos y trabajos. Las operaciones confirmadas se consultan sin reescribir importes. Se verificó la reversión de un ajuste con motivo. Desde Caja y bancos se admite anular con motivo un pago simple autorizado. Se probó la revocación con el formulario abierto, la anulación de un pago parcial de gasto al recuperar el permiso y el rechazo de un segundo intento. Quedan cobros de planes propios, trabajos y créditos desde el libro. Los anticipos, los cheques, las liquidaciones y los cobros de mandatos quedan excluidos por la regla de pago simple.
- **Cuentas**. La selección usa identificadores y tipos de cuenta, incluidas las cuentas vacías. Verificar baja con el formulario abierto y dos operadores.
- **Personas y trabajos**. El modelo actual registra el costo y el taller sin número de factura. Se ocultó ese campo sin persistencia. Resolver comprobantes antes de abrir. El seguimiento de interesados está fuera de alcance.
- **Listas de precios**. El enlace histórico `#precios` redirige a Vehículos. Las listas de mercado quedan fuera de alcance según el contrato del producto.
- **Trazabilidad**. Se simuló un pago de 500 cuya respuesta se perdió después de confirmar. Al reintentar sin cambiar el formulario se reutilizó la misma clave y se registró un solo egreso. Si el resultado es incierto, el editor bloquea el envío de datos distintos. Tras recargar en la misma pestaña se consulta el recibo. Si se pierde la pestaña, revisar el libro antes de volver a pagar. Pendiente repetir el corte en ventas y liquidaciones.

## Orden de cierre

1. Resolver diferencias monetarias y de permisos primero. Una acción visible que devuelva «Esta operación todavía no está conectada a Supabase» queda abierta. No simular ediciones de movimientos confirmados.
2. Completar pruebas de las filas y registrar las excepciones aprobadas. Para reproducir usar el [flujo de CI](../../.github/workflows/validacion.yml) en una instancia local descartable. Ejecutar [Gestión](../../tests/e2e/gestion.spec.ts), [comercio](../../tests/e2e/comercio.spec.ts), [concurrencia](../../tests/integration/comercio.ts) y [recuperación](../../tests/integration/recuperacion.ts). Guardar la versión exacta de la rama probada.
3. Definir comprobantes, venta ya cobrada, rechazos y endosos. Ensayar restauración independiente de datos y archivos con accesos y tiempos medidos. El ensayo local comparte clúster.
4. Capacitar, conciliar con Yensen, revisar permisos y separar ambientes. Hacer la carga manual única y completar el acta antes de habilitar operaciones reales.
