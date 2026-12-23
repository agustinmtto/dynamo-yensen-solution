# Yensen · Modelo de datos para Supabase

**Propuesta lógica v0.2** · [Alcance, diagnóstico y roadmap](./roadmap.md). Define qué guarda cada tabla y las condiciones para escribirla. El contrato implementado en pruebas se consulta en las [migraciones](../../supabase/migrations). Los códigos y asignaciones de permisos de este diseño son propuestas. Rigen los controles vigentes de la base y del servidor. SEG-01 y la matriz por empleado siguen diferidas.

Una empresa, una sede, permisos individuales y alta manual desde una base vacía. **Toda operación se expresa en ARS.** El portal deriva el contacto a WhatsApp.

## Mapa de lectura

Se proponen **29 tablas propias**. Cinco administran acceso y trazabilidad, nueve cubren personas, stock y catálogo, nueve organizan las operaciones comerciales y seis registran tesorería y cheques. Supabase administra por separado las identidades de Auth y los objetos de Storage.

| Pregunta | Fuente de verdad |
|---|---|
| ¿Quién puede hacer la operación? | Supabase Auth identifica al usuario. `usuarios` y `usuarios_permisos` determinan su acceso actual. |
| ¿Qué unidad tenemos y cuánto costó esta vez? | `vehiculos` identifica la unidad. `ingresos_stock` registra cada ingreso y `trabajos` sus costos de preparación. |
| ¿Qué ve un interesado? | `publicaciones` y `fotos_publicacion`, filtradas por disponibilidad, reserva y vigencia del mandato. |
| ¿Qué se pactó y cuánto debe el comprador? | `ventas` conserva las condiciones al cierre. `planes`, `cuotas`, `cargos` y `pagos` explican deuda y vencimientos. |
| ¿Cuánto dinero pasó por caja y cuánto pertenece a Yensen? | `movimientos_caja` determina el saldo. Los pagos, sus acreditaciones y los mandatos permiten separar fondos de terceros. |
| ¿Por qué cambió un registro? | `auditoria` identifica la acción, la solicitud, el autor y el cambio. Una reversión enlaza además el hecho original. |

## Convenciones

- Los nombres se escriben en español, en plural y en `snake_case` sin tildes. Las tablas operativas viven en `negocio`. `privado` contiene acceso y trazabilidad. Ninguno de los dos esquemas se expone directamente en la Data API. `api` contiene exclusivamente los contratos revisados.
- Salvo indicación, cada tabla tiene `id uuid` como clave primaria y `created_at timestamptz`. Los campos terminados en `_id` son FK al registro indicado, con borrado físico restringido. `?` indica que se admite ausencia. Los nombres resumidos indican columnas principales, no un DDL exhaustivo.
- Las filas editables incluyen `created_by`, `updated_by`, `updated_at` y `version bigint` desde 1. Los autores referencian `usuarios`. En tareas internas se registra el canal del sistema, sin atribuirlas a un empleado. Edición con versión esperada e incremento atómico. Un conflicto devuelve 409 y obliga a releer.
- Importes en `numeric(18,2)`, porcentajes en `numeric(7,4)`. Valores de pago positivos, sentido explícito. Validar escala antes de guardar. En TypeScript usar cadenas decimales en el transporte y centavos enteros exactos en cálculos. Redondear al centavo, mitades hacia arriba en importes positivos. Distinguir cero de valor desconocido.
- Fechas comerciales y vencimientos en `date` según `America/Argentina/Buenos_Aires`. Instantes de sistema en `timestamptz`. Teléfonos, patente, CUIT/CUIL, números de cheque y comprobante son texto. Mantener sus ceros iniciales.
- Estados y combinaciones válidas con `CHECK` y `NOT NULL`. Las reglas entre filas se verifican bajo bloqueo en una transacción. Indexar las FK y evitar guardar entidades de negocio en JSON. Reservar JSON para diferencias de auditoría acotadas.

## 1. Acceso y trazabilidad

