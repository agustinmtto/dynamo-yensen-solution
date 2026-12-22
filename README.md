# Yensen Automotores · Dynamo IT

[Control de equivalencia de Gestión y pendientes de producción](docs/infraestructura/paridad-gestion.md)

Para desarrollar el producto real, empezar por la [guía para agentes e ingeniería](AGENTS.md), el [roadmap](docs/arquitectura/roadmap.md) y el [registro de decisiones](docs/arquitectura/decisiones/README.md). El producto usa Supabase para Gestión y el catálogo.

## Acceso, personas, stock y caja

El [directorio de personas](http://127.0.0.1:3120/personas) y el [panel de equipo y permisos](http://127.0.0.1:3120/personas/equipo) funcionan con Supabase local. Seguir la [guía de instalación, primer administrador y pruebas de navegador](supabase/README.md). Las pantallas de [Stock y mandatos](http://127.0.0.1:3120/stock) y [Caja y cheques](http://127.0.0.1:3120/caja) también usan Supabase. Para registrar una apertura o un ajuste se requieren los permisos de lectura y ajuste de caja. La entrada para usuarios es [Gestión](http://127.0.0.1:3120/gestion), con la navegación, los tableros y el asistente de venta del prototipo. Las rutas técnicas siguientes todavía sirven para verificar comandos individuales. En `/comercio` se registran ventas, pagos y obligaciones. `/informes` muestra saldos, períodos y ventas por mes.

## Portal y WhatsApp

Publicar desde `/publicaciones` con stock disponible y permiso individual. El catálogo solo lee la oferta vigente. Las reservas la ocultan y las ventas retiran el anuncio. La consulta y la financiación abren WhatsApp. El portal no recopila contactos. Ver las [pruebas](docs/desarrollo/testing.md).

## Referencia histórica del prototipo

Las instrucciones restantes corresponden únicamente a la etiqueta `prototipo-v1.0` en una copia separada. No inicializar SQLite en el producto.

Node 22.16 o posterior con node:sqlite y npm. En una copia nueva ejecutar `npm ci` y `npm run prototype:init`. En Windows, iniciar con `npm run dev` y abrir el [portal](http://127.0.0.1:3120/) o [Gestión](http://127.0.0.1:3120/gestion). El servidor escucha en 127.0.0.1. El proyecto usa Next.js App Router, React y TypeScript.

La carpeta privada de este usuario está en `%LOCALAPPDATA%\YensenLocal`. Acceso.txt contiene la clave del panel. gestion.sqlite contiene los registros operativos y el historial de cambios. Estos archivos no están cifrados por la aplicación. Restringir el acceso al perfil de Windows. No distribuir la carpeta ni los libros con el sitio.

- [Inicio](http://127.0.0.1:3120/gestion#resumen) muestra las ventas de los últimos seis meses, el stock propio, los mandatos y las tareas comerciales. En [Finanzas](http://127.0.0.1:3120/gestion#finanzas) el período solo cambia los movimientos. Los saldos y vencimientos son actuales.
- [Agenda](http://127.0.0.1:3120/gestion#agenda) incluye fechas de seguimiento y vencimientos. Cargar los importes en positivo y elegir la operación. El sistema calcula el saldo según corresponda. En un arreglo se puede ingresar un costo total o cantidad y precio por unidad.
- El portal lee solo campos públicos de las unidades disponibles. El formulario local crea un contacto. WhatsApp abre el mensaje y el usuario decide si lo envía. Las listas internas no publican precios automáticamente. Los favoritos siguen en el navegador. Las versiones anteriores de la demo se ignoran.

## Carga y respaldo

El prototipo empieza con dos vehículos propios, un cliente y un taller ficticios. Los demás módulos arrancan vacíos. Para volver a este estado, detener el servidor y ejecutar `npm.cmd run prototype:init -- --reset`. El comando archiva una copia de la base previa en `%LOCALAPPDATA%\YensenLocal\archivo` antes de limpiarla. Mantiene la clave existente.

El script histórico `studio/import_business.py` permite estudiar los cuatro libros originales con Python y openpyxl. Con `--verify` relee los libros y valida sus sumas. Las importaciones que se guarden con ese script se escriben en la carpeta privada `archivo\importacion-excel`, fuera de la base del prototipo.

Para respaldar ediciones posteriores, detener el servidor, copiar gestion.sqlite a una ubicación privada con fecha y conservar los originales. Para recuperar, detener el servidor, guardar una copia del estado actual y restaurar la copia elegida en la misma ruta. Verificar la integridad y los movimientos más recientes antes de continuar.

## Verificación

- `npm test` comprueba las reglas de negocio con datos aislados.
- `npm run check` y `npm run build` verifican tipos y compilación. Para probar el resultado, detener el servidor de desarrollo y ejecutar `npm start`.
- `node_modules/.bin/tsx.cmd studio/qa/verify-import.ts` valida la carga histórica archivada en memoria. La prueba local `node studio/qa/business.cjs` comprueba el panel y el portal con el servidor iniciado y el stock inicial.

## Catálogo

El portal de demostración muestra los vehículos ficticios definidos en `app/prototype.ts`, con precios y especificaciones de ejemplo. Las publicaciones originales de `app/catalog.json` y sus imágenes quedan disponibles como material histórico para la futura migración.

## Portada y destacados

Solo aparecen el [Fiat Cronos](https://www.media.stellantis.com/ar-es/fiat/press/nuevo-fiat-cronos-el-auto-de-los-argentinos-presenta-su-rediseno-para-este-2025) y la [Fiat Titano](https://www.media.stellantis.com/ar-es/fiat/press/producida-en-argentina-la-nueva-pick-up-fiat-titano-desembarca-oficialmente-en-nuestro-mercado-con-una-propuesta-de-valor-superadora) mientras estén disponibles. Son videos de referencia de Fiat Argentina. Revisar derechos de uso antes de publicar.

Con FFmpeg y las bandas de TV en studio/cronos-tv.mp4 y studio/titano-tv.mp4, ejecutar `./studio/featured.ps1` para producir cinco planos, 205 cuadros a 25 fps y los pósteres para ambos modelos. El portal usa MP4 H.264 silenciosos de 800 × 450 y 1440 × 810. La portada respeta movimiento reducido y ahorro de datos. Las tarjetas reproducen los videos a pedido.

## Próxima etapa

La transición a producción está documentada en el [roadmap de ingeniería](docs/arquitectura/roadmap.md) y el [modelo de datos de Supabase](docs/arquitectura/modelo-de-datos.md). El diseño contempla una sede, permisos por usuario, carga manual desde cero y operaciones en ARS. Los comandos de esta página corresponden al prototipo local.

La gestión es local y tiene una sola clave. En Vercel la gestión SQLite está deshabilitada y se usa el catálogo de demostración. Antes de habilitar la operación remota, configurar relaciones, Auth, políticas por fila y permisos individuales, y probar la recuperación de los datos y archivos.
