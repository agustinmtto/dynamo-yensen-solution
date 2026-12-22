## C2 · Edición de mandatos, contactos y documentos

La evidencia SQL corresponde a [mandates.test.ts](../../tests/mandates.test.ts) con datos sintéticos, migraciones completas y Auth y Storage simulados. La columna «Relectura» indica qué se debe observar al volver a abrir. La navegación real y la descarga se contrastan en [comercio.spec.ts](../../tests/e2e/comercio.spec.ts). Los resultados de CI se anotan en el [registro de estabilización](estabilizacion-gestion.md).

| Módulo y formulario | Campo, tipo y requisito | Alta y edición | Destino | Relectura, validación y caso | Incidencia y evidencia |
|---|---|---|---|---|---|
| Gestión, cliente o taller | Nombre, texto obligatorio | guardar_persona y editar_contacto | personas.nombre | Se mantiene al cambiar solo notas. Control de versión | PER-01, SQL aprobado |
| Gestión, cliente o taller | Teléfono, texto opcional | Alta y cambio explícito | personas.telefono | Ambas filas conservan 111 y reflejan el cambio de titular a 222 | PER-01, SQL aprobado para conservación |
| Gestión, cliente o taller | Localidad, texto opcional | Alta y cambio explícito | personas.localidad | Se conserva si se omite. Cadena vacía borra | PER-01, implementado, falta caso específico |
| Gestión, cliente o taller | Documento fiscal, texto opcional | Alta y cambio explícito | personas.documento_fiscal | 20123456789 visible en ambos contextos. Once dígitos y unicidad vigente | PER-01, SQL aprobado |
| Gestión, cliente o taller | Observaciones, texto opcional | Alta y edición parcial | personas.notas | Inicial cambia a Cambio en cliente y taller, máximo 1000 caracteres | PER-01, SQL aprobado |
| Gestión, contacto | Roles de persona, conjunto obligatorio | Gestión crea uno. Personas administra los adicionales. Gestión conserva todos | roles_persona | Cliente y taller comparten ID. El mismo titular conserva su rol para el ingreso | PER-01, SQL aprobado. Falta reabrir ambos editores en navegador |
| Gestión, mandato | Teléfono, texto requerido en alta | Alta del titular y acuerdo_panel con versión del titular | personas.telefono | Rechaza versión vieja. Cambia a 222 junto al PDF y referencia en una sola transacción | MAN-02, SQL aprobado |
| Gestión, mandato | Referencia, texto opcional de hasta 250 caracteres | Alta y acuerdo_panel en mandato activo | mandatos.referencia | Contrato cambia a Revisado. Vaciar borra solo la referencia | MAN-02, SQL aprobado |
| Gestión, mandato | Identidad, fechas, comisión y precio, obligatorios en alta de titular nuevo | Lectura tras el alta. Identidad editable en Personas con autorización, estado derivado del cierre | personas, mandatos | Un mandato vigente hasta hoy acepta edición descriptiva y rechaza cambios financieros. Tras el retiro rechaza edición | MAN-02, SQL aprobado con comisión fija |
| Gestión, mandato | Nota del mandato | Sin campo propio. Se retiró el control que descartaba el texto | Sin destino | Usar nota interna del ingreso sin copiarla al acuerdo | MAN-01, limitación explícita |
| Gestión, acuerdo | PDF privado opcional | Alta y reemplazo por acuerdo_panel | Storage mandatos, documentos_mandato | Hasta 700000 bytes, propietario, tipo y tamaño. Reintentar la misma solicitud conserva un vínculo. Descargar versiones anteriores desde Stock | ARC-01, SQL aprobado con metadatos simulados. Reemplazo y reintento real sujetos a CI |
| Gestión, vehículo | Foto opcional | Alta o adición por unidad_panel | Storage anuncios, fotos_publicacion | WebP, hasta 1200000 bytes. El mismo contenido, usuario y solicitud dan una ruta estable | ARC-01, prueba de identificador. Falta corte real de red |
| Gestión, vehículo | Motivo de retiro, texto obligatorio | Solo retiro por operar_stock | auditoria.motivo | Devolución al titular, entre 1 y 300 caracteres | TRA-01, SQL aprobado |
| Gestión, historial | Fecha, cambio, responsable y motivo si corresponde, derivados | Registro automático | auditoria, usuarios | historial_panel devuelve responsable y motivo. Horario argentino. Error de lectura distinto de lista vacía | TRA-01, SQL aprobado para retiro |

### Recuperación de archivos

Una interrupción antes de confirmar el vínculo puede dejar un objeto sin referencia que no se publica ni se ofrece en la descarga del mandato. Reintentar con el mismo archivo y la misma solicitud. La subida es inmutable. La RPC comprueba propietario y metadatos y controla la clave antes de vincular. Después de una confirmación, verificar el vínculo en la ficha y en Stock antes de iniciar otra carga. Cancelar una operación abandonada no elimina objetos automáticamente. La limpieza requiere revisión de referencias, incluidas bajas restaurables, y una política de retención acordada. El control de formato PDF valida cabecera y fin de archivo. No analiza su contenido ni comprueba firmas.
