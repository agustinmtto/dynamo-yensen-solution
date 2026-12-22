# Gestión · Control de equivalencia antes de abrir

Referencia de interacción `prototipo-v1.0`. Base de la revisión `04e0852` en `codex/etapa-5-venta-integrada`. Conservar navegación, nombres, pasos y disposición de `/gestion`. Aplicar las [decisiones del roadmap](../arquitectura/roadmap.md) sobre el prototipo, incluido el acceso individual con correo y la eliminación de contactos del portal.

## Cómo leer el avance

Las etapas 1 a 6 tienen implementación y pruebas de alcance parcial. La 7 tiene agenda, informes y ensayos locales. Las nueve prácticas de la [guía de aceptación](aceptacion-yensen.md) y sus seis aprobaciones siguen sin constancia firmada en Git. Ninguna fila se considera aceptada por la mera existencia de código.

En la base revisada, `git diff --stat prototipo-v1.0 -- app/gestion` muestra cambios en page.tsx y Sales.tsx. También cambian las reglas compartidas, el adaptador y la persistencia. La prueba de comercio abría el asistente a 390 y 1280 px, pero confirmaba la venta y anulaba el cobro desde las vistas auxiliares.

## Matriz para ejecutar en pruebas

Cada fila requiere operar desde Gestión, recargar, contrastar el registro y sus efectos con el libro o el informe pertinente y repetir con permisos insuficientes. Verificar errores de validación, cancelación sin cambios, doble envío y conflicto entre dos sesiones cuando corresponda. Registrar versión, navegador, rol, fecha, resultado esperado y observado, diferencia e incidencia sin datos personales. Repetir en móvil y escritorio. Las referencias a pruebas auxiliares y de base de datos delimitan la evidencia disponible.

| Etapa y responsable | Formulario u operación | Evidencia parcial | Comprobación restante |
|---|---|---|---|
| 1 Administración | Ingreso, salida, recuperación, Equipo | Navegador en acceso y Personas | Probar sesión vencida y permiso revocado con un editor de Gestión abierto. Revisar costos y exportaciones por rol. |
| 1 Administración | Clientes y talleres | API de alta y edición | Alta rápida y completa, teléfono, localidad, documento duplicado, edición concurrente, relaciones, baja y restauración. Comprobar una persona con varios roles. |
| 2 Stock | Vehículo propio | Stock auxiliar y API | Alta, edición sin perder foto, preparación, disponibilidad, costo restringido, retiro con motivo y reingreso sin perder historial. |
| 2 Stock | Mandato de venta | Alta por API, PDF privado, historial | Adjuntar desde el editor, reemplazar y descargar, rechazar archivo inválido, comprobar vencimiento, cierre, comisión fija y porcentual. |
| 2 y 3 Ventas | Reservar y liberar, anuncios, fotos, WhatsApp | Navegador y API de catálogo | Acciones desde la ficha, vencimiento, dos operadores, cambio de foto, visibilidad al reservar, liberar y vender. Comprobar el número comercial. |
| 4 Caja | Cuentas y libro | Tesorería auxiliar | Cuenta vacía, apertura única, transferencia, ajuste, reversión, filtros, arqueo, baja y restauración. Conciliar por cuenta incluyendo cuentas sin movimientos. |
| 4 y 5 Tesorería | Cheque propio y de tercero | Editor conectado a eventos | Alta, depósito, entrega, anulación, cobro y débito. Conciliar con movimiento existente y nuevo sin duplicar saldo. Resolver rechazo y endoso con negocio. |
| 5 Ventas | Operación, forma de pago, confirmación | Asistente en escritorio con cliente nuevo, elección de caja, banco vacío seleccionable, permuta y tres cuotas con 10 % de interés. Verificados libro, plan y stock persistidos | Cliente existente, confirmar transferencia y cheque, volver y corregir, reintento, detalle y confirmación móvil. |
| 5 Tesorería | Venta por mandato y liquidación | Venta preparada por RPC y liquidación en Gestión. Se comprobaron 880.000 disponibles, pago de 600.000, rechazo de 280.001 y saldo persistido de 280.000 | Venta por mandato desde el asistente, pagos directos al titular, imputación de comisión, fondos de cheques pendientes y liquidación por banco. |
| 5 Cobranzas | Planes, cuotas, cargos, cobros e historial | Cobro y anulación simple auxiliares | Interés fijo y porcentual, redondeo, mora, aplicaciones parciales, cargo, cancelación, anulación con motivo y actualización inmediata de Agenda. |
| 6 Taller | Trabajo y pago al taller | Pruebas de concurrencia | Dos trabajos, pago inmediato y diferido, parciales y sobrepago. Confirmar preparación de 140.000 y deuda de 90.000 sin duplicar egresos. |
| 6 Caja | Gastos | Alta conectada | Categoría, cantidades, precio unitario, impago sin movimiento y pago posterior. Contrastar saldo, fecha, medio y anulación. |
| 6 Caja | Créditos y vencimientos | Comandos de crédito | Alta, ingreso sin venta, cargo, cuota, pago parcial y cancelación. Comparar deuda con libro y agenda. |
| 7 Dirección | Inicio, Finanzas, Agenda y reportes | Informes auxiliares y navegación | Comparar períodos con datos, filtros, vencidos, tareas, detalle e impresión disponible. Distinguir ventas, disponible y fondos de terceros. |
| Todas | Navegación, buscador, editor, historial | Ancho de cuatro secciones | Volver desde relaciones, filtros, campos obligatorios, errores, historial con autor, foco y teclado. Inventariar diferencias de edición o baja sin comando equivalente. |