| Tabla de `privado` | Columnas principales | Integridad y uso |
|---|---|---|
| `usuarios` | `auth_user_id?`, `nombre`, `estado` | FK única a `auth.users.id`. Requerida para acceder. El ID interno persiste si se desvincula la identidad. Suspender conserva la autoría. |
| `permisos` | `codigo`, `descripcion` | Código único y estable. Catálogo técnico versionado por migración. |
| `usuarios_permisos` | `usuario_id`, `permiso_id`, `otorgado_por` | Relación N a M. Un solo otorgamiento activo por par. Revocar mediante baja lógica. |
| `solicitudes` | `usuario_id`, `accion`, `clave`, `huella`, `resultado` | Único por usuario, acción y clave de idempotencia. Guardar identificadores de resultado, sin copiar formularios. |
| `auditoria` | `usuario_id?`, `canal`, `solicitud_id?`, `accion`, `tabla`, `registro_id`, `cambios`, `motivo?` | Solo inserción por el sistema. `tabla` y `registro_id` son referencias históricas descriptivas, sin FK dinámica. Excluir secretos, archivos y datos personales innecesarios. |

**Acceso efectivo** = identidad verificada + usuario activo sin baja + permiso vigente para la acción. Denegar por defecto. Una asignación concede una capacidad concreta, sin permisos heredados por nombre del puesto. La interfaz consulta capacidades para mostrar acciones. PostgreSQL vuelve a verificarlas incluso si se llama directamente a la API.

| Ejemplos de permisos asignables | Alcance propuesto |
|---|---|
| `personas.ver`, `personas.editar` | Separar lectura y edición de datos personales. |
| `stock.ver`, `stock.editar`, `stock.ver_costos`, `stock.reservar`, `catalogo.publicar` | Consultar stock puede excluir costo, patente y notas privadas. Publicar requiere una acción propia. |
| `mandatos.gestionar`, `mandatos.ver_documentos`, `mandatos.liquidar` | Separar acuerdos, descarga de PDF y desembolsos. |
| `ventas.ver`, `ventas.registrar`, `ventas.anular`, `planes.cobrar` | Cerrar una venta con su anticipo no habilita navegar caja, editar saldos ni anular ventas. |
| `taller.gestionar`, `taller.pagar`, `gastos.gestionar`, `creditos.gestionar`, `cheques.conciliar` | Habilitar cada flujo de forma independiente. Si se registra un trabajo y se paga a la vez, exigir ambas capacidades de taller. |
| `caja.ver`, `caja.ajustar`, `finanzas.ver`, `registros.dar_baja`, `registros.ver_papelera`, `registros.restaurar`, `auditoria.ver`, `accesos.administrar` | Separar informes, ajustes, bajas, recuperación y administración. Dar de baja o restaurar requiere además derecho de edición sobre el módulo. Limitar la papelera a los módulos con lectura autorizada. |

Ejemplo de prueba con dos empleados. A puede ver stock y reservar. B puede ver stock y publicar. A no puede publicar ni consultar costos. B no puede reservar. Revocar `stock.reservar` a A debe impedir el siguiente intento aun con la sesión abierta.

El primer responsable se habilita por un procedimiento administrativo auditado. Impedir autoasignación de privilegios y bloquear la desactivación o revocación del último administrador activo, incluso ante solicitudes concurrentes. Registrar quién concede y revoca. El catálogo exacto y quién puede delegar cada permiso se cierran antes de habilitar usuarios reales.

## 2. Personas, stock y catálogo

```mermaid
erDiagram
    personas ||--o{ roles_persona : cumple
    vehiculos ||--o{ ingresos_stock : reingresa
    ingresos_stock ||--o{ reservas : registra
    ingresos_stock ||--o{ publicaciones : anuncia
    publicaciones ||--o{ fotos_publicacion : muestra
    ingresos_stock ||--o{ mandatos : acuerda
    personas ||--o{ mandatos : autoriza
    mandatos ||--o{ documentos_mandato : respalda
```

