# Yensen Automotores · Del prototipo a producción

[Control de equivalencia de Gestión y pendientes de producción](../infraestructura/paridad-gestion.md)

**Interfaz acordada** · Usar `/gestion` y la versión `prototipo-v1.0` como referencia de UX. Conservar nombres, jerarquía, barra de navegación, formularios, tableros y pasos del asistente de ventas. Las vistas independientes por módulo son auxiliares y no reemplazan la interfaz validada. No diseñar pantallas adicionales por cada tabla. El [adaptador del panel](../../app/api/panel/route.ts) traduce las solicitudes a Supabase. Verificar paridad caso por caso, incluidos adjuntos de mandato, historial, estados de cheques, pagos, liquidaciones e informes con datos. El acceso individual aún requiere correo además de clave.

Ver [estabilización](../desarrollo/estabilizacion-gestion.md) y [versión candidata](../desarrollo/piloto-gestion.md).

**Estado** · 29 tablas propias en Supabase local. Ventas, obligaciones, agenda, informes, anuncios, archivos y contacto por WhatsApp implementados. La aceptación operativa sigue pendiente. Ver los criterios al final.

**Antecedentes** · Etapas 1 a 4 verificadas localmente. [Caja y cheques](../../app/caja/page.tsx) registra movimientos y eventos con Supabase. En la etapa 3 todavía existía el formulario local. Se retiró durante la etapa 7. La etapa 2 ya tiene migraciones, comandos y pruebas de persistencia y navegador para ingresos, reservas concurrentes, reingresos por mandato, vencimiento, baja/restauración y documentos privados. El recorrido integral pasó con PostgreSQL, Auth, Storage y Mailpit. [Equipo y permisos](../../app/personas/equipo/page.tsx) incluye invitaciones, recuperación de contraseña y suspensión con cierre de sesiones. El [directorio de personas](../../app/personas/page.tsx) usa Supabase local con siete tablas, sesiones individuales, permisos, auditoría y bajas recuperables. Ver [instalación y límites actuales](../../supabase/README.md). La referencia histórica se conserva en la etiqueta `prototipo-v1.0`.

**Primera propuesta** · Separar el vehículo físico de cada ingreso al stock y del anuncio que ve el público. Si Yensen vende una unidad y la vuelve a tomar en parte de pago, conserva su ficha, abre otro ingreso con su propio costo y puede venderla de nuevo sin reescribir la primera operación.

Leer primero el [modelo de datos, relaciones y reglas de integridad](./modelo-de-datos.md). Después usar las etapas de este documento para planificar entregas. Cada cambio de alcance debe actualizar ambos documentos y los casos de aceptación afectados.

El diseño de **29 tablas propias** también está disponible en [DBML](./modelo-de-datos.dbml) y como [diagrama de clases](./diagrama-de-clases.mmd).

## Alcance acordado

- El portal muestra anuncios públicos y genera mensajes personalizados para WhatsApp sin registrar interesados. Los enlaces funcionan sin identificar al visitante. Sin listas de precios de mercado. Cada trabajo genera su propia deuda con el taller y admite varios pagos.

- Una empresa, una sede y varios usuarios identificados individualmente. Una misma sede puede tener más de una cuenta de caja o banco. Se omiten tablas de empresas, sucursales y membresías entre empresas en esta versión.
- Permisos personalizados por usuario. Cada persona del equipo recibe las acciones que necesita. No se presupone un perfil fijo por puesto.
- Todas las operaciones y saldos en pesos argentinos. El portal publica precios en ARS o indica que se debe consultar.
- Arranque vacío y carga manual. Sin importación automática de Excel, SQLite, catálogo histórico, usuarios de prueba ni saldos de la demo. Mantener las fuentes históricas privadas y separadas. La carga inicial y la operación diaria pasan por las mismas validaciones.
- Next.js y TypeScript estricto, Supabase para PostgreSQL, identidad y archivos. Baja lógica con trazabilidad. Las correcciones de operaciones confirmadas deben conservar la historia y explicar todo cambio de saldo.

## Diagnóstico original del prototipo

