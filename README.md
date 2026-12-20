# Yensen Automotores · Dynamo IT

## Uso local

Node 22.16 o posterior con node:sqlite y npm. En una copia nueva ejecutar `npm ci`. En Windows, iniciar con `npm run dev` y abrir el [portal](http://127.0.0.1:3120/) o [Gestión](http://127.0.0.1:3120/gestion). El servidor escucha en 127.0.0.1. El proyecto usa Next.js App Router, React y TypeScript.

La carpeta privada de este usuario está en `%LOCALAPPDATA%\YensenLocal`. Acceso.txt contiene la clave del panel. gestion.sqlite contiene los registros, las celdas de origen, las huellas de los archivos y el historial de cambios. Estos archivos no están cifrados por la aplicación. Restringir el acceso al perfil de Windows. No distribuir la carpeta ni los libros con el sitio. El informe y el respaldo inicial reflejan el momento de la carga.

- [Inicio](http://127.0.0.1:3120/gestion#resumen) muestra las ventas de los últimos seis meses, el stock propio, los mandatos y las tareas comerciales. En [Finanzas](http://127.0.0.1:3120/gestion#finanzas) el período solo cambia los movimientos. Los saldos y vencimientos son actuales.
- [Agenda](http://127.0.0.1:3120/gestion#agenda) incluye fechas de seguimiento y vencimientos. El estado de los cheques requiere confirmación. Cargar los importes en positivo y elegir la operación. El sistema calcula el saldo según corresponda. En un arreglo se puede ingresar un costo total o cantidad y precio por unidad.
- El portal lee solo campos públicos de las unidades disponibles. El formulario local crea un contacto. WhatsApp abre el mensaje y el usuario decide si lo envía. Las listas internas no publican precios automáticamente. Los favoritos siguen en el navegador. Las versiones anteriores de la demo se ignoran.

## Carga y respaldo

La carga inicial de este equipo ya se hizo. El script `studio/import_business.py` usa Python y openpyxl y está adaptado a la estructura y las filas de los cuatro originales en Excels Del Negocio. Con `--verify` relee los libros y valida sumas sin cargar registros. La importación sin ese argumento se reserva para inicializar un entorno nuevo con estos mismos archivos y rechaza reemplazar una base existente. Revisar el mapeo antes de usar libros modificados.

Para respaldar ediciones posteriores, detener el servidor, copiar gestion.sqlite a una ubicación privada con fecha y conservar los originales. Para recuperar, detener el servidor, guardar una copia del estado actual y restaurar la copia elegida en la misma ruta. Verificar la integridad y los movimientos más recientes antes de continuar.

## Verificación

- `npm test` comprueba las reglas de negocio con datos aislados.
- `npm run check` y `npm run build` verifican tipos y compilación. Para probar el resultado, detener el servidor de desarrollo y ejecutar `npm start`.
- `node_modules/.bin/tsx.cmd studio/qa/verify-import.ts` valida la carga original en memoria. La prueba local `node studio/qa/business.cjs` comprueba el panel y el portal con el servidor iniciado y el stock inicial.

## Catálogo

Las 23 publicaciones de Catalogo Yensen se transcribieron en app/catalog.json. Cada src identifica las últimas cuatro cifras del archivo. Desde la raíz, ejecutar `node studio/catalog.mjs` para extraer 69 WebP en public/catalogo y una hoja de revisión en studio/catalog-proof.png. La primera imagen es la portada. Siena y Ranger tienen dos detalles de la única toma de cada publicación. Se conservaron los originales y los píxeles de las fotos sin regeneración.

Los precios no figuran. Solo Cronos y Titano indican 0 km. Para esos dos y la Daily no hay año. Las fichas arrancan visibles con disponibilidad sujeta a confirmación. Confirmar también financiación y vigencia antes de publicar. En Gestión, completar los datos de cada unidad o cambiar su estado.

## Portada y destacados

Solo aparecen el [Fiat Cronos](https://www.media.stellantis.com/ar-es/fiat/press/nuevo-fiat-cronos-el-auto-de-los-argentinos-presenta-su-rediseno-para-este-2025) y la [Fiat Titano](https://www.media.stellantis.com/ar-es/fiat/press/producida-en-argentina-la-nueva-pick-up-fiat-titano-desembarca-oficialmente-en-nuestro-mercado-con-una-propuesta-de-valor-superadora) mientras estén disponibles. Son videos de referencia de Fiat Argentina. Revisar derechos de uso antes de publicar. Las fichas usan las fotos de la concesionaria.

Con FFmpeg y las bandas de TV en studio/cronos-tv.mp4 y studio/titano-tv.mp4, ejecutar `./studio/featured.ps1` para producir cinco planos, 205 cuadros a 25 fps y los pósteres para ambos modelos. El portal usa MP4 H.264 silenciosos de 800 × 450 y 1440 × 810. La portada respeta movimiento reducido y ahorro de datos. Las tarjetas reproducen los videos a pedido.

## Próxima etapa

La gestión es local y tiene una sola clave. En Vercel la gestión SQLite está deshabilitada y se usa el catálogo estático. Antes de habilitar operación remota, migrar registros, relaciones, historial e imágenes a Supabase, configurar Auth, políticas por fila y permisos por rol, probar respaldos y cotejar los saldos. La [guía de reunión](docs/panorama.html) sirve para validar los circuitos sin introducir datos de prueba en la base.