| Tabla de `negocio` | Columnas principales | Integridad y uso |
|---|---|---|
| `personas` | `tipo`, `nombre`, `documento_fiscal?`, `telefono?`, `localidad?`, `notas?` | Persona humana o jurídica. Documento normalizado único entre activos cuando esté informado. No fusionar por nombre o teléfono. |
| `roles_persona` | `persona_id`, `rol` | Cliente, titular, proveedor, taller o acreedor. Par activo único. Estos roles comerciales no dan acceso a Gestión. |
| `vehiculos` | `patente_normalizada?`, `chasis?`, `marca`, `modelo`, `version_modelo?`, `anio?`, `carroceria?`, `combustible?`, `caja?` | Identidad física. Patente y chasis informados únicos entre fichas activas. Si vuelve una unidad, reutilizar la ficha. |
| `ingresos_stock` | `vehiculo_id`, `tipo`, `fecha_ingreso`, `km?`, `color?`, `costo_ingreso?`, `estado`, `fecha_salida?`, `nota_interna?` | Propio o mandato. Un ingreso abierto por vehículo. Preparación, disponible, vendido o retirado. Reservado se deriva de la reserva activa. |
| `reservas` | `ingreso_id`, `persona_id?`, `inicio`, `vence_at?`, `estado`, `fin?` | Una activa por ingreso. Liberada, vencida o convertida al cerrar. El estado base del ingreso se conserva. |
| `mandatos` | `ingreso_id`, `titular_id`, `desde`, `hasta?`, `precio_acordado`, `tipo_comision`, `valor_comision`, `referencia?`, `estado` | Titular → persona. Solo para ingreso por mandato. Uno activo por ingreso. Vigencia inclusiva y sin límite si falta el vencimiento, comisión fija o porcentaje de 0 a 100. |
| `documentos_mandato` | `mandato_id`, `ruta`, `nombre`, `tamano`, `tipo_mime` | PDF privado, ruta única, versiones separadas. No sobrescribir el acuerdo anterior. |
| `publicaciones` | `ingreso_id`, `descripcion`, `precio_ars?`, `estado`, `publicada_at?`, `orden_destacado?` | Un anuncio vigente por ingreso. Borrador, publicado, pausado o retirado. Sin precio significa «Consultar». |
| `fotos_publicacion` | `publicacion_id`, `ruta`, `posicion`, `texto_alternativo?` | Ruta única y posición activa única por anuncio. Primera foto como portada. |

La edición de condiciones de un mandato exige ingreso abierto, versión vigente y permiso de gestión de mandatos. El cambio de titular selecciona otra persona activa con rol titular mediante su documento fiscal, sin modificar su identidad. La vigencia debe cubrir el ingreso, la fecha comercial y las reservas activas. Se registra el antes y después en auditoría. El retiro del ingreso cierra el mandato y la venta confirmada conserva sus condiciones.

**Disponibilidad efectiva.** La consulta pública exige ingreso disponible, anuncio publicado, foto vigente y ausencia de reserva activa. Para mandatos exige además vigencia a la fecha local. Excluir bajas en toda la cadena. Si se reserva una unidad en preparación y luego se libera, sigue en preparación. Vender o retirar cierra el ingreso y retira el anuncio. Validar vencimientos en la lectura aunque una tarea de cierre esté atrasada.

El portal recibe ID del anuncio, marca, modelo, versión, año, kilometraje, transmisión, combustible, descripción, fotos aprobadas y precio público. No exponer patente, chasis, titular, costos, notas ni archivos. Revisar que las imágenes tampoco revelen datos reservados. El enlace abre WhatsApp con un mensaje editable y datos públicos del anuncio cuando corresponda. El visitante decide si envía el mensaje. No se guardan contactos ni se generan tareas comerciales. Los favoritos permanecen en el navegador.

## 3. Ventas, financiación, taller y gastos

```mermaid
erDiagram
    ingresos_stock ||--o{ ventas : origina
    personas ||--o{ ventas : compra
    mandatos |o--o{ ventas : encuadra
    ventas ||--o| planes : financia
    ventas |o--o{ pagos : anticipo_o_liquidacion
    pagos ||--o| permutas : documenta
    ingresos_stock |o--o| permutas : recibe
    planes |o--o{ cuotas : programa
    creditos |o--o{ cuotas : programa
    planes |o--o{ cargos : aumenta
    creditos |o--o{ cargos : aumenta
    cuotas ||--o{ aplicaciones_cuota : recibe
    pagos ||--o{ aplicaciones_cuota : distribuye
    ingresos_stock ||--o{ trabajos : requiere
    personas ||--o{ trabajos : realiza
    trabajos |o--o{ pagos : recibe
    gastos |o--o{ pagos : cancela
```