Se revisó el árbol de trabajo local, incluidos los cambios pendientes del prototipo. **`npm run check` pasó y `npm test` pasó 37 de 37 pruebas.** Son una referencia de comportamiento de la versión local. La concurrencia entre usuarios, los permisos y la recuperación en Supabase quedan por probar.

| Área | Evidencia en el repositorio | Qué conservar o resolver |
|---|---|---|
| Aplicación | [Dependencias](../../package.json), [configuración TypeScript](../../tsconfig.json) y [Gestión](../../app/gestion/page.tsx) | Ya hay Next.js App Router, React y `strict: true`. El panel combina formularios, navegación y reglas. Dividir por flujos al conectarlos a datos reales. |
| Persistencia | [Inicialización](../../studio/init-prototype.ts), [modelo de negocio](../../app/business.ts) y [almacenamiento](../../app/api/storage.ts) | SQLite local guarda 16 tipos en `records(id, kind, body, rev)`. `body` es JSON y `Fields` admite claves arbitrarias. `changes` registra antes y después sin autor individual. Conservar revisión e historial, agregar claves foráneas, restricciones y autoría. |
| Acceso | [Ruta de gestión](../../app/api/gestion/route.ts) y [almacenamiento](../../app/api/storage.ts) | Clave local compartida, cookie firmada, acceso local y deshabilitado en Vercel. El GET general entrega todos los registros. Sustituir por sesiones individuales, autorización por operación y lecturas acotadas. |
| Portal | [Portada](../../app/page.tsx), [catálogo](../../app/api/catalogo/route.ts), [portal](../../app/Portal.tsx) y [favoritos](../../app/shared.tsx) | Publica disponibles, recibe contactos solo en local, conserva favoritos en el navegador y abre WhatsApp a pedido. Sin SQLite habilitado muestra el catálogo vacío. Si la lectura falla ofrece reintentar. Los videos de referencia se eligen por modelo, sin IDs de demo. |
| Stock y operaciones | [Reservas](../../app/api/reservations.ts), [ventas](../../app/api/sales.ts) y [reglas](../../app/api/storage.ts) | Hay control de revisión y transacciones SQLite. Una venta puede crear comprador, pagos, cheque, permuta, plan y cuotas, y cerrar un mandato. Mantener la atomicidad bajo solicitudes simultáneas. |
| Finanzas | [Cálculos](../../app/finance.ts), [caja](../../app/gestion/cashAccountsData.ts) e [indicadores](../../app/gestion/financeDashboardData.ts) | Las cuentas nacen de textos. Se combinan movimientos manuales y derivados en memoria. Preservar la distinción entre venta, cobro, dinero disponible y fondos de terceros. Hacer explícito el origen de cada movimiento. |
| Medios y legado | [Datos ficticios](../../app/prototype.ts), [importador](../../studio/import_business.py), [migración de vehículos](../../app/api/vehicle-migration.ts) y [migración de ventas](../../app/api/finance-migration.ts) | Hay fotos y acuerdos en base64, adaptaciones al leer y migraciones al abrir la base. Pasar archivos a Storage y cambios de esquema a migraciones versionadas. Aislar esas herramientas del entorno real. |

## Arquitectura objetivo

Consultar la [estructura de módulos](./arquitectura-software.md), el [stack tecnológico](./stack-tecnologico.md) y las [decisiones con sus motivos](./decisiones/README.md). La [guía para agentes](../../AGENTS.md) reúne los criterios de implementación, seguridad, pruebas y entrega.

Mantener **una aplicación modular** con una sola base transaccional. La venta modifica stock, financiación y tesorería en conjunto. Una transacción de PostgreSQL permite confirmar todos esos cambios o descartarlos juntos. Separar despliegues por módulo agregaría coordinación sin una necesidad identificada.

