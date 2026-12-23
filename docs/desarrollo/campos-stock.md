# Trazabilidad de la ficha de vehículo y alta de mandato

Gestión → Vehículos → ficha. El formulario usa `v` y el alta de mandato usa `mandate`. El servidor `/api/panel` llama a `unidad_panel` o a `acuerdo_panel` con PDF. La relectura usa `api.panel()` y `archivos_panel`. Desde Stock se usa `operar_stock` y `listar_stock`. Para cada campo, volver a abrir debe mostrar el último valor confirmado. El indicador **SQL** significa relectura comprobada con PGlite en [las regresiones](../../tests/panel-stock.test.ts). **Código** significa implementado sin comprobación individual de recarga. La [prueba de navegador](../../tests/e2e/panel-stock.spec.ts) cubre dos sesiones en 1280 y 390 px. El resultado de ejecución se registra en [estabilización](estabilizacion-gestion.md).

En edición se omiten controles ausentes o sin cambios. Los opcionales vaciados se envían de manera explícita. El campo de versión del modelo es independiente de la revisión del ingreso y del anuncio. Los límites de longitud indicados corresponden a la base. La obligatoriedad corresponde a la interfaz de alta de Gestión.

| Módulo y campo | Tipo y requerido | Alta → destino PostgreSQL | Edición | Lectura tras recargar y evidencia | Incidencia y estado |
|---|---|---|---|---|---|
| Vehículo · marca | Texto 60, sí | vehiculos.marca | Parcial | brand Otra, SQL | INV-01 corregido |
| Vehículo · modelo | Texto 100, sí | vehiculos.modelo | Parcial | model, Código | INV-01 implementado |
| Vehículo · versión del modelo | Sin control en Gestión | vehiculos.version_modelo | Conservar al editar | modelVersion TEST LX | panel-stock.spec.ts |
| Vehículo · chasis | Sin control en Gestión | vehiculos.chasis | Conservar al editar | chassis original | panel-stock.spec.ts |
| Vehículo · patente | Alfanumérico 16, obligatoria en mandato y opcional en propio | vehiculos.patente_normalizada | Alta, reingreso y edición con control en base | plate FBC965 | panel-mandatos.spec.ts y jornada.test.ts |
| Vehículo · año | Entero 1886–2200, opcional | vehiculos.anio | Parcial | year, Código | INV-01 implementado |
| Vehículo · caja | Texto 50, sí | vehiculos.caja | Parcial | gear, Código | INV-01 implementado |
| Vehículo · combustible | Texto 50, opcional | vehiculos.combustible | Parcial | fuel, Código | INV-01 implementado |
| Vehículo · tipo | Texto 50, sí | vehiculos.carroceria | Parcial | body, Código | INV-01 implementado |
| Ingreso · kilómetros | Entero no negativo, opcional | ingresos_stock.km | Parcial | km 220 y 0, SQL | INV-01 corregido |
| Ingreso · color | Texto 50, opcional | ingresos_stock.color | Parcial | color Rojo y vacío, SQL | INV-01 corregido |
| Ingreso · nota interna | Texto 1000, opcional | ingresos_stock.nota_interna | Parcial | internal OK, SQL | INV-01 corregido |
| Ingreso · tipo | Propio o mandato, sí | ingresos_stock.tipo | Inmutable | entryType Propio, SQL | INV-03 conversión rechazada |
| Ingreso · costo | ARS no negativo, opcional para propio | ingresos_stock.costo_ingreso | Inmutable | opening 0, SQL | INV-02 corrección rechazada |
| Ingreso · estado | Selección, sí | ingresos_stock.estado y reservas | Reserva derivada, retiro separado | state, Código | C1 implementado |
| Anuncio · precio | ARS positivo o vacío | publicaciones.precio_ars | Control por adId y adRev | price 6200000 y a consultar, SQL | PUB-01 corregido |
| Anuncio · descripción pública | Texto 1500, opcional | publicaciones.descripcion | Control por adId y adRev, vacío restaura marca y modelo | note y descripción Reciente, SQL en anuncio | PUB-03 P1 detectada y conectada |
| Anuncio · foto | WebP, requerida en alta disponible | fotos_publicacion | Alta de foto con revisión. Gestión de galería en Publicaciones | photo, Código | PUB-02 reintento de ficha probado sin foto |
| Mandato · titular | Texto, sí | personas.nombre | Alta o coincidencia exacta por documento y datos, discrepancia rechazada | name y holderId, SQL | MAN-01 corregido |
| Mandato · teléfono | Texto, sí | personas.telefono | Ficha de mandato | phone, Código | MAN-01 implementado |
| Mandato · documento | 11 dígitos, sí en formulario | personas.documento_fiscal | Personas | tax 20123456789, SQL | MAN-01 corregido |
| Mandato · acuerdo | Texto 250, opcional | mandatos.referencia | Ficha de mandato | agreement Referencia, SQL | MAN-01 corregido |
| Mandato · inicio | Fecha, sí | mandatos.desde | Lectura | date, Código | MAN-01 implementado |
| Mandato · fin | Fecha opcional | mandatos.hasta | Sin fecha, vigencia abierta hasta cierre | due vacío | panel-mandatos.spec.ts |
| Mandato · precio pactado | ARS positivo, sí | mandatos.precio_acordado | Lectura | agreedPrice, Código | MAN-01 implementado |
| Mandato · modalidad | Fija o porcentual, sí | mandatos.tipo_comision | Lectura | commissionType, Código | MAN-01 implementado |
| Mandato · comisión | Decimal, sí | mandatos.valor_comision | Lectura | commission, Código | MAN-01 implementado |
| Mandato · nota independiente | Sin destino | No se ofrece | Se rechaza en el alta si llega de un cliente anterior | Sin recuperación histórica | MAN-01 limitado, usar nota interna del ingreso cuando corresponda |

Las fichas antiguas que envíen un precio sin revisión de anuncio reciben conflicto. No se reconstruyen valores históricos perdidos. Los cambios de costo requieren un procedimiento de ajuste aprobado por el negocio.

**Actualización 23/12/2026.** [c0da6ce](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51215610683) confirma alta de Ford Ka en preparación por mandato desde Gestión en ambos anchos, cancelación previa, teléfono y documento sintéticos, monto 1000000, porcentaje 12 y referencia. Stock y Personas se consultan mediante RPC en otra sesión. El [adaptador](../../app/api/panel/inventory.ts) separa el mapeo de los campos de la ruta HTTP.