Los diagramas muestran relaciones principales, incluido el historial. Las restricciones siguientes limitan las relaciones que pueden estar vigentes al mismo tiempo. En las tablas del dominio, `ingreso_id` siempre apunta a `ingresos_stock`.

| Tabla de `negocio` | Columnas principales | Integridad y uso |
|---|---|---|
| `ventas` | `ingreso_id`, `comprador_id`, `mandato_id?`, `fecha`, `precio_base`, `modalidad_interes`, `valor_interes`, `interes`, `total`, `tipo_comision?`, `valor_comision?`, `comision?`, `importe_titular?`, `estado` | Comprador → persona. Una venta confirmada por ingreso. El mandato debe pertenecer al mismo ingreso. Congelar identificación de unidad y partes, precios y condiciones al confirmar. |
| `permutas` | `pago_id`, `ingreso_recibido_id?`, `marca`, `modelo`, `patente` | Un detalle por pago en vehículo. Si recibe Yensen, alta única de otro ingreso propio en preparación por el valor recibido. Si recibe el titular, solo constancia. |
| `planes` | `venta_id`, `capital`, `interes`, `importe_financiado`, `cantidad_cuotas`, `primer_vencimiento`, `estado` | Hasta un plan por venta. El deudor se obtiene del comprador. Conservar el contrato original y calcular su saldo. |
| `creditos` | `acreedor_id`, `concepto`, `capital`, `fecha`, `vencimiento?`, `estado` | Acreedor → persona. Deuda de Yensen. Separar obligación y acreditación del préstamo. |
| `cuotas` | `plan_id?`, `credito_id?`, `numero`, `vencimiento`, `importe`, `estado` | Exactamente un padre. Número único por padre vigente. Representa calendario, sin sumar otra vez al capital. Cobro parcial o completo se deriva de las aplicaciones. |
| `cargos` | `plan_id?`, `credito_id?`, `concepto`, `fecha`, `importe`, `estado` | Un solo padre. Cargos adicionales registrados aumentan deuda. Una cuota programada no crea un cargo. |
| `aplicaciones_cuota` | `pago_id`, `cuota_id`, `importe` | Vincula cobros o pagos con una o más cuotas del mismo contrato. Par único. Permite pagos parciales. Bloquear sobreimputación por cuota y pago. |
| `trabajos` | `ingreso_id`, `taller_id`, `fecha`, `concepto`, `cantidad?`, `precio_unitario?`, `costo`, `estado` | Ingreso y taller obligatorios. El taller debe ser una persona con rol de taller. Costo directo o cantidad por precio. El costo se cuenta una vez por trabajo. |
| `gastos` | `concepto`, `categoria`, `fecha`, `importe`, `proveedor_id?`, `estado` | Gastos generales. Proveedor → persona. Un gasto pendiente no produce egreso hasta el pago. No volver a cargar trabajos de taller como gasto. |

### Venta en una transacción

1. Validar usuario, permiso e idempotencia. Bloquear el ingreso, la reserva y el mandato que correspondan. Releer versión y estado. Admitir preparación, disponible o reservado como en el prototipo. Si la reserva identifica comprador, exigir coincidencia o liberación previa. En mandato, validar la fecha de venta dentro del acuerdo activo.
2. Resolver o crear comprador. Validar hasta 20 medios iniciales. La suma de anticipos, incluidos cheques, permutas y pagos directos al titular, no puede superar el precio base.
3. Calcular capital = base − anticipos. Interés fijo o porcentual sobre el capital restante, cero si no queda capital. Total = base + interés. Financiado = capital + interés. Si hay financiación, generar entre 1 y 120 cuotas desde una fecha igual o posterior a la venta. Ajustar al último día de cada mes usando el día original. Distribuir centavos sobrantes en las primeras cuotas.
4. En venta propia, el ingreso comercial es el total. En mandato, calcular la comisión sobre la base sin interés o aplicar el importe fijo pactado. El titular recibe el total menos la comisión. Validar límites de cada imputación y conservar estos valores aunque después cambien las fichas.
5. Insertar venta, pagos, permutas, cheques, impactos de caja que correspondan, plan y calendario. Convertir la reserva, cerrar el mandato como vendido, marcar vendido el ingreso, retirar el anuncio y auditar. Confirmar todo junto. Un error en cualquier línea revierte también el comprador o la unidad recibida que se hubieran creado.