| Límite | Responsabilidad | Regla para implementar |
|---|---|---|
| `app/` | Portal, Gestión, páginas y adaptadores HTTP | Renderizar datos mínimos. Tratar cada entrada como externa. Mostrar errores de validación, conflicto o falta de permisos sin filtrar información interna. |
| `src/modules/<modulo>/` | Personas, stock, ventas, financiación, taller y tesorería | Casos de uso tipados, reglas puras y contratos de entrada y salida por tarea. Un módulo cambia datos de otro solo mediante un caso de uso definido. |
| `src/server/` | Sesión, autorización, validación en ejecución y acceso a datos | Código `server-only`. Verificar identidad y acceso en cada solicitud. Las pantallas piden listas paginadas o un detalle concreto. Nunca devolver un volcado de la base. |
| `supabase/migrations/` | Esquema, funciones transaccionales, permisos, RLS, índices y vistas | Reproducibles desde una base vacía. Las restricciones que protegen a dos usuarios simultáneos pertenecen a PostgreSQL. El servidor traduce conflictos al lenguaje de la interfaz. |
| `tests/` y `supabase/tests/` | Ejemplos de negocio, integración y permisos | Conservar casos actuales y ejecutarlos contra el nuevo contrato con datos sintéticos. Probar también acceso directo con usuarios que tengan distintos permisos. |

