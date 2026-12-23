# Supabase local · Producto y pruebas

La ruta [Personas](http://127.0.0.1:3120/personas) utiliza Auth y el esquema `api`. El portal lee `api.catalogo()` como anónimo. Aquí no se ejecuta `prototype:init` ni se importan Excel o SQLite.

## Instalación

1. Ejecutar Docker Desktop en modo Linux, `npm ci` y `npx supabase start` desde la raíz. Usar la CLI fijada en el proyecto. Para una instalación mínima sin Studio, usar `npx supabase start -x realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor`.
2. En una base local existente, comprobar el destino y ejecutar `npx supabase migration up`. Las migraciones crean los esquemas, el rol interno y los permisos individuales. El primer arranque no crea empleados, personas ni contraseñas.
3. Si falta `.env.local`, copiar `.env.example`. Obtener los valores locales con `npx supabase status` y completar `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY`. La última clave solo se usa en el servidor para administración de Auth y en el entorno de pruebas. Nunca agregarle el prefijo `NEXT_PUBLIC_` ni versionarla.
4. Ejecutar `npm run dev` y abrir `/personas`. La aplicación requiere una cuenta habilitada. Una conexión faltante o fallida nunca activa SQLite en esta ruta.

## Primer administrador y equipo

En desarrollo local usar identidades sintéticas. Para disponer de Studio si arrancó la instalación mínima, detener el proyecto con `npx supabase stop` y volver a iniciarlo sin excluir Studio. Abrir Studio desde la URL de estado. En Auth crear una cuenta con contraseña y correo confirmado. El registro abierto está deshabilitado.

En el editor SQL administrativo sustituir el UUID y nombre por los de esa identidad. El orden importa. **Solo el primer usuario vinculado obtiene todos los permisos.** La operación toma un bloqueo para impedir dos administradores iniciales simultáneos.

```sql
select privado.alta_usuario('<uuid de Auth>'::uuid, 'Responsable inicial');
```

## Operación del equipo

- Entrar a [Equipo y permisos](http://127.0.0.1:3120/personas/equipo) con `accesos.administrar`. Invitar por nombre y correo. La nueva cuenta comienza sin permisos. Si hay homónimos, verificar el identificador interno antes de modificar permisos.
- En desarrollo, abrir [Mailpit](http://127.0.0.1:54324) y seguir el enlace de invitación. Elegir una contraseña de al menos 12 caracteres e ingresar desde Personas. El enlace se consume al guardar, para que una vista previa del correo no lo invalide. Para recuperar una cuenta, usar «Olvidé mi contraseña». La respuesta es igual para correos registrados y desconocidos.
- Si se actualiza desde la configuración anterior, reiniciar el proyecto con `npx supabase stop` y `npx supabase start` para cargar Mailpit y las plantillas. Conservar los volúmenes. Verificar que la URL del sitio coincida con `http://127.0.0.1:3120`.
- Otorgar lectura para consultar y además edición para cargar o modificar personas. La baja requiere también `registros.dar_baja`. Restaurar requiere edición, papelera y restauración. La auditoría muestra los últimos diez eventos por ficha. Una edición concurrente de permisos obliga a revisar la lista actual.
- Suspender una cuenta exige motivo, revoca asignaciones, cierra sesiones y bloquea nuevos ingresos en Auth. Si falla el último paso, usar «Reintentar bloqueo en Auth». El bloqueo interno sigue activo. No se permite cambiar los permisos propios ni suspender la propia cuenta.
- La invitación y el alta interna ocurren en servicios distintos. Si se envió la invitación y falló la vinculación, verificar el UUID y el destinatario en Auth. El operador de base puede completar la vinculación mediante `privado.alta_usuario` tras comprobar que la identidad no está vinculada. El alta posterior al primer usuario nunca concede permisos automáticamente.

## Stock y mandatos

Abrir [Stock](http://127.0.0.1:3120/stock) con `stock.ver`. Conservar Storage activo y el bucket privado `mandatos`. En instalaciones anteriores asignar los permisos operativos desde Equipo a cada usuario según su tarea. El administrador no puede modificar sus propios permisos.

- Para cargar una unidad se requiere `stock.editar`. El costo en ARS es opcional y exclusivo del ingreso propio con `stock.ver_costos`. Retirar con motivo y reingresar desde Historial para conservar la misma ficha.
- Para un mandato, agregar `personas.ver` y `mandatos.gestionar`. Elegir una persona activa con rol titular. El último día es inclusivo en Buenos Aires. Una vez vencido, liberar cualquier reserva pendiente y cerrar el mandato con motivo.
- Con `stock.reservar` se puede reservar sin seña y liberar sin cambiar el estado base. Comprador y vencimiento son opcionales. Si se indica una fecha, debe quedar dentro del mandato.
- Para descargar se exige `mandatos.ver_documentos`. Para adjuntar también se requiere gestión de mandatos. Se admiten PDF de hasta 700 000 bytes. La baja lógica requiere permiso de baja y corta la descarga. Para restaurar se necesitan permisos de papelera y restauración.

## Caja y cheques

Abrir [Caja](http://127.0.0.1:3120/caja) desde Personas o Stock. En bases existentes, la migración registra los permisos sin otorgarlos automáticamente. Asignarlos desde Equipo con otra cuenta administradora. En una instalación nueva, el primer administrador recibe los permisos existentes al momento de su alta.

| Tarea | Permisos |
|---|---|
| Consultar saldos, libro y eventos | `caja.ver` |
| Crear cuentas, abrir saldo, ajustar, registrar movimientos bancarios y revertir | Lectura y `caja.ajustar` |
| Recibir, emitir, depositar, entregar y anular cheques en estado inicial | Lectura y `cheques.conciliar` |
| Dar de baja una cuenta sin saldo ni obligaciones | Lectura, ajuste y `registros.dar_baja` |
| Restaurar cuentas | Lectura, ajuste, `registros.ver_papelera` y `registros.restaurar` |

Usar importes positivos en ARS y elegir ingreso o egreso. Sin apertura, el saldo inicial es cero. Para corregir una carga, verificar el asiento y su referencia antes de revertir. Si se perdió la respuesta del servidor, consultar el libro antes de generar otra solicitud. Los cheques en cartera, emitidos, depositados o entregados no afectan el saldo por sí mismos.

## Validación integral del piloto

Para repetir la jornada completa seguir el [workflow](../.github/workflows/validacion.yml) y la [guía de pruebas](../docs/desarrollo/testing.md). Debe usarse una copia descartable con nombre Yensen_E2E seguido del sufijo de prueba, puerto API 55321 y variables de proceso de esa misma instancia. Comprobar el destino antes de crear identidades sintéticas. Las 32 migraciones llegan hasta fotos activas. Ejecutar en orden `npx tsx tests/integration/comercio.ts`, `npm run test:e2e` y `npx tsx tests/integration/recuperacion.ts` después del build. Conservar los archivos de prueba entre los dos últimos pasos. El ensayo de restauración comparte clúster.

## Verificación parcial de acceso

1. Ejecutar `npm run check`, `npm test` y `npm run build`. Las pruebas de personas aplican las cuatro primeras migraciones a PGlite con identidades simuladas.
2. Para la [prueba de navegador](../tests/e2e/acceso.spec.ts) usar un entorno local descartable, con Auth y Personas vacíos, Mailpit y las claves locales en `.env.local`. Requiere Docker, el proyecto local `Yensen_Software` y el puerto 3132 libre. Instalar Chromium con `npx playwright install chromium` o seleccionar Chrome instalado con `$env:PLAYWRIGHT_CHANNEL='chrome'` en PowerShell.
3. Ejecutar `npm run test:e2e`. Playwright inicia el servidor con la compilación existente, comprueba el destino de los enlaces y abre el mismo recorrido en el puerto aislado. Crea cuatro identidades sintéticas, una ficha y dos ingresos de la misma unidad. Adjunta un PDF sintético y ajusta las fechas del mandato de prueba para ensayar su vencimiento. La prueba agrega también una caja, una apertura, una reversión y un cheque de tercero. Deja esos datos para inspección y rechaza una base no vacía.
4. Solo en una base local descartable, `npx supabase db reset --no-seed` elimina los datos de prueba y reconstruye el esquema. Nunca usarlo para actualizar datos operativos.
5. Para regenerar tipos ejecutar `npx supabase gen types --schema api > src/server/database.types.ts` y `npx prettier --write src/server/database.types.ts`. Revisar el diff y ejecutar `npx supabase db advisors`.

## Antes de operar remotamente

Configurar el dominio HTTPS del sitio, el correo transaccional y las plantillas de [invitación](templates/invite.html) y [recuperación](templates/recovery.html). Mantener cerrado el registro público. Revisar límites de envío y protección contra abuso. El límite local está pensado para pruebas. Aplicar las migraciones y exponer únicamente `api`. Validar la compatibilidad de las políticas y la revocación de sesiones con la versión del proyecto destino. Definir con Yensen los permisos reales y ensayar la recuperación antes de habilitar usuarios.

## Ventas, obligaciones e informes

Aplicar las migraciones con `npx supabase migration up` en local. Los usuarios existentes no reciben permisos nuevos en forma automática. En Equipo habilitar `comercio.ver` para consultar ventas y obligaciones. Para ventas se necesitan además `ventas.registrar`, `stock.ver`, `personas.ver` y `caja.ver`. Crear comprador requiere `personas.editar`. Recibir una permuta propia requiere `stock.editar` y `stock.ver_costos`.

Asignar por separado `planes.cobrar`, `mandatos.liquidar`, `obligaciones.registrar`, `obligaciones.pagar`, `cheques.conciliar` y `finanzas.ver`. Registrar obligaciones requiere ver personas y, para el taller, stock. Los pagos y la conciliación requieren ver caja. Los informes exponen agregados financieros. No hay escritura de tablas por el navegador.

La [migración financiera](migrations/20261222172850_ventas_cobros_obligaciones.sql) comparte una transacción por comando, incluido el alta de comprador o ingreso por permuta. La [consulta de informes](migrations/20261222173716_informes_finanzas.sql) no almacena saldos. Ante un error de red, consultar el historial y reutilizar la misma clave y carga útil para un reintento técnico. No compensar una acreditación con un ajuste manual.

## Anuncios

Habilitar `stock.ver` y `publicaciones.editar` para crear borradores, subir fotos y publicar desde [Anuncios](../app/publicaciones/page.tsx). Bajas y restauraciones de fotos requieren además los permisos de registros. El bucket privado `anuncios` sirve WebP solo mientras la oferta siga visible. Las subidas fallidas después de almacenar el objeto pueden dejar archivos sin referencia. No son públicos. Comparar rutas con `negocio.fotos_publicacion` antes de cualquier limpieza y preservar las bajas recuperables.