**Caso de aceptación en ARS.** Precio base 1.000.000, anticipo en efectivo 200.000 y permuta 300.000. Quedan 500.000 de capital. Con interés del 10 % sobre ese saldo, el precio final es 1.050.000 y el plan suma 550.000. En tres cuotas se cobran 183.333,34, 183.333,33 y 183.333,33. En caja entran solo 200.000 al cerrar. La permuta abre stock por 300.000. Un reintento con la misma clave devuelve la misma venta.

**Deudas.** El saldo de un plan es financiado más cargos registrados menos cobros vigentes. En créditos es capital más cargos registrados menos pagos vigentes. Las aplicaciones solo distribuyen el pago en el calendario. Una anulación deja de aplicar el pago una única vez. Una cuota vencida y parcialmente cobrada conserva en agenda el importe pendiente.

### Costos y pagos de taller

- **Costo de preparación por ingreso** = suma de `costo` de los trabajos confirmados de ese `ingreso_id`. No descontar pagos ni mezclar otros ingresos del mismo vehículo.
- **Saldo por trabajo** = costo menos la suma de pagos confirmados y vigentes con ese `trabajo_id`. Sin pagos, el saldo es el costo completo. **Deuda por taller** = suma de esos saldos por `taller_id`. Agrupar los pagos por trabajo antes de sumar costos para evitar duplicados.
- Cada pago de taller apunta a un solo trabajo. Admitir varios pagos parciales, bloquear sobrepagos y exigir reversión de pagos vigentes antes de anular un trabajo. `acreditaciones` vincula cada pago con su movimiento efectivo cuando corresponda. Conciliar un cheque no vuelve a reducir la deuda.

Ejemplo en ARS. Dos trabajos del mismo taller sobre un ingreso cuestan 100.000 y 40.000. Tras pagar 30.000 y 20.000 por el primero, la preparación sigue costando 140.000 y la deuda del taller es 90.000.

## 4. Tesorería y cheques

```mermaid
erDiagram
    cuentas ||--o{ movimientos_caja : registra
    cuentas |o--o{ pagos : indica
    pagos |o--o| cheques : instrumenta
    cheques ||--o{ eventos_cheque : recorre
    pagos ||--o| acreditaciones : origina
    movimientos_caja ||--o| acreditaciones : respalda
    movimientos_caja |o--o| movimientos_caja : revierte
```

| Tabla de `negocio` | Columnas principales | Integridad y uso |
|---|---|---|
| `cuentas` | `nombre`, `tipo`, `banco?`, `referencia?` | Caja o banco en ARS. El banco es obligatorio solo para las cuentas bancarias. Nombre normalizado único entre activas. Un saldo es una suma de movimientos. |
| `pagos` | `concepto`, `venta_id?`, `plan_id?`, `credito_id?`, `trabajo_id?`, `gasto_id?`, `medio`, `importe`, `fecha`, `destino`, `imputacion?`, `cuenta_id?`, `cheque_id?`, `referencia?`, `estado` | Una fila por entrega o recepción de valor. Exactamente una FK de origen según la matriz inferior. Trabajo → `trabajos`. Anular preserva el registro y el motivo. |
| `cheques` | `tipo`, `numero`, `banco`, `librador?`, `cuenta_emisora_id?`, `recibido_de?`, `beneficiario?`, `importe`, `emision?`, `vencimiento`, `estado` | Propio o de tercero. Cuenta emisora → cuenta bancaria propia. Un solo pago de origen por cheque en esta versión. Identidad bancaria normalizada por tipo para impedir duplicados. |
| `eventos_cheque` | `cheque_id`, `estado_anterior?`, `estado_nuevo`, `movimiento_id?`, `fecha`, `motivo?`, `usuario_id` | Historial inmutable. Actualizar evento y estado actual en la misma transacción. |
| `movimientos_caja` | `cuenta_id`, `fecha`, `sentido`, `importe`, `clase`, `detalle`, `reversa_de_id?` | Libro inmutable en ARS. Apertura, ajuste, operación, movimiento bancario o reversión. Una sola reversión por original, mismo importe y cuenta, sentido contrario. |
| `acreditaciones` | `pago_id`, `movimiento_id`, `fecha_conciliacion`, `usuario_id` | Vínculo inmutable uno a uno. Ambos identificadores únicos. Movimiento → `movimientos_caja`. Permite conciliar contra un movimiento existente sin editarlo ni duplicarlo. Incluye débitos. |