Generar los [tipos de Supabase](https://supabase.com/docs/guides/api/rest/generating-types) desde las migraciones y detectar diferencias en integración continua. Mantener separados los tipos de fila, los comandos y las respuestas públicas. Reemplazar `Item` y `Fields` gradualmente, sin trasladar sus claves libres a otra tabla JSON. Un comando de venta admite variantes de pago discriminadas por medio. Por ejemplo, la transferencia exige cuenta y la permuta exige datos del vehículo. Validar esas condiciones también en la base.

El contrato de persistencia debe seguir la guía local de Next.js en `node_modules/next/dist/docs/app/guides/data-security.md`. Antes de escribir código, revisar el `AGENTS.md` vigente y la guía instalada que corresponda al cambio.

## Cómo acceder a Supabase

1. **Gestión.** Usar Supabase Auth por invitación y verificar la identidad en el servidor. Consultar `usuarios` y sus permisos vigentes en cada operación sensible. El navegador nunca decide el actor ni el alcance. No confiar la autorización a datos editables del perfil ni a una lista de permisos copiada a una sesión larga.
2. **Base.** Exponer en la Data API solo el [esquema seleccionado](https://supabase.com/docs/guides/api/using-custom-schemas) `api` con consultas acotadas y comandos. Desde Next.js llamar con la identidad del empleado. Combinar [privilegios explícitos](https://supabase.com/docs/guides/api/securing-your-api) y [seguridad por fila](https://supabase.com/docs/guides/database/postgres/row-level-security) en la misma migración. Activar RLS también en las tablas privadas. Proteger lecturas, filas anteriores y nuevas, incluidos los vínculos. Separar columnas sensibles con proyecciones específicas. El filtro de filas por sí solo no oculta el costo de un vehículo.
3. **Escrituras.** Un comando transaccional por operación, como `registrar_venta` o `conciliar_cheque`. Revocar ejecución por defecto a `PUBLIC`. Preferir [funciones con permisos del invocador](https://supabase.com/docs/guides/database/functions) y vistas `security_invoker`. Si un comando necesita efectos internos sin dar acceso general, encapsular el privilegio mínimo en una función privada, con propietario limitado, `search_path` fijo, referencias calificadas y validación de `auth.uid()` y permiso. Probar la función independientemente de la interfaz y evitar políticas de permisos recursivas.
4. **Portal y WhatsApp.** Consultar `api.catalogo` con credenciales públicas y sin cookies de Gestión. Filtrar anuncios y fotos por disponibilidad efectiva. Conservar los enlaces generales y por unidad. No aceptar contactos por POST.
5. **Archivos y entornos.** Mantener Storage con acceso por objeto y documentos privados. Separar desarrollo, pruebas y producción. Versionar las migraciones y fijar versiones de herramientas. Usar exclusivamente datos sintéticos fuera de producción. Revisar permisos y asesores de Supabase antes de cada despliegue.

## Roadmap por entregas

El orden refleja dependencias de datos. Cada etapa termina con una demostración y pruebas repetibles. Una etapa intermedia se valida en pruebas antes de habilitar el sistema completo para operar.

| Etapa | Entrega | Criterio para avanzar |
|---|---|---|
| 0 · Contrato | Revisar el modelo, permisos por acción, campos obligatorios y reglas pendientes. Asociar las pruebas actuales a los nuevos comandos. | Hay ejemplos con resultados esperados y una decisión explícita por cada regla necesaria para el siguiente bloque. |
| 1 · Acceso y primera ficha | Proyecto local reproducible, migraciones de acceso, auditoría y personas. Sesión individual, permisos, alta, listado paginado, edición, baja y restauración de una ficha. | Dos empleados con permisos distintos obtienen resultados distintos en API y pantalla. Se detecta edición simultánea. La baja desaparece del listado, restaura sin duplicados y conserva el autor. |
| 2 · Stock y mandatos | Vehículos, ingresos propios y por mandato, reservas y documentos. | Una unidad no admite dos ingresos abiertos. Un mandato vencido impide operar como vigente. Dos reservas simultáneas producen un solo éxito. Probar acceso denegado al PDF. Aceptación integral verificada en Supabase local. |
| 3 · Portal y WhatsApp | Mantener enlaces personalizados. La transición a Supabase se completó en la etapa 7. El endpoint histórico de Gestión devuelve 410. | Una reserva oculta la unidad y sus fotos, la liberación las habilita y la venta retira el anuncio. No almacenar contactos. |
| 4 · Caja y cheques | Cuentas ARS, apertura opcional, ajustes, movimientos, cheques y eventos. Preparar conciliación y reversión. | La apertura se cuenta una vez. Dos operadores no pueden revertir el mismo movimiento. Un cheque en cartera no incrementa el saldo. |
| 5 · Venta integrada | Ventas, pagos, permutas, planes, cuotas, cargos, aplicaciones, acreditaciones y liquidaciones. Completar el circuito del cheque. | Reproducir los ejemplos del modelo. Probar doble venta, reenvío, fallo a mitad y conflicto de liquidación. Ningún fallo deja pagos, ingresos ni clientes huérfanos. |
| 6 · Taller, gastos y créditos | Asociar cada trabajo a un ingreso y un taller. Extender `pagos` con `trabajo_id`, `gasto_id` y `credito_id` y validar un único origen. | Dos pagos parciales reducen la deuda sin duplicar el costo de preparación. Rechazar sobrepagos concurrentes. Vincular cada egreso efectivo mediante `acreditaciones`. Un gasto impago no mueve caja. Recibir un crédito no cuenta como venta. |
| 7 · Reportes y puesta en marcha | Agenda, Inicio, Finanzas, pruebas de recuperación, capacitación y alta manual. Retirar rutas y datos de demostración del despliegue real. | Conciliación aprobada por el negocio, permisos revisados, restauración ensayada y flujos completos verificados en el entorno de prueba. |

### Primer bloque de trabajo para ingeniería y agentes

| Tarea | Entregable verificable |
|---|---|
| 1.1 · Base local | Configuración de Supabase y migraciones en Git. Crear `privado`, `negocio` y `api`. Construir dos veces desde cero con el mismo resultado. Sin claves versionadas ni datos de negocio precargados. |
| 1.2 · Identidad | Crear `usuarios`, `permisos` y `usuarios_permisos`. Procedimiento para el primer administrador. Probar usuario desconocido, suspendido, permiso revocado y protección del último administrador. |
| 1.3 · Trazabilidad | Crear `solicitudes` y `auditoria`. Demostrar reintento sin duplicado, rechazo por clave reutilizada con datos distintos y ausencia de historial de éxito tras un rollback. |
| 1.4 · Personas | Crear `personas` y `roles_persona`. Implementar restricciones e índices, baja lógica y restauración. Probar conflicto de documento y dos ediciones con la misma versión. |
| 1.5 · Primer flujo TypeScript | Conectar una pantalla de clientes a contratos tipados. Probar inicio y cierre de sesión, lectura limitada, edición, papelera y auditoría. Verificar que una falla de Supabase nunca active datos ficticios en producción. |

### Matriz mínima para probar la primera entrega

Usar identidades sintéticas en pruebas. Cada columna corresponde a un usuario individual. Son combinaciones para validar el sistema, sin perfiles fijos ni asignaciones reales.

| Acción | Usuario A | Usuario B | Usuario C |
|---|---|---|---|
| Ver fichas | Sí | Sí | Sí |
| Crear y editar fichas | Sí | No | Sí |
| Dar de baja | Sí | No | No |
| Consultar papelera y restaurar | No | No | Sí |
| Consultar auditoría | No | No | Sí |
| Administrar permisos | No | No | No |

A crea y da de baja una ficha. B deja de verla y tampoco puede consultarla por ID. C la restaura y verifica la secuencia de autores. Un administrador separado revoca la edición de A. La siguiente solicitud de A debe fallar aunque conserve la pestaña abierta. Repetir enviando cada solicitud directamente a la API. La prueba falla si la restricción depende de un botón oculto.

### Reglas de entrega

- Cada cambio identifica módulo, permiso necesario, migración, contrato TypeScript, invariantes, escenarios fallidos y forma de recuperación. Si afecta una decisión aprobada, documentar fecha, motivo, alternativa descartada y consecuencias.
- Conservar como referencia [negocio](../../tests/business.test.ts), [caja](../../tests/cash-accounts.test.ts), [finanzas](../../tests/finance-dashboard.test.ts), [inicio](../../tests/dashboard.test.ts), [modelo](../../tests/model.test.ts) y [WhatsApp](../../tests/whatsapp.test.ts). Retirar las expectativas de seguimiento comercial y adaptar los casos de taller a pagos por trabajo. Reemplazar las pruebas exclusivas de la demo por pruebas de arranque vacío cuando se retire el prototipo.
- En integración continua ejecutar `npm run check`, `npm test` y `npm run build`, reconstruir Supabase desde migraciones, verificar tipos generados y ejecutar pruebas de restricciones, RLS y concurrencia con dos sesiones reales. Agregar pruebas de navegador para los recorridos completos.
- Publicar primero en pruebas. Evitar escribir al mismo tiempo en SQLite y PostgreSQL. Elegir una fuente de verdad por flujo y entorno. Versionar cambios compatibles y ensayar la recuperación antes de retirar estructuras anteriores.
- Registrar identificador de solicitud, duración y resultado sin exponer documentos, teléfonos ni claves. Vigilar errores, conflictos, rechazos de acceso y consultas lentas. Definir con Yensen cuánto tiempo puede estar detenido y cuántos datos puede perder. Ensayar restauración de PostgreSQL **y** de archivos, porque los [respaldos de la base no incluyen los objetos de Storage](https://supabase.com/docs/guides/platform/backups).

## Arranque manual

1. Crear el responsable inicial e invitar empleados. Revisar permisos uno por uno con el negocio.
2. Dar de alta cajas y bancos en ARS. Si Yensen decide registrar un saldo inicial, ingresarlo una sola vez con fecha, autor y comprobación. No generar cobros históricos para explicarlo.
3. Cargar personas, talleres, vehículos, ingresos y mandatos vigentes. Revisar fotos y derechos de uso. Publicar únicamente los anuncios autorizados. Verificar que el catálogo no herede material ficticio.
4. Ensayar venta, cobro, conciliación, baja y restauración con datos sintéticos en pruebas. Antes de abrir producción, confirmar stock y saldos cargados manualmente. Registrar quién valida el inicio.
5. Ante un incidente, detener escrituras, preservar movimientos ya confirmados y recuperar la versión compatible. Conciliar operaciones desde el último respaldo antes de reabrir. No volver al SQLite de demostración como contingencia.

## Decisiones pendientes del negocio

| Prioridad | Pregunta que hay que cerrar | Propuesta inicial y efecto |
|---|---|---|
| Antes del alta de empleados reales | ¿Quién puede asignar permisos, consultar datos privados y restaurar fichas? | Aprobar una matriz por persona y acción. Separar costos, ajustes, anulaciones y documentos. Impedir que un empleado amplíe sus propios permisos. |
| Antes de 4 | ¿Qué datos identifican un cheque y qué ocurre al rechazarlo o endosarlo? | La etapa 4 exige cuenta y número en propios, y banco, librador y número en terceros. Confirmar estos criterios para la operación real y definir reapertura de deuda y tratamiento de endosos antes de habilitar rechazos y endosos. Mantener separado el momento del pago y la acreditación bancaria. |
| Antes de 5 | ¿Se permite adelantar fondos al titular y quién puede anular una venta ya cobrada? | Limitar por defecto a fondos disponibles del titular. Exigir permiso, motivo y reversión de dependencias para anular. El prototipo permite liquidar hasta el pendiente. |
| Antes de 5 | ¿Habrá deudas previas que se quieran dar de alta manualmente? | Partir sin obligaciones históricas. Si se necesitan, diseñar una apertura de deuda trazable sin fabricar ventas ni movimientos anteriores. |
| Antes de 7 | ¿Qué retención, recuperación y comprobantes necesita el negocio? | Acordar responsables, plazos, pruebas de recuperación y alcance de facturación antes de la puesta en marcha. |

## Cierre técnico de la etapa 1

- **1.1 y 1.2** · Cuatro migraciones locales, siete tablas propias y siete permisos iniciales. Se verificaron reconstrucción desde vacío, primer administrador, identidad sin vínculo, denegación de cambios propios y cierre de sesiones.
- **1.3 y 1.4** · [Pruebas de persistencia](../../tests/personas.test.ts) para reintentos, conflicto de versión, documento ocupado al restaurar y rollback sin duplicar auditoría.
- **1.5** · [Prueba de navegador](../../tests/e2e/acceso.spec.ts) con administrador y usuarios A, B y C. Cubre la matriz anterior, recuperación, intento de reutilización del enlace, revocación con sesión abierta y rechazo directo por API. La prueba usa el entorno local descrito en la [guía de instalación](../../supabase/README.md).

## Cierre técnico de la etapa 2 · Stock y mandatos

La [implementación de stock](../../app/stock/page.tsx) separa el vehículo de sus ingresos. La reserva simple no lleva seña y permite comprador y fecha opcionales. Esta política fue confirmada por Yensen.

- La [prueba de persistencia](../../tests/inventory.test.ts) comprueba el ingreso único, la separación de costos al reingresar, la idempotencia y la vigencia inclusiva. Avanza la fecha solo en PGlite para ensayar el rechazo de operaciones vencidas y el retiro.
- El [recorrido de navegador](../../tests/e2e/inventory.ts) enfrenta dos solicitudes de reserva sobre la misma versión. Exige un éxito y un conflicto. Comprueba también el PDF privado, la baja, la restauración, el vencimiento y el historial.

**Validación local del 22/12/2026.** Se aplicaron las siete migraciones desde una base vacía. Pasaron el chequeo de tipos, las 39 pruebas, la compilación y el recorrido en Edge con PostgreSQL, Auth, Storage y Mailpit en el [entorno local descartable](../../supabase/README.md). El segundo ingreso abierto se rechazó. De dos reservas simultáneas solo una se confirmó. El mandato vencido bloqueó la reserva y el cambio a disponible. El lector recibió 404 al solicitar el PDF y la URL pública tampoco permitió descargarlo. Se verificaron la baja y la restauración del documento.

## Cierre técnico de la etapa 3 · Portal y WhatsApp

- El [generador de enlaces](../../app/whatsapp.ts) arma el texto en el navegador. El contacto general y la visita al salón funcionan sin vehículo. La consulta por unidad y la financiación pueden incluir nombre, versión, año y kilometraje. El enlace solo lleva el número de la concesionaria y el texto. La persona decide si lo envía.
- Al cambiar el destacado, «Contactanos» mantiene la consulta general. Las fichas y tarjetas usan la unidad elegida. Los favoritos permanecen en el navegador. La falta de resultados por filtros, el stock vacío y la falla de lectura tienen mensajes distintos.
- El [catálogo](../../app/api/catalogo/route.ts) lee anuncios de Supabase. La [gestión de anuncios](../../app/publicaciones/page.tsx) crea borradores, publica, pausa, retira y gestiona fotos recuperables. El POST del prototipo se retiró.
- Las [pruebas de mensajes](../../tests/whatsapp.test.ts), de [visibilidad de anuncios](../../tests/portal.test.ts) y de [navegador](../../tests/e2e/portal.spec.ts) verifican textos y codificación, reserva y liberación, acceso denegado a fotos fuera de la oferta y navegación en escritorio y móvil. Ver [cómo repetir las pruebas](../desarrollo/testing.md).

## Cierre técnico de la etapa 4 · Caja y cheques

- [Caja](../../app/caja/page.tsx) permite crear cajas y bancos en ARS, consultar saldos, filtrar el libro por cuenta, registrar una apertura opcional, ajustar, registrar movimientos bancarios y revertir con motivo. Las cuentas con saldo o cheques propios pendientes no admiten baja.
- La cartera registra cheques propios o de terceros y conserva eventos con fecha y autor. Un cheque en cartera, depositado, emitido o entregado no altera el saldo por sí mismo. Ver [estados y límites](./modelo-de-datos.md) y [permisos](../../supabase/README.md).
- Se verificaron la actualización de la base local y la reconstrucción desde cero con nueve migraciones. Las [pruebas de persistencia](../../tests/treasury.test.ts) cubren centavos, reintentos, bajas y movimientos opuestos. En la [prueba con dos operadores](../../tests/e2e/treasury.ts) una reversión se confirmó y la otra devolvió conflicto. La apertura de ARS 1.000,75 y su reversión sumaron cero. Recibir y depositar el cheque de ARS 8.500,01 conservó los dos asientos y el saldo.

## Venta integrada, obligaciones e informes

- En [Comercio](../../app/comercio/page.tsx), registrar una venta contra un ingreso abierto. Seleccionar un cliente o crear una persona humana con rol cliente dentro de la operación. El saldo se financia en 1 a 120 cuotas. Los pagos se aplican por número de cuota y luego a los cargos. La reserva no implica pago.
- El cheque se registra primero en Caja. Vincularlo al confirmar el pago, depositarlo o entregarlo en Caja y conciliarlo en Comercio. Si hay un movimiento bancario coincidente, elegirlo explícitamente. Mientras no se concilie, no genera fondos para liquidar. No se habilitan adelantos, rechazos, endosos ni anulaciones de ventas cobradas.
- Cada trabajo registra costo directo. Dos pagos parciales disminuyen la deuda del taller sin duplicar la preparación. Los créditos separan el capital de cada desembolso. Una obligación sin pago no altera el libro.
- [Inicio y finanzas](../../app/informes/page.tsx) separa seis meses de ventas, actividad por período y saldos actuales. La agenda muestra cuotas pendientes y vencidas. Validar las cifras con el responsable de Yensen antes de operar.
- [Prueba transaccional](../../tests/commerce.test.ts) y [prueba concurrente](../../tests/integration/comercio.ts) cubren los ejemplos, reintentos, fallo tras una permuta y conflictos de venta, liquidación y pago. Ejecutar `npx tsx tests/integration/comercio.ts` con el contenedor local migrado. Crea una base temporal independiente y la elimina al terminar. No requiere vaciar Supabase.
- Pendientes de aceptación general. Demostración en pruebas, definición de casos complejos de reversión, conciliación aprobada, verificación de permisos reales, recuperación de datos y archivos, capacitación y arranque manual.

## Control de salida

El [historial de pagos](../../app/comercio/pagos/page.tsx) requiere `comercio.ver` y `caja.ver`. Con `pagos.anular` permite revertir pagos de taller, gasto, crédito y cobros de planes propios por efectivo o transferencia. Se exige motivo y cuenta y persona activas cuando corresponda. Se retiene la acreditación y se crea un asiento opuesto a fecha actual. Se reabre el saldo sin borrar las aplicaciones. No anular por ajuste manual anticipos, cheques, permutas, desembolsos, mandatos ni ventas completas.

La [validación automática](../../.github/workflows/validacion.yml) reconstruye una instancia de prueba con datos sintéticos. El [ensayo de recuperación](../../tests/integration/recuperacion.ts) restaura PostgreSQL en otra base del mismo clúster, compara las 29 tablas y copia los archivos a otro bucket privado para verificar los bytes. No certifica recuperación ante pérdida del clúster. Antes de habilitar producción se requiere una recuperación independiente, acuerdo de retención, responsables, revisión de accesos, conciliación de caja y aceptación de Yensen.

Usar la [guía de capacitación y acta de aceptación](../infraestructura/aceptacion-yensen.md) para registrar la validación de Yensen.
