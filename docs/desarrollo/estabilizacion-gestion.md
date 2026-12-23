# Yensen Automotores · Plan de estabilización de Gestión

**Documento de trabajo para ingeniería y agentes de código · 22 de diciembre de 2026 · Revisión 1**

**Meta de esta entrega.** Dejar una versión candidata para que Yensen complete una jornada simulada desde `/gestion` en escritorio y celular. Cada operación confirmada debe conservar lo que el usuario ingresó, sobrevivir a una recarga y coincidir con Stock, el portal, Agenda, Caja e Informes según corresponda. Un corte de conexión o una segunda sesión no debe duplicar dinero ni borrar cambios ajenos.

**Punto de partida.** El producto ya registra operaciones. Hay pérdidas de datos reproducibles. Usar información sintética hasta resolverlas. La meta es un piloto en pruebas. La apertura productiva y las decisiones sobre puestos, roles y permisos individuales quedan para una instancia posterior con Yensen.

**Primer encargo.** Completar C0 para recuperar la validación automática y continuar con C1, que protege los vehículos. Si se trabaja por sesiones, retomar el primer checkpoint abierto leyendo la última evidencia. Se puede entregar cada checkpoint por separado. No esperar definiciones de roles para corregir persistencia.

### Resumen para quien toma la tarea

| Bloqueante | Comportamiento que hay que eliminar | Prueba mínima de cierre |
|---|---|---|
| INV-01 | Editar un auto borra chasis y versión de modelo. | Cambiar solo kilómetros y conservar ambos datos. |
| INV-02 | El costo editado se ignora y el guardado informa éxito. | Impedir una corrección sin soporte o confirmar el valor exacto según el procedimiento aprobado. |
| INV-03 | Al cambiar de propio a mandato la operación responde bien, pero no crea el mandato. | Evitar el cambio engañoso y conservar el ingreso original. |
| PUB-01 | Una ficha vieja sobrescribe un precio más reciente. | Editar los kilómetros y mantener el último precio del anuncio. |
| MAN-01 | Documento fiscal y referencia del acuerdo quedan vacíos. | Crear, recargar y leer los mismos datos en las vistas autorizadas. |

Los cinco casos se reprodujeron mediante comandos de PostgreSQL en PGlite. El equipo debe convertirlos en pruebas que fallen antes de corregir el código y pasen después. La cobertura en navegador se añade sobre los mismos escenarios.