La [revisión funcional](../../supabase/migrations/20261224010000_pruebas_funcionales.sql) controla el saldo al cierre de cada día desde la fecha del egreso con bloqueo por cuenta. Gestión admite saldo inicial y genera el resto desde operaciones. La conciliación de un cheque sin pago enlaza el único asiento en su evento. Con pago se mantiene el vínculo por acreditación. El librador y el entregante son opcionales. El vencimiento se calcula en horario argentino sin modificar el cheque.

### Alcance operativo de la etapa 4

La [migración de caja](../../supabase/migrations/20261222160000_caja_cheques.sql) implementa cuentas, movimientos, cheques y eventos. La consulta requiere `caja.ver`. Los comandos exigen además `caja.ajustar` para cuentas y movimientos o `cheques.conciliar` para la cartera. Las restricciones de baja, papelera y restauración siguen vigentes.

- La apertura se registra antes del primer movimiento o cheque propio. Una reversión conserva la apertura histórica y se corrige el saldo con un ajuste explícito. No se admiten asientos anteriores a la apertura ni reversiones anteriores al asiento original.
- El libro distingue movimientos bancarios de aperturas y ajustes. Cada reversión toma la cuenta y el importe del original bajo bloqueo y cambia el sentido. Una cuenta con saldo o cheques propios pendientes no puede darse de baja.
- Un tercero entra en cartera y puede pasar a depositado. Un propio nace emitido y puede pasar a entregado. En ambos casos se admite anulación con motivo antes del depósito o la entrega. Estos eventos no mueven dinero. Rechazo y endoso esperan definición comercial.
- La etapa 5 incorpora pagos y acreditaciones. El libro bloquea la reversión manual de movimientos vinculados. La [corrección de pagos simples](../../supabase/migrations/20261222174708_correcciones_pagos.sql) registra autor y motivo en auditoría, conserva la acreditación y agrega un contramovimiento único. Ver los límites en el [roadmap](roadmap.md).

### Qué puede originar un pago

| Concepto | Única FK de origen | Efecto cuando se hace efectivo |
|---|---|---|
| Anticipo de venta | `venta_id` | Ingreso si recibe Yensen en dinero. La permuta se registra en `permutas`. |
| Cobro al cliente | `plan_id` | Ingreso si recibe Yensen. La venta se obtiene del plan. |
| Liquidación al titular | `venta_id` de mandato | Egreso desde cuenta de Yensen. Puede haber varias liquidaciones parciales. |
| Desembolso recibido / pago de crédito | `credito_id` | Ingreso / egreso según concepto. El desembolso no reduce la deuda. |
| Pago de taller | `trabajo_id` | Egreso hasta cubrir el costo del trabajo. |
| Pago de gasto | `gasto_id` | Egreso hasta cubrir el gasto. |

**Efecto único.** Para efectivo o transferencia propia, insertar pago, movimiento y acreditación juntos. Verificar tipo de cuenta. El pago directo del comprador al titular y la permuta no generan movimiento de Yensen. Un cheque entregado directamente al titular queda como referencia externa, fuera de la cartera. Un cheque en cartera o emitido no mueve caja. Las aperturas y los ajustes manuales se registran sin pago, con permiso y motivo. La apertura es opcional y única por cuenta, antes de operar.