## Diferencias concretas que requieren resolución

- **Caja y obligaciones**. El [adaptador](../../app/api/panel/route.ts) acepta altas de gastos, créditos y trabajos sin identificador. No hay una rama de edición general ni de pago posterior de un gasto en ese adaptador. Contrastar las acciones visibles con los comandos de Comercio y definir cuándo corresponde anular y volver a registrar.
- **Cuentas**. Extender la selección por tipo e identificador de ventas y liquidaciones a cobros, créditos, talleres y cheques. Estos formularios todavía resuelven cuentas por nombre. Probar con dos cajas, un banco vacío y cuentas dadas de baja.
- **Personas y trabajos**. Comparar campo por campo al recargar. El alta del panel no envía seguimiento comercial, origen ni etapa del cliente. El alta de trabajo no envía número de factura. Acordar qué se conserva y retirar o conectar campos que aparenten guardarse.
- **Listas de precios**. El enlace histórico `#precios` redirige a Vehículos. Confirmar con Yensen si corresponde conservar esa navegación o recuperar una operación de listas. No contabilizar una pantalla separada como aprobada.
- **Trazabilidad**. Probar la pérdida de respuesta después de confirmar. El navegador genera una clave por envío. El ensayo SQL de idempotencia reutiliza la misma clave y por sí solo no certifica el reintento desde la interfaz.

## Orden de cierre

1. Resolver diferencias monetarias y de permisos primero. Una acción visible que devuelva «Esta operación todavía no está conectada a Supabase» queda abierta. No simular ediciones de movimientos confirmados.
2. Completar pruebas de las filas y registrar las excepciones aprobadas. Para reproducir usar el [flujo de CI](../../.github/workflows/validacion.yml) en una instancia local descartable. Ejecutar [comercio](../../tests/e2e/comercio.spec.ts), [concurrencia](../../tests/integration/comercio.ts) y [recuperación](../../tests/integration/recuperacion.ts). Guardar la versión exacta de la rama probada.
3. Definir comprobantes, venta ya cobrada, rechazos y endosos. Ensayar restauración independiente de datos y archivos con accesos y tiempos medidos. El ensayo local comparte clúster.
4. Capacitar, conciliar con Yensen, revisar permisos y separar ambientes. Hacer la carga manual única y completar el acta antes de habilitar operaciones reales.