**Acceso rápido** · [Estado](#2-estado-frente-al-roadmap) · [Incidencias](#4-incidencias-y-pruebas-de-aceptación) · [Decisiones diferidas](#5-accesos-diferidos-y-decisiones-de-negocio) · [Checkpoints y push](#6-ejecución-checkpoints-de-push-y-traspaso)

## 1. Ubicación y alcance

| Referencia | Uso |
|---|---|
| [Repositorio](https://github.com/agustinmtto/dynamo-yensen-solution) · `main` y `prototipo-v1.0` en `88f15f8` | Referencia de interacción validada. SQLite, clave compartida y datos de ejemplo. Mantener intacta la etiqueta. |
| [Producto en 43da782](https://github.com/agustinmtto/dynamo-yensen-solution/tree/43da7825a03b98c4215c0e14db16b345b150ccdd) · `codex/etapa-5-venta-integrada` | Base auditada. Treinta commits sobre main, con las ramas 1 a 4 incorporadas y trabajo de las etapas 5 a 7. Confirmar el SHA al iniciar. |
| [Reglas del repositorio](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/AGENTS.md) · [Flujo de trabajo](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/desarrollo/flujo-de-trabajo.md) | Revisar también la copia local vigente. Conservar cambios ajenos. Leer la guía instalada de Next.js aplicable antes de programar. |
| [Roadmap](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/arquitectura/roadmap.md) · [Decisiones](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/arquitectura/decisiones/README.md) · [Modelo](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/arquitectura/modelo-de-datos.md) | Una empresa, una sede, ARS, carga manual desde cero. Separar vehículo, ingreso y anuncio. Mantener historial, baja recuperable y correcciones explícitas de saldos. |
| [Paridad de Gestión](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/infraestructura/paridad-gestion.md) · [Acta de aceptación](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/infraestructura/aceptacion-yensen.md) | Actualizar con evidencias por recorrido. En Git no consta la aceptación de las nueve prácticas ni las seis aprobaciones de apertura. |

El archivo es autónomo y se puede pasar a otro equipo sin la carpeta de auditoría. Los enlaces al código apuntan a la revisión auditada. Para aplicar cambios buscar también por nombre de función en migraciones posteriores. Si el equipo lo incorpora al repositorio, se sugiere `docs/desarrollo/estabilizacion-gestion.md` y un enlace desde el roadmap. Mantener las instrucciones generales en AGENTS.md.

### Qué significa mantener el sistema simple

- Conservar la barra, nombres, jerarquía, fichas, tableros y pasos del asistente de `prototipo-v1.0`. La tarea habitual debe poder terminarse desde Gestión. Las vistas auxiliares sirven para contrastar datos y realizar tareas específicas.
- Cada campo editable debe tener destino y lectura de vuelta. Si una edición todavía carece de soporte, mostrar el dato en lectura con una explicación breve. No ofrecer «Guardar» para descartar silenciosamente un cambio.
- Mantener el formulario y los valores cuando hay error. Señalar el campo afectado y cómo resolverlo. Por ejemplo, «El precio cambió mientras editabas. Revisá el valor actualizado antes de guardar». Evitar confirmaciones adicionales para cambios cotidianos.
- Derivar los estados que ya se conocen. Una reserva activa determina «Reservado». No pedir al usuario que sincronice dos estados. Mantener opcionales comprador y vencimiento de una reserva sin seña.
- Conservar las protecciones que evitan doble venta, sobrepago, exposición de documentos o alteración de movimientos confirmados. Resolverlas en los comandos y dar mensajes simples. Una regla nueva necesita un caso real y un resultado observable.
- No reintroducir seguimiento de interesados, listas de mercado, importación automática de Excel o SQLite ni una pantalla por tabla. El portal muestra ofertas vigentes y deriva a WhatsApp.

## 2. Estado frente al roadmap

| Etapa | Implementación comprobada en la rama | Trabajo para el piloto |
|---|---|---|
| 1 · Acceso y personas | Auth individual, invitación, recuperación, suspensión, fichas, roles de persona, baja y restauración. | Verificar alta rápida y completa, edición de una persona que sea cliente y taller, documento duplicado, relaciones y restauración sin pérdida. Matriz de empleados diferida. |
| 2 · Stock y mandatos | Ingresos, costos, reserva, retiro, reingreso, comisión, PDF privado. | C1 y C2. Corregir cambios ignorados, pérdida de identidad y titular, conflicto de precios y reintentos. |
| 3 · Portal | Catálogo anónimo por Supabase, anuncios y fotos, WhatsApp sin almacenar contactos. | Verificar foto y URL anterior al reservar, liberar, vencer y vender. Confirmar número comercial y derechos de medios antes de publicación. |
| 4 · Caja y cheques | Cuentas ARS, aperturas, ajustes, asientos opuestos, cheques propios y de terceros y conciliación. | Probar arqueo, cuentas vacías o con nombres similares, baja con formulario abierto, segundo operador y varios candidatos de conciliación. |
| 5 · Venta integrada | Venta mixta, comprador nuevo o existente, permuta, financiación, aplicaciones, cobros, liquidaciones, anulación simple. | C3 y C4. Completar detalle, reintentos, pagos directos al titular y confirmación móvil. |
| 6 · Taller, gastos y créditos | Trabajos por ingreso, varios pagos, gastos parciales, créditos, desembolsos y cargos. | Verificar ciclo de crédito, tipos omitidos, pagos posteriores e inmediatos y deuda por trabajo tras recargar. |
| 7 · Reportes y apertura | Inicio, Agenda, Finanzas, informes SQL y ensayo de recuperación local. | Conciliar períodos, vencidos y saldos. Probar restauración independiente y capacitar antes de operar. |

### Documentación que quedó desfasada

1. El [README](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/README.md) mezcla el producto con instrucciones históricas de SQLite. Mover el arranque histórico a una referencia separada y dejar al inicio la rama correcta, requisitos, primer administrador y rutas. El script `prototype:init` sigue en package.json. No usarlo en el producto.
2. El roadmap conserva una secuencia histórica de corte del portal. La implementación actual ya consulta Supabase. El endpoint anterior devuelve 410. Marcar como antecedentes lo ya sustituido.
3. La matriz de paridad menciona la base `04e0852` y pruebas limitadas del asistente. Hay pruebas posteriores de venta mixta, caja, anulación, informes y reintento. Registrar para cada caso si se probó por SQL, API, vista auxiliar o Gestión, con SHA y resultado. La existencia de una prueba no equivale a su ejecución exitosa.
4. La [guía de Supabase](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/README.md) y la [estrategia de pruebas](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/desarrollo/testing.md) describen parte de los recorridos iniciales. Diferenciar pruebas heredadas, esquemas parciales, migraciones completas y navegador. En C5 actualizar enlaces, fechas, soporte real y pendientes. Conservar el historial de decisiones.
5. El [modelo](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/arquitectura/modelo-de-datos.md) contiene permisos propuestos distintos de algunos códigos del SQL. Identificarlos como propuesta. No migrar permisos ni imponer roles para hacer coincidir textos.

## 3. Evidencia de partida y límites

| Verificación | Resultado observado |
|---|---|
| Node 24.24.0, npm ci, TypeScript estricto y build Next.js 16.5.3 | Instalación, chequeo y compilación correctos. npm informó 0 vulnerabilidades conocidas y bloqueó el postinstall de esbuild. El build funcionó. No habilitar scripts globalmente por esa advertencia. |
| `npm test` | 45 de 46. El fallo local fue una coincidencia con el SVG, detallada en C0. Hay pruebas históricas de SQLite. [Comercio](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/tests/commerce.test.ts) omite Storage y corta después de la migración de informes. |
| Playwright y HTTP | 4 de 4 casos de portal en Chrome, con catálogo simulado. Sin variables de Supabase, las páginas abren, `/api/gestion` devuelve 410, `/api/panel` 401 y `/api/catalogo` 503. No reaparecen datos de demo. |
| PostgreSQL embebido PGlite | Aplicadas las 27 migraciones, con Auth y Storage simulados. 24 tablas de negocio y 5 privadas con RLS habilitado. 29 funciones en api y 58 privadas. Se verificaron importes, reintentos, errores transaccionales y reapertura de una copia en memoria. |
| GitHub Actions | [Ejecución 12 · e892237](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51159061695) completó Supabase local, tipos, build, concurrencia, navegador y recuperación. [13 · bfb446e](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51159764091) y [14 · 43da782](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51160161275) fallaron. En la 14 se detuvo el paso conjunto de chequeo y pruebas. Las fases siguientes se omitieron. |

En la PC de auditoría no se encontraron Docker Desktop, WSL instalado ni variables de Supabase del proyecto. No se ejecutó aquí la suite completa con Auth y Storage reales. Se desconocen despliegue, rama efectiva de Vercel y datos remotos. No asumir que hay registros afectados en producción. Ninguna prueba de este documento requiere credenciales productivas.

**Cómo reproducir los casos de base.** Tomar el arranque de [portal.test.ts](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/tests/portal.test.ts), que crea Auth y Storage sintéticos y aplica los SQL ordenados de `supabase/migrations`. Usar una base nueva por escenario, un usuario sintético habilitado con las capacidades vigentes y los comandos de [commerce.test.ts](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/tests/commerce.test.ts). Para las comprobaciones internas leer como propietario de la base de prueba y volver al usuario de prueba antes del siguiente comando. Preferir aserciones sobre valores almacenados y recargados. Una respuesta 200 o un aviso verde no bastan.

**Lectura de incidencias.** «Reproducido» significa observado con datos sintéticos en el nivel indicado. «Código» identifica un desajuste verificable por inspección que requiere prueba de interfaz. «Por probar» indica un riesgo abierto. P0 bloquea el uso con datos confiables, P1 requiere cierre o una limitación explícita para el piloto y P2 es mantenimiento. Las decisiones comerciales están separadas.

## 4. Incidencias y pruebas de aceptación

### C0 · Restablecer la validación

**QA-01 · P1 · Reproducido localmente.** En [dashboard.test.ts, línea 287](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/tests/dashboard.test.ts#L287) la búsqueda del cheque 999 se hace en todo el HTML. La coordenada `-2.999` del ícono Wrench en [Finanzas](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/FinanceDashboard.tsx) dispara la aserción. Al excluir SVG en una ejecución en memoria pasaron los siete casos del tablero. Comprobar texto visible del bloque correspondiente. Mantener el cheque 123, el gasto parcial de $100 y la ausencia del cheque incierto. Verificar que el test falla si se inserta «999» como texto. No borrar la aserción.

**QA-02 · P1 · Cobertura.** Agregar una prueba del producto que aplique todas las migraciones en orden, reutilizando la preparación existente. Separar en los resultados las pruebas de SQLite. Repetir los escenarios de venta y obligaciones sobre el esquema final. Mantener una prueba de fallo intermedio sin comprador, plan, pago, permuta ni asiento huérfano.

**Salida C0.** Suite local verde con la comprobación original preservada y CI completa en el SHA del push. Si una fase posterior falla, registrar esa falla por separado. La explicación del SVG proviene de la reproducción local.

### C1 · Proteger vehículos, tipos de ingreso y precios

**INV-01 · P0 · Reproducido en SQL.** Crear mediante `api.operar_stock('ingresar', clave, datos)` una unidad propia en preparación con patente FBC965, chasis TEST1234567891234, versión del modelo TEST LX, 100 km y costo 123456. Con su ID y versión de registro, editar mediante `api.unidad_panel` enviando los campos que conoce Gestión, con marca modificada y 220 km. Omitir chasis y versión del modelo. La operación confirmó y ambos quedaron en NULL.

El [adaptador](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/api/panel/route.ts#L551) omite esos datos y [operar_stock](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222140153_inventario_mandatos.sql#L225) reemplaza el contenido. Distinguir campo ausente, dato nuevo y borrado explícito permitido. Conservar lo no enviado en el servidor, sin depender de campos ocultos en el navegador. Diferenciar `version_modelo` de `version` de concurrencia. Probar también patente, color, foto, nota, versión de registro y edición desde Stock en sentido inverso. El campo que sí se cambia debe persistir.

**INV-02 · P0 · Reproducido en SQL.** En la misma edición se envió costo 233445 y permaneció 123456. El [editor](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx#L1103) ofrece costo y la edición SQL no lo actualiza. Para este piloto, si la corrección financiera no está definida, mostrar el costo inicial en lectura después del alta y rechazar un cambio explícito con explicación. Admitir ediciones ajenas al costo. No permitir correcciones silenciosas ni recalcular ventas anteriores. Probar también costo cero frente a campo vacío, pues el adaptador convierte solo importes positivos.

**INV-03 · P0 · Reproducido en SQL.** Crear un ingreso propio en preparación, abrir la edición y enviar el mismo ID con `tipo=mandato`, titular, fechas válidas, $1.000.000 acordados y 12 %. La respuesta devolvió versión 2 y la consulta mostró `tipo=propio` con cero mandatos. El [selector](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx#L670) permite elegir el tipo y [unidad_panel](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222180619_compatibilidad_panel.sql#L5) solo crea el mandato al ingresar. Impedir el falso éxito. Mientras no haya una conversión aprobada, dejar el tipo visible en lectura tras el alta y explicar cómo revisar una carga equivocada. No fabricar una salida y un reingreso automáticamente.

**PUB-01 · P0 · Reproducido en SQL con dos lecturas sucesivas.** Crear ingreso en preparación con precio 5000000 y guardar el contenido de la ficha A. En Publicaciones B usar `api.editar_publicacion('guardar', …)` para cambiar a 6200000. El anuncio queda en versión 2. Desde A enviar 500 km y el precio anterior con la versión del ingreso todavía válida. El anuncio terminó en versión 3 con precio 5000000. La [función](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222180619_compatibilidad_panel.sql#L18) toma la versión reciente del anuncio al guardar el formulario viejo.

Enviar solo cambios reales. Si no se toca el precio, preservar el último precio persistido. Si se editó, comparar la versión de publicación que vio el usuario y tratar el conflicto sin perder el borrador. Probar edición simultánea de descripción y precio, precio a consultar y una modificación de stock sin permiso de publicación. Repetir con dos sesiones reales. No sobrescribir por última escritura.

**PUB-02 · P1 · Reproducido en SQL.** Reenviar idéntico `api.unidad_panel` de un auto en preparación con precio 5000000, misma clave UUID y misma carga. El alta inicial funcionó y el reintento devolvió conflicto. Revisar cómo [guardar_unidad](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222180812_panel_personas_fotos.sql#L13) reconstruye la solicitud de publicación después de crearla. El reintento debe recuperar el mismo ingreso y anuncio sin nuevas versiones ni fotos. Una carga distinta con la misma clave debe fallar.

**Salida C1.** Pruebas automáticas de las cinco incidencias, recarga de ambas pantallas y evidencia con valor anterior, enviado y leído. Probar alta, edición desde otra sesión, reserva, liberación, retiro con motivo y reingreso. Conservar los costos del ingreso anterior.

### C2 · Completar mandatos, personas y archivos

**MAN-01 · P0 · Reproducido en SQL.** Dar de alta una unidad por mandato con titular ficticio, teléfono, `mandato.tax=20123456789`, `mandato.agreement=Referencia`, `mandato.note=Nota prueba`, comisión 12 % y vigencia que incluya hoy. El [formulario](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx#L1556) exige el documento definido en [business.ts](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/business.ts#L552). El alta en [SQL](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222180619_compatibilidad_panel.sql#L7) solo pasa nombre y teléfono al titular. Al consultar `personas.documento_fiscal` y `mandatos.referencia`, ambos eran NULL.

Mapear el documento al titular y el acuerdo textual a la referencia del mandato. Revisar el destino de la nota por separado. Si falta una definición, no ofrecer un campo que se descarta. Verificar la lectura en [panel](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222200000_panel_obligaciones.sql) y Personas. Un titular existente debe poder reutilizarse sin fusionar homónimos. Probar documento duplicado y reversión del alta completa si falla el mandato. Mantener el PDF independiente de la referencia escrita.

**MAN-02 · P1 · Código.** Para un mandato existente [el adaptador](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/api/panel/route.ts#L536) solo ofrece una rama específica si se adjunta PDF. Envía ID, versión y tamaño. Probar cambiar teléfono, referencia o condiciones con y sin archivo. Ningún cambio editable puede perderse detrás de un adjunto guardado. Permitir corregir datos descriptivos admitidos. Las condiciones que ya respaldan una venta deben conservar su historia. Probar comisión fija y porcentual, último día inclusivo en Buenos Aires, mandato vencido y cierre.

**ARC-01 · P1 · Código y prueba pendiente.** La [subida](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/api/panel/route.ts#L170) ocurre antes del comando SQL. Un fallo puede dejar objetos privados sin vínculo. El mismo PDF reenviado puede chocar con el objeto anterior. La foto trata ciertos duplicados según el texto del error. Simular corte tras subir y tras confirmar, reintentar con el mismo archivo, cambiar el archivo y cancelar. Verificar propiedad, vínculo, versión y contenido. Conservar acuerdos anteriores. No borrar objetos sin comprobar referencias y bajas restaurables. Probar PDF inválido o mayor de 700.000 bytes y foto inválida. Verificar descarga tras baja, restauración y reemplazo.

**PER-01 · P1 · Observación reproducida, impacto por probar.** Una persona con roles cliente y taller produce dos filas de distinto tipo con el mismo ID. [byId](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/business.ts#L352) indexa solo por ID. [persist](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx#L2044) también sustituye por ID. Comprobar que al editar una ficha siga figurando en ambos contextos y conserve roles, notas, teléfono y documento. Si hay colisión, identificar la fila por tipo e ID donde corresponda, manteniendo una sola persona. Los roles de persona son relaciones comerciales y no definen permisos de empleados.

**TRA-01 · P1 · Código.** [El editor](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx#L518) omite la lectura y presentación del historial de vehículos. [historial_panel](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222181831_historial_panel.sql) contempla cambios de vehículo y publicación, pero la respuesta de esa función no incluye autor. El retiro desde Gestión utiliza «Fuera de stock» como motivo fijo. Comprobar que el usuario autorizado pueda consultar fecha, cambio, responsable y motivo útil desde la ficha. Mantener datos personales y archivos fuera de registros técnicos. Distinguir un historial vacío de una consulta que falló.

**Salida C2.** Crear un mandato desde Gestión, recargar, consultar en Stock y Personas, reemplazar el PDF, descargarlo con sesión habilitada y comprobar que el portal no recibe datos privados. Registrar resultado del vendedor ficticio únicamente con las capacidades ya existentes.

### C3 · Corregir formularios incompletos y detalles de venta

**AGE-01 · P1 · Código.** [Gestión propone «Programado»](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx#L884) y [los estados](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/business.ts#L303) incluyen alternativas sin comando. [El adaptador](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/api/panel/route.ts#L429) tramita «Registrado» en altas o desde una fila programada. Diferenciar cuotas generadas por venta de la creación manual de vencimientos. Probar agendar, cargar, cobrar parcialmente, anular cuando proceda y recargar Agenda. Si una acción no tiene respaldo, retirarla del selector y corregir la ayuda. Programar nunca debe mover caja.

**CRE-01 · P1 · Reproducido en SQL.** El formulario de crédito contempla `category`. Al ejecutar [confirmar_panel](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222180619_compatibilidad_panel.sql#L105) con concepto «Financiera X», categoría «Capital de trabajo» e importe 10000, el crédito regresó con nombre, importe y fechas. La tabla carece de categoría y la selección se perdió. Acordar si el tipo tiene utilidad. Si no la tiene, quitar el campo. El comando además crea al acreedor a partir del concepto. Verificar que créditos repetidos no obliguen a duplicar personas y que la ficha de un crédito existente no prometa editar capital sin un comando. Probar desembolso parcial, cuota, cargo, pago parcial y cancelación.

**VEN-01 · P1 · Reproducido en lectura SQL.** Registrar anticipo con referencia CONTROL-123 y una permuta. La referencia existe en `negocio.pagos`, pero `api.panel()` no la devolvió ni entregó el vínculo `tradeCar` de la permuta. [El detalle de venta](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/Sales.tsx#L979) busca ese vínculo o una nota. Revisar la proyección y el adaptador. Mostrar la referencia y el vehículo recibido tras recargar, sin duplicar el ingreso ni tocar el importe. Cubrir permuta para el titular, donde puede no existir ingreso propio.

**UX-01 · P1 · Código.** Recorrer los campos de [business.ts](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/business.ts#L41) frente a [los comandos](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/api/panel/route.ts#L242) y las lecturas. Revisar también edición de planes, cargos, estado de cheque, alta rápida, asociación a trabajo y causa de reversión. La respuesta genérica «Esta operación todavía no está conectada a Supabase» no debe alcanzarse desde un control normal. No habilitar escritura libre sobre hechos financieros para eliminar ese mensaje.

**Salida C3.** Para cada formulario cambiado, registrar una fila con pantalla, campo, valor de prueba, comando, tabla o cálculo, lectura al reabrir y resultado. Verificar en 390 y 1280 px, teclado, volver sin perder contexto, cancelar sin cambios y errores sin vaciar el editor.

### C4 · Reintentos, dinero y conciliación

**FIN-01 · P1 · Código y cobertura parcial.** [usePanelCommand](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/usePanelCommand.ts) conserva la clave durante la vida del formulario. Cerrar o recargar pierde esa referencia. El flujo de reserva usa [otra solicitud](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx#L221) con clave nueva. Tras un comando exitoso el adaptador vuelve a leer y puede devolver 503 o 409 si falta la fila esperada. El cliente puede interpretar un resultado incierto como rechazo. Simular pérdida de respuesta después del commit, doble clic, pestaña recargada y dos operadores. Cubrir venta, pago, liquidación, reserva, anulación y adjuntos. Usar la misma clave y carga para el mismo intento. Resolver la incertidumbre consultando el resultado ya registrado antes de dar opción de repetir. No guardar documentos, importes ni secretos en el navegador.

**FIN-02 · P1 · Código.** SQL calcula en decimales y el panel convierte importes a Number en varios pasos. Seguir las [convenciones](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/desarrollo/convenciones.md) con cadenas decimales en los límites y centavos exactos para calcular. Probar 0,01, coma decimal, interés fijo y porcentual, redondeo, fin de mes, importe fuera de rango y cargos. Alinear vista previa, confirmación y lectura de informes.

**Prácticas mínimas para cerrar C4.** Ejecutar en datos independientes, desde Gestión cuando la acción esté disponible. Releer en una segunda sesión y contrastar con `/informes` y el libro. Conservar evidencia del rechazo esperado.

| Caso | Ejercicio y resultado que debe quedar |
|---|---|
| Venta mixta | $1.000.000 de base, efectivo $200.000, permuta $300.000 y 10 % sobre $500.000. Una venta por $1.050.000, caja +$200.000, un ingreso por permuta y cuotas de $183.333,34, $183.333,33 y $183.333,33. Repetir la misma clave conserva un solo resultado. Verificado en PGlite, incluso tras reabrir una copia. |
| Dos vendedores | Dos cierres sobre la misma unidad permiten un éxito. Una cuenta bancaria inválida o un fallo intermedio no deja cliente, permuta, venta, pago ni saldo parcial. Probar también dos reservas. |
| Cobranza | Cuota de $2.500, cobro $1.000, pendiente $1.500. Revertir el pago simple autorizado con motivo devuelve $2.500 pendientes y deja un asiento opuesto. Repetir no genera un segundo asiento. Verificar Agenda. |
| Mandato | Venta cobrada por $1.000.000 con 12 % de comisión deja $880.000 reservados. Liquidar $600.000 deja $280.000. Rechazar $280.001. Probar titular directo, imputación de comisión, banco y fondos de cheques sin acreditar. |
| Taller | Dos trabajos por $100.000 y $40.000, pagos de $30.000 y $20.000 al primero. Preparación $140.000 y deuda $90.000. Dos pagos simultáneos de $40.000 al primero solo permiten un éxito. |
| Gastos y crédito | Registrar gasto por $1.500 sin cambiar caja, pagar $500, rechazar $1.001 y completar $1.000. Mantener gasto original y pendiente cero. El desembolso de crédito afecta fondos, nunca ventas. |
| Cheques | Emisión, recepción, depósito o entrega sin acreditación automática. Conciliar contra asiento existente una sola vez. Probar banco equivocado y varios candidatos. No duplicar el movimiento ni permitir reversión directa si ya está vinculado. |
| Caja e informes | Apertura única de $500.000, ajuste y reversión. Probar mes, tres meses y año. Cambian flujos, permanecen saldos actuales. Separar ventas, ingresos comerciales, deuda, reserva y disponible. Verificar los seis meses de Inicio, vencidos, filtros y detalle. |
| Portal | Publicar con foto, reservar sin comprador, comprobar ocultamiento y acceso denegado a la foto anterior, liberar y vender. El enlace a WhatsApp contiene solo datos públicos. No enviar mensajes. |

En el ensayo ampliado de comercio se obtuvieron 9 movimientos, 9 acreditaciones, saldo $550.000, reservado $80.000 y disponible $470.000. Ese escenario liquidó $800.000. No mezclarlo con el ejercicio de $600.000 de la tabla. Reproducir con los datos de [commerce.test.ts](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/tests/commerce.test.ts) y todas las migraciones.

### C5 · Simplificar el código y entregar el piloto

**ARQ-01 · P2.** En la revisión auditada [page.tsx](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx) tiene 2.769 líneas y [route.ts](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/api/panel/route.ts) tiene 627. Separar por operaciones que cambian juntas. Mantener el [monolito modular](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/arquitectura/arquitectura-software.md), Next.js, TypeScript estricto, Zod, SDK de Supabase y SQL versionado.

1. Con pruebas verdes, extraer de la ruta el mapeo de vehículo y mandato a funciones pequeñas y tipadas. Usar el contrato existente de inventario donde encaje. Centralizar la distinción entre valor omitido, borrado y cambio. Probar la ida y la vuelta de cada campo.
2. Extraer el editor de vehículo y los campos compartidos de mandato. Mantener en la página navegación y coordinación. Conservar nombres, diseño, comportamiento de volver, foco y borradores. Después separar cobros o tesorería solo si hay duplicación demostrable.
3. Mantener una entrada HTTP con sesión, validación y traducción de errores comunes. Reducir el uso de campos genéricos y `as unknown as Store` por operación. Reutilizar los tipos generados y validar respuestas externas. Mantener transacciones en PostgreSQL. No introducir microservicios, ORM, buses de eventos, formularios universales ni bibliotecas extra para esta entrega.
4. Hacer la extracción mecánica en commits separados de los cambios funcionales. Comparar el mismo flujo antes y después. El criterio es que resulte sencillo seguir un dato desde su campo hasta su relectura. No fijar un objetivo arbitrario de líneas.

**REN-01 · P2 · Medición pendiente.** El panel agrupa filas de muchos módulos, lee archivos, cheques y cuentas, y vuelve a consultar tras guardar. Medir con uno y varios años de datos sintéticos el tiempo de apertura, bytes, consultas por guardado y latencia de actualización. Registrar volumen, equipo y percentiles. Eliminar primero lecturas repetidas comprobadas. Si hace falta paginar, conservar totales completos con agregados correctos. No inferir bajo rendimiento sin medir.

**Salida C5.** Documentación corregida, CI completa en el commit elegido y jornada simulada aprobada técnicamente. Entregar URL de pruebas si ya está provisionada, versión, pasos, diferencias conocidas y forma de volver atrás. No desplegar un ambiente nuevo sin destino confirmado. La aprobación técnica no autoriza la carga real.

## 5. Accesos diferidos y decisiones de negocio

**Decisión expresa de Facundo.** Posponer definición de puestos, alcance de permisos y matriz por empleado. No crear roles, redefinir políticas, ampliar concesiones ni encargar al equipo de desarrollo que invente el organigrama. Esto no bloquea C0–C5. Mantener Auth, controles actuales en servidor y SQL, RLS, aislamiento de documentos y pruebas existentes. Una regresión nueva que exponga datos sí debe corregirse.

**SEG-01 · Diferido.** [Stock](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222140153_inventario_mandatos.sql#L265) condiciona patente y nota interna a `stock.editar`. [Gestión](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/migrations/20261222200000_panel_obligaciones.sql#L26) las incluye con `stock.ver`. Diferencia observada en código. Cuando Yensen defina el alcance, uniformar las dos lecturas y comprobar ambas con el mismo usuario. Revisar costos, ajustes, anulaciones, exportaciones, restauración, administración de accesos, PDF e historial. Registrar también que algunos controles de alta quedan visibles por defecto en [access](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/gestion/page.tsx#L182). Verificar sesión vencida, suspensión y revocación con editor abierto. Mantener el alcance actual de cada autorización durante el trabajo de integridad.

**Negocio pendiente.** Yensen debe definir venta cobrada y sus reversiones, cheques rechazados o endosados y reapertura de deuda, adelantos al titular, deudas históricas, comprobantes, número de factura y alcance de facturación. No inventar movimientos para cuadrar saldos. Conservar la anulación simple vigente para pagos admitidos, con motivo, trazabilidad y contramovimiento. No generalizarla a anticipos, permutas, cheques, liquidaciones o ventas completas.

**Antes de producción.** Verificar rama efectiva en Vercel y proyectos Supabase separados. Confirmar HTTPS, correo transaccional, enlaces de invitación y recuperación, límites, MFA administrativo, política de contraseñas del destino y alertas sin datos sensibles. La pantalla pide 12 caracteres y la configuración local de Auth declara 6. Revisar [configuración local](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/config.jsonc) y [acción de clave](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/app/personas/clave/actions.ts). No extrapolar esos valores al remoto.

El [ensayo actual](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/tests/integration/recuperacion.ts) usa otra base del mismo clúster y otro bucket. Ensayar recuperación independiente de tablas, accesos, fotografías y contratos PDF. Comparar archivos, saldos y operaciones recientes. Acordar retención, pérdida admisible, tiempo máximo y responsable. [Supabase excluye del respaldo de PostgreSQL los objetos de Storage](https://supabase.com/docs/guides/platform/backups). Aplicar la [lista oficial de producción](https://supabase.com/docs/guides/deployment/going-into-prod). Completar la aceptación, capacitar y cargar saldos y stock aprobados una sola vez.

## 6. Ejecución, checkpoints de push y traspaso

### Inicio de cada sesión

Desde la raíz del repositorio, verificar rama y cambios. Si hay trabajo ajeno, preservarlo. Si la rama avanzó, revisar el diff, reproducir en el nuevo SHA y actualizar el registro antes de declarar vigente o resuelto un incidente.

```sh
git status --short --branch
git fetch origin
git log -1 --oneline
git diff --stat 43da782 HEAD
git branch -r --contains 43da782
```

Para empezar desde la base verificada y con árbol limpio, crear una sola rama de trabajo con `git switch -c codex/estabilizacion-gestion origin/codex/etapa-5-venta-integrada`. Si ya existe, continuar en ella. En una copia limpia usar Node 24 y `npm ci`. Ver [instalación](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/supabase/README.md) y [entornos](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/docs/infraestructura/entornos-y-despliegue.md). Mantener fuera de Git credenciales, documentos, datos personales y archivos locales.

### Rutina de cada checkpoint

1. Tomar un incidente. Escribir primero una prueba que falle por la causa observada. Aplicar el arreglo mínimo y probar éxito, rechazo, cancelación, recarga y segundo intento. Cuando corresponda, abrir dos sesiones y comparar los registros.
2. Para SQL agregar una migración nueva. Mantener las ya compartidas. Probar desde cero y actualizando una copia sintética previa. Regenerar tipos si cambia el contrato y sincronizar modelo, DBML, diagrama y pruebas si cambia el modelo. Conservar una transacción por comando financiero, bloqueos, clave de operación y auditoría.
3. Ejecutar las comprobaciones siguientes y revisar los archivos nuevos. Para cambios solo documentales, validar enlaces y coherencia en lugar de repetir la compilación.

```sh
npm run check
npm test
npm run build
git diff --check
git status --short
```

4. Usar el [workflow de validación](https://github.com/agustinmtto/dynamo-yensen-solution/blob/43da7825a03b98c4215c0e14db16b345b150ccdd/.github/workflows/validacion.yml) como referencia de integración. En local requiere Docker Linux, Supabase descartable, Auth, Storage, Mailpit y Chromium. Solo en esa instancia ejecutar en orden `npx tsx tests/integration/comercio.ts`, `npm run test:e2e` y `npx tsx tests/integration/recuperacion.ts`. El navegador deja datos que sirven al ensayo de recuperación. Si falta el entorno, anotar «no ejecutado» y esperar CI antes de cerrar. No resetear una base compartida.
5. Actualizar el progreso. Seleccionar archivos propios con `git add -- <rutas>`, revisar `git diff --cached --check` y `git diff --cached`, crear el commit y hacer push al finalizar el checkpoint. Primer push con `git push -u origin codex/estabilizacion-gestion` y los siguientes con `git push`. Usar PR en borrador contra la rama de producto acordada. No publicar directamente en main ni forzar el historial.
6. Comprobar el resultado de CI del SHA subido. Si falla, mantener el checkpoint abierto y corregir en la misma rama. Anotar el SHA y enlace de ejecución en la PR o en la siguiente entrada del registro. Cada push debe poder revisarse y revertirse por separado.

### Progreso inicial y mensajes sugeridos

- [ ] **C0** · QA-01 y QA-02 · `test: recuperar validación de Finanzas y cubrir el esquema completo`
- [ ] **C1** · INV-01 a INV-03, PUB-01 y PUB-02 · `fix: conservar identidad, costo y precio al editar stock`
- [ ] **C2** · MAN-01, MAN-02, ARC-01, PER-01 y TRA-01 · `fix: conservar titular, mandato, adjuntos e historial`
- [ ] **C3** · AGE-01, CRE-01, VEN-01 y UX-01 · `fix: alinear formularios y lecturas con las operaciones admitidas`
- [ ] **C4** · FIN-01 y FIN-02 · `test: verificar reintentos y conciliación de una jornada completa`
- [ ] **C5** · ARQ-01, REN-01 y documentación · `refactor: simplificar Gestión y documentar la versión de piloto`

El mensaje final de cada commit debe reflejar el cambio real. Si hace falta dividir un checkpoint grande, usar subentregas por incidente y hacer push de cada parte estable. No mezclar arreglos monetarios con reorganizaciones de archivos.

### Registro para continuar sin depender del chat

| Fecha | Paso y SHA | Estado y evidencia | Decisión o bloqueo | Próxima acción |
|---|---|---|---|---|
| 22/12/2026 | Base 43da782 | Auditoría realizada. 45/46 y portal 4/4. Incidencias sin corregir. | Roles diferidos por Facundo. | Reproducir QA-01 y comenzar C0. |
| AAAA-MM-DD | C… · SHA | Comando, resultado, enlace CI o PR | Decisión, motivo y responsable | Archivo y caso a retomar |

**Formato de evidencia por incidente.** ID, revisión, entorno, pantalla y ancho, datos ficticios iniciales, pasos, esperado, observado antes, observado tras recargar, consulta o prueba que lo demuestra, riesgos y recuperación. Diferenciar «no ejecutado», «falló» y «pasó». Conservar solo evidencias sin datos privados.

**Recuperación.** Para un cambio de aplicación volver al commit compatible anterior. Para datos, preparar una migración correctiva probada. No revertir a ciegas una migración que ya recibió escrituras. Si existieran datos previos, identificar posibles afectados con una consulta de solo lectura, distinguir vacíos legítimos y recuperar solo desde respaldo o fuente confiable con autorización y auditoría. El arreglo de código no reconstruye automáticamente chasis, documentos ni precios históricos.

**Fin del piloto técnico.** Cero incidencias P0 abiertas, cero falsos éxitos en los recorridos acordados, cada P1 resuelta o limitada de forma explícita y comprobada, balances conciliados, CI íntegra verde y evidencia en ambos tamaños. Registrar aparte cada decisión diferida. Antes de abrir al negocio sigue rigiendo el acta de producción.

## 7. Referencias de método para agentes

Este plan adapta la práctica de mantener objetivos verificables, progreso y decisiones en un documento que pueda retomarse entre sesiones de [OpenAI · Using PLANS.md](https://developers.openai.com/cookbook/articles/codex_exec_plans). Las instrucciones estables se conservan en [AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md). Las entregas acotadas, el historial de cambios y las evidencias directas de pruebas siguen las recomendaciones de [Anthropic · Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) y [Claude Code · Best practices](https://code.claude.com/docs/en/best-practices). Los checkpoints y prioridades son una propuesta específica para Yensen.

## Seguimiento de implementación

### C0 · Base 43da782, rama codex/estabilizacion-gestion

QA-01 reproducida localmente y en Actions 51160161275. El texto excluye atributos y una inyección visible de 999 dispara la aserción. QA-02 usa el mismo arranque que Portal, las 27 migraciones ordenadas y conteos tras la transferencia inválida. SQLite se identifica en el resultado. Node 22.16 local, npm ci, check, 46/46 y build correctos. Docker sin motor activo. Pendiente CI con Node 24 y Supabase descartable. Sigue C1, edición y reenvío de unidades. SEG-01 permanece diferida.

### C1 · Inventario y publicación

C0 cerrado en [5b87f5a, CI completa](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51193406807). C1 implementa INV-01/02/03 y PUB-01/02, conecta la descripción pública antes ignorada (PUB-03 P1) y adelanta MAN-01 para el alta. [Matriz y límites](campos-stock.md). En copia aislada pasaron check, 53/53 y build. Falta verificar Playwright en CI. Sigue C2, edición de mandato y recuperación de adjuntos.

### C2 · Mandatos, personas e historial

[C1 4c36f8e en curso](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51194406995). C2 implementa MAN-02, ARC-01, PER-01 y TRA-01. [Matriz, validaciones y recuperación](campos-mandatos.md). Reproducida mezcla de relaciones entre taller y cliente con igual UUID. Check, 56/56 y build en copia aislada tras corregirla. Se suman escenarios de navegador para CI. ARC-02 P1 abierto, una foto vinculada deja de verse al reservar. Sigue C3, crédito, Agenda y detalle comercial.

### C3 · Formularios comerciales

[C2 11fbdac en curso](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51194661186). AGE-01, CRE-01, VEN-01 y UX-01 según [matriz comercial](campos-comercio.md). AGE-02 P1 corregida, crédito duplicado en Agenda. Dos casos de SQLite fallaron al restringir el selector operativo. Se aisló la lista histórica en el adaptador antiguo. Pasaron 60/60 locales incluyendo el trabajo de fotos y jornada aún sin confirmar en Git. Falta CI de C1–C3 y compilación conjunta. Sigue FIN-01 y FIN-02.

### C4 parcial · Traspaso al siguiente agente

[C3 92acf58 en validación](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51194985350). ARC-02 implementada en 3b11647, [límite y prueba](fotos-stock.md). Check, 61/61 y build locales con 32 migraciones en la suite completa. FIN-01 usa un recibo por actor e intento, UUID y huella en sessionStorage. FIN-02 corrige medio centavo sobre 50 al 0,57 %, ver tests/precision.test.ts. Jornada independiente en tests/jornada.test.ts con apertura, reversión, cobranza, gasto y mandato por 600000. Falta completar la matriz financiera, verificar reintentos de todos los comandos y probar pérdida de respuestas en adjuntos, cambios de usuario y errores de Storage. No afirmar recuperación entre pestañas ni al cerrar el navegador.

1. Verificar git status, fetch y gh run list en codex/estabilizacion-gestion. Revisar CI de C1, C2, C3 y HEAD, incluidos tipos regenerados, integración, Playwright y recuperación. Corregir fallos con pruebas sin debilitar las aserciones. Docker local no respondió, usar CI descartable.
2. Terminar C4 y documentar las evidencias y límites del piloto según sección 4. SEG-01 diferida.
3. Ejecutar C5 con refactorizaciones separadas, medición REN-01, documentación, verificación de enlaces, CI y entrega. No desplegar ni usar datos reales. Solo C0 tiene cierre verificado al redactar esta entrada.

### 23/12/2026 · Reanudación en a3897ed

Fetch y árbol limpio. GitHub Actions confirmó el trabajo producto completo de [C1](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51194406995), [C2](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51194661186), [C3](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51194985350) y [a3897ed](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51195219682). En este último pasan tipos, migraciones, integración, Chromium y recuperación. panel-mandatos y gestion cubren relectura multirrol, retiro y crédito parcial en 390 y 1280. comercio comprueba sustitución y descarga privada de PDF y detalle de venta mixta. El motor local volvió a responder. Se reserva un proyecto separado para los nuevos casos.

### C4 · Reintentos y jornada

FIN-01 separa los intentos por operador, comprueba el cambio de sesión al enviar y conserva el bloqueo de duplicados confirmados hasta revisar los recibos. [Prueba de transporte](../../tests/retry.test.ts) con doble envío, error 503, corte después del commit, reapertura y ocho tipos de comando. [Navegador](../../tests/e2e/panel-mandatos.spec.ts) añade corte del PDF y descarga. El almacenamiento de sesión sigue limitado a esta pestaña, UUID y huella. Si se pierde la pestaña, cotejar el historial antes de repetir. La revisión explícita habilita operaciones nuevas de igual contenido.

FIN-02 reproduce un importe fuera del rango de centavos distinguibles en Number. Gestión rechaza importes desde 2^46 ARS y envía decimales en texto. Los totales del panel siguen usando la representación numérica del prototipo. Para cifras que excedan el rango, usar el informe SQL en texto.

Node 22.14 falló en seis casos de SQLite por isTransaction. En 22.22.3 pasaron 63/63 con concurrencia limitada a dos, check y build del primer ajuste. PostgreSQL local descartable confirmó con dos operadores un solo éxito en reserva, venta, liquidación, pago de 40000 sobre trabajo con 50000 pendientes y anulación. PGlite verificó además el cheque pendiente de mandato, dos movimientos candidatos, banco incorrecto, una acreditación y liquidación bancaria. Los ensayos por 600000 y 800000 siguen separados. Falta CI de esta revisión.

### REN-01 · Medición y reducción de lecturas

[Ensayo reproducible](../../tests/integration/rendimiento.ts) con npx tsx tests/integration/rendimiento.ts, PGlite, Node 22.22.3, i7-1165G7 y 8 GiB en Windows con Docker activo. Un gasto cada tres días, 120 y 360 gastos, una y dos personas, sin cheques. Dos calentamientos y 20 muestras por serie. Milisegundos p50/p95 y bytes de JSON de las respuestas SQL usadas para actualizar. Mide el recorrido de RPC local y serialización. Quedan fuera Auth, HTTP, render y Storage real.

| Años | Apertura, 3 RPC | Guardar contacto y releer antes, 8 RPC | Guardar y actualizar después, 6 RPC |
|---|---|---|---|
| 1 | 24,0/43,8 · 27425 B | 89,3/174,7 · 54291 B | 111,6/301,0 · 27429 B |
| 3 | 40,0/53,4 · 80107 B | 111,4/256,7 · 159655 B | 110,0/326,0 · 80111 B |

El editor general pedía GET al terminar un POST que ya devolvía todas las filas. Ahora instala esa respuesta con cuentas, permisos y acreedores. Baja el volumen y se evita que una recarga tardía sustituya cambios posteriores. No se demostró mejora consistente de latencia. No se paginó ni se recortaron totales. Las rutas con cheques agregan cheques_panel y las que validan cuentas también leen listar_caja.

[Matriz financiera y controles auxiliares](campos-finanzas.md). Check correcto. En Edge, el build anterior a a83e318 rechazó el cambio de estado de dos cheques por comparar 2500.00 con 2500 como texto. El commit ya compara centavos. La instancia local se detuvo al fallar los servicios auxiliares. Se verifica el build corregido en Actions.

### ARQ-01 · Adaptador

[C4 a83e318 aprobado](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51214099389), incluidas las dos transiciones de cheques, cortes de PDF, cambio de sesión, integración y recuperación. [REN 08fc173](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51214746229) en validación. Extraído el [mapeo de inventario](../../app/api/panel/inventory.ts) con el tipo generado de unidad_panel. El contrato de alta completa de Stock normaliza ausencias a null y requiere otra forma de titular. No se aplica a un parche parcial de Gestión. [Prueba del adaptador](../../tests/inventory-mapping.test.ts), complementaria a la relectura SQL.

### ARQ-01 · Interfaz

[Adaptador 39469d1](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51215052064) en validación. La [página](../../app/gestion/page.tsx) coordina navegación, pila, permisos y guardado. El [editor](../../app/gestion/Editor.tsx) conserva estado, validación y alta rápida. [Vehículo y mandato](../../app/gestion/VehicleFields.tsx) agrupa tipo, fotos, vínculo, condiciones, retiro y PDF. Se mantienen controles, clases y orden. Sin cambios de CSS ni SQL. Comparar con la ejecución de C4 a ambos anchos.

### ARQ-01 · Lecturas y recorrido de alta

[Editor 2077818](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51215311858) en validación. El adaptador valida filas, relaciones, permisos, acreedores y resultado de la operación con Zod. Se elimina la conversión forzada de la respuesta completa a Store. Se añadió a panel-mandatos un alta desde Gestión con teclado, cancelación, relectura en segunda sesión de Stock y Personas y contraste con el catálogo anónimo a 390 y 1280. Check correcto, ejecución del caso pendiente de CI.

### FIN-02 · Cuotas exactas en el asistente

[REN 08fc173](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51214746229) y [adaptador 39469d1](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51215052064) aprobados. [Alta y validación c0da6ce](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51215610683) en ejecución. La vista previa y la confirmación mostraban un promedio. Ahora muestran los dos grupos en orden de vencimiento según el resto de centavos. Se prueba el caso mínimo de 0,01 y se impide una cuota de cero. Comercio vuelve atrás, confirma a 390 px, reenvía la misma solicitud y compara los tres importes ordenados después de recargar.

### ARC-01/02 · Storage y cambio de capacidades en pruebas

[Editor 2077818 aprobado](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51215311858), 20 casos de navegador. [Alta c0da6ce aprobada](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51215610683), 22 casos, restauración de 29 tablas y 5 objetos. [8c817a7](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51216107775) pasó check, 65/65 y build local. El primer build coincidió con la prueba roja de cuotas antes de implementar la función, se repitió completo. Se amplía el recorrido existente de revocación temporal del operador sintético para probar WebP inválido, rechazo real de Storage, recibo negativo y reintento tras recuperar acceso. También se comprueba que cambiar los bytes con la misma clave no cambie el vínculo.

### C5 · Candidata técnica de Gestión · 23/12/2026

[Guía de prueba, trazabilidad, límites y recuperación](piloto-gestion.md). Código de aplicación [8c817a7, CI completa](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51216107775). Node 24 en Actions y 22.22.3 local, check, 65/65 y build correctos. En Actions pasaron los tipos, los cinco conflictos previstos con dos operadores, 22 casos Chromium y recuperación de 29 tablas y 5 objetos. La venta mixta se confirmó en móvil tras volver atrás y repetir el mismo envío, con tres cuotas exactas. Se verificó el alta y cancelación del mandato a ambos anchos. [4a63e85](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51216740107) añade cobertura de Storage. Para el resultado de esa ampliación y la documentación consultar la ejecución del SHA final en [Actions de la rama](https://github.com/agustinmtto/dynamo-yensen-solution/actions/workflows/validacion.yml?query=branch%3Acodex%2Festabilizacion-gestion).

- [x] C0 y C1. Validación, identidad, precio, costo y tipo protegidos.
- [x] C2 y C3. Relectura de mandatos, documentos, personas, historial, crédito, Agenda, referencias y permuta.
- [x] C4. Jornada, reintentos y precisión. El recibo no se comparte entre dispositivos. Controlar el libro si se perdió la pestaña.
- [x] C5. Extracciones independientes, medición reproducible, matriz financiera, documentación y candidata. Sin cambio de esquema respecto de a3897ed.

No se hizo despliegue. La aceptación de Yensen, SEG-01, puestos, comprobantes, reversión de ventas cobradas y recuperación fuera del clúster continúan pendientes. La [matriz de equivalencia](../infraestructura/paridad-gestion.md) conserva las variantes manuales sin evidencia individual. El historial inicial de este documento se mantiene sin alterar.

## Pruebas funcionales posteriores a la estabilización

Revisión de las diez páginas de pruebas de los operadores. Rama independiente desde 775e200. Personas reúne identidades con roles, incluidas fichas sintéticas de prueba. Crear un titular o taller no lo convierte en comprador. Se conserva cada fila de auditoría y se agrupan en la ficha los cambios simultáneos del mismo autor.

Primera implementación de la revisión de Gestión, vencimiento opcional de mandatos, fotos internas, talleres, cuentas, cheques, créditos y gastos. Se incorporaron casos de navegador y se ajustaron aperturas para impedir sobregiros. Validación en curso sobre datos sintéticos.

Pruebas funcionales, segunda revisión. Pasaron 65 pruebas locales, TypeScript, build y concurrencia en PostgreSQL, incluida la competencia de dos pagos por una misma cuenta. La primera ejecución de navegador que llegó a Playwright completó 21 de 24 casos. Se corrigieron la identidad fiscal del titular sintético, la comprobación del egreso separado de la apertura y la presentación del error de saldo insuficiente. Se amplió el control de patente en la base y la prueba de cobro sin venta con reintento.

Al repetir la carrera con dos gastos distintos se reprodujo un interbloqueo intermitente. La clave foránea de cada pago tomaba un bloqueo compartido antes de solicitar la cuenta en exclusiva. El comando ahora bloquea la cuenta antes de insertar el pago. Se mantiene la prueba que exige un único éxito, rechazo por saldo insuficiente y saldo final de 20.

### Cierre de pruebas funcionales del 23 de diciembre de 2026

La [ejecución 51362270541](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51362270541) de la rama `codex/pruebas-funcionales-yensen` aprobó el código de `90a08b6`. Pasaron TypeScript, las 65 pruebas locales, la compilación, la verificación de tipos generados, la integración concurrente de PostgreSQL, las 24 pruebas E2E de Playwright en Chromium y la recuperación sobre Supabase descartable. La competencia de dos pagos devuelve `saldo_insuficiente` para el segundo y conserva los 20 de saldo.

- Las pruebas de [stock](../../tests/e2e/panel-stock.spec.ts), [mandatos](../../tests/e2e/panel-mandatos.spec.ts) y [ventas](../../tests/e2e/comercio.spec.ts) verifican la conservación de campos históricos, el alta sin vencimiento, la portada interna durante la reserva y la carga del precio de venta. El CUIL/CUIT del titular se valida con once dígitos.
- Las pruebas de [Gestión](../../tests/e2e/gestion.spec.ts) incluyen el taller creado con el arreglo, la navegación a un solo nivel, la cuenta renombrada, la corrección y el cobro de un cheque vencido sin venta, el débito de un cheque propio, la cuota de crédito y el gasto variable futuro pendiente.
- Para los cheques de terceros se muestra En cartera, Vencido o Cobrado. El vencimiento se deriva de la fecha argentina. En cheques propios se distingue el débito del cobro. Los cierres y asientos confirmados conservan su trazabilidad.
- La validación utilizó datos sintéticos. La [migración](../../supabase/migrations/20261224010000_pruebas_funcionales.sql) forma parte de la rama. No se aplicó en ambientes de negocio ni se modificó main. SEG-01 y el diseño de permisos de empleados continúan postergados.

### Gestión como única interfaz de negocio · 23/12/2026

- Se retiraron las páginas de Personas, Stock, Caja, Comercio, Pagos, Informes y Publicaciones. Se quitó el enlace a Informes para usuarios con permisos parciales. Se conservaron los formularios, la navegación interna y los pasos de Gestión. Las funciones exclusivas de las páginas retiradas, como la papelera y el manejo manual de anuncios, no se trasladaron al panel.
- El ingreso se realiza desde Gestión. Equipo y Contraseña se reservan para accesos. Continúan el catálogo público de lectura y la descarga privada de acuerdos. La acción de servidor incluida en la página de pagos se conservó en su propio archivo. Sin cambios de reglas, API, permisos ni base de datos.
- TypeScript, 65 pruebas locales y build aprobados. La [primera ejecución](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51365629183) verificó acceso, recuperación y 404 con y sin sesión. Se corrigió la recarga de datos de prueba de la venta mixta y se aisló la comprobación de WhatsApp de las fotos públicas que llegan con el HTML inicial. Ver [comercio](../../tests/e2e/comercio.spec.ts) y [rutas](../../tests/e2e/rutas.spec.ts).