**Conciliación.** Un cheque de tercero puede pasar de cartera a depositado y cobrado. Uno propio pasa de emitido a entregado y debitado. Ambos admiten rechazo o anulación según su estado. Bloquear cheque y movimiento, comprobar importe, fecha, cuenta y sentido. Si ya hay un movimiento bancario coincidente, exigir selección inequívoca y vincularlo. Si falta, crear uno. Excluir aperturas, ajustes, reversiones y movimientos ya vinculados. Registrar una vez la acreditación y el evento. Si existen dos candidatos idénticos, no elegir por orden de aparición.

**Mandatos.** Diferenciar destinatario del cobro e imputación a comisión, fondos del titular o automática. Pendiente del titular = importe pactado en la venta − cobros directos del titular − liquidaciones vigentes. Como en [`saleSettlement`](../../app/finance.ts), reservar el menor entre el pendiente y lo acreditado a Yensen menos comisión explícitamente cobrada y liquidaciones, con piso cero. Disponible = suma neta de cuentas − fondos reservados. No liquidar más que el pendiente. La posibilidad de adelantar dinero propio requiere decisión expresa.

Ejemplo en ARS, sin saldo inicial. En una venta por 1.000.000 con comisión del 12 %, Yensen reconoce 120.000. Si cobra todo, tiene 1.000.000 en caja, 880.000 reservados y 120.000 disponibles. Si el comprador entrega 880.000 directamente al titular y 120.000 a Yensen, entran 120.000 y no queda saldo a liquidar.

**Informes.** Calcular en vistas o consultas autorizadas el stock, la agenda, la deuda por cliente o taller, el saldo por cuenta, los fondos de terceros y los indicadores. Sumar solamente `movimientos_caja` para el saldo bancario. Usar la fecha de venta para ventas y la fecha efectiva de caja para cobros. El período de Finanzas filtra flujos. Los saldos y vencimientos siguen siendo actuales. Inicio muestra seis meses de ventas y separa propios y mandatos. No persistir totales del tablero como otra fuente de verdad.

## 5. Bajas, restauración y correcciones

El botón de baja nunca ejecuta `DELETE`. Revocar borrado físico a identidades de aplicación. Evitar cascadas destructivas. La acción válida depende de la etapa de cada registro.

| Registros | Acción permitida | Efecto y prueba |
|---|---|---|
| Usuarios, asignaciones, personas, roles comerciales, vehículos, cuentas, fotos y documentos | Baja lógica y restauración autorizada | Desaparecen de selección y operación normal. Conservar referencias históricas. Bloquear cuenta con saldo u obligaciones activas, vehículo con ingreso abierto y persona con contratos abiertos. |
| Ingresos, publicaciones, reservas, mandatos, planes, créditos, cuotas, cargos, trabajos, gastos, cheques y ventas | Baja lógica solo antes de producir efectos, si admiten borrador. Después, cierre, retiro, cancelación, rechazo o anulación según el caso | Un vehículo vendido sigue en el historial. Un mandato devuelto cierra su ingreso. No se puede ocultar una deuda anulando una ficha. |
| Pagos, permutas y aplicaciones confirmadas | Anular la operación con autor, fecha y motivo. Conservar detalle y relaciones | Revertir importes afectados una vez. Si la permuta ya fue revendida, detener la anulación simple y exigir resolución de las dependencias. |
| Movimientos, acreditaciones, eventos de cheque, auditoría y solicitudes confirmadas | Sin edición destructiva ni baja ordinaria | Una corrección de caja agrega el movimiento opuesto. Contar original y contramovimiento. Retener el vínculo original y crear una nueva operación para la corrección. |
| Catálogo de permisos | Evolución por migración | Retirar códigos sin reutilizar su significado ni perder el historial. |

**Contrato de baja lógica.** `deleted_at timestamptz`, `deleted_by uuid` y `delete_reason text` deben estar juntos, completos o todos nulos. El servidor determina usuario y hora. Baja y restauración requieren permiso específico, versión esperada y auditoría en la misma transacción. Las lecturas normales, búsquedas y relaciones navegables comprueban `deleted_at is null`, incluidos los padres. El acceso histórico autorizado preserva las referencias dadas de baja sin volver a habilitarlas. La papelera usa una consulta separada con permiso explícito.

**Restauración.** Bloquear la ficha y comprobar padres activos, claves únicas, capacidad del usuario y estado de negocio. Si otra ficha ocupa la patente, responder conflicto y mostrar la causa al personal autorizado. No fusionar ni reactivar hijos, permisos o anuncios automáticamente. Conservar el motivo original en auditoría. Desactivar un usuario revoca sus asignaciones vigentes y su acceso a archivos. Restaurarlo exige volver a otorgar permisos.

**Archivos.** En Storage separar originales y acuerdos privados de fotos aprobadas para catálogo. Guardar rutas, tamaño y tipo verificado. Aplicar políticas de lectura y escritura sobre objetos, impedir sobrescritura y emitir [enlaces temporales de Storage](https://supabase.com/docs/guides/storage/buckets/fundamentals) de corta duración tras verificar permiso y registro activo. Una baja impide nuevas entregas. Un enlace ya firmado puede seguir vigente hasta expirar. Usar rutas nuevas para reemplazos. Confirmar la carga antes de publicar y detectar objetos huérfanos sin borrarlos durante la transacción de negocio.

## 6. Integridad bajo concurrencia

- **Unicidad parcial** en ingresos abiertos por vehículo, reservas activas por ingreso, mandatos activos por ingreso, anuncios vigentes por ingreso y ventas confirmadas por ingreso. Incluir `deleted_at is null` donde corresponda. Acotar por estado persistido, sin depender de la hora actual en el índice. Cerrar la reserva vencida al tomar una nueva bajo el mismo bloqueo.
- **Unicidad permanente** para identidades de acceso vinculadas, claves de solicitudes, acreditaciones y referencias de reversión. En cheques propios usar cuenta y número. En terceros usar banco, librador y número normalizados. En la etapa 4 se exige banco y librador para terceros. Conservar ceros iniciales, quitar espacios y guiones del número y comparar banco y librador sin distinguir mayúsculas ni espacios repetidos. Para un cheque propio, obtener el banco de la cuenta emisora. Anular no libera la identidad.
- **Bloqueos** en orden estable de ingreso, contrato, trabajo, cheque y cuenta según corresponda. Al comprobar un saldo, bloquear primero su fila padre y recalcular dentro de la operación. Para dos pagos simultáneos sobre el mismo trabajo, solo confirmar ambos si caben en el saldo. Un `CHECK` aislado no controla sumas entre filas.
- **Reintentos** con clave generada una sola vez por intención. Registrar solicitud y operación juntas. Misma clave y contenido devuelve los identificadores anteriores tras autorizar de nuevo. Misma clave con contenido diferente devuelve conflicto. No llamar a Storage, WhatsApp ni servicios externos con bloqueos abiertos.
- **Índices de lectura** para movimientos por `(cuenta_id, fecha, id)`, ventas por `(fecha, id)`, agenda por vencimiento, pagos por `trabajo_id`, auditoría por `(tabla, registro_id, created_at)` y permisos activos por usuario. Medir consultas reales con planes de ejecución y paginar con orden estable.

## 7. Correspondencia con el prototipo

Este mapa guía la sustitución de funcionalidades. La primera instalación no importa filas antiguas.

| Tipos de [`app/business.ts`](../../app/business.ts) | Destino principal |
|---|---|
| `vehiculos` | `vehiculos`, `ingresos_stock`, `reservas`, `publicaciones` y `fotos_publicacion` |
| `clientes`, `mecanicos` | `personas` y `roles_persona` |
| `mandatos` | `mandatos` y `documentos_mandato` |
| `ventas`, `pagos` | `ventas`, `pagos` y `permutas` |
| `planes`, `cuotas`, `creditos`, `vencimientos` | `planes`, `creditos`, `cuotas`, `cargos`, `pagos` y `aplicaciones_cuota` |
| `trabajos`, `movimientos`, `gastos` | `trabajos`, `gastos` y `pagos` |
| `cheques`, `cuentas` | `cheques`, `eventos_cheque`, `cuentas`, `movimientos_caja` y `acreditaciones` |

El historial `changes` se sustituye por `auditoria` con actor. Los campos de revisión de Excel, sugerencias de coincidencia, `fichas` y `controles` históricos quedan fuera de las tablas operativas.
