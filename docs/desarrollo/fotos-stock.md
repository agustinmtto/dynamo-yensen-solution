# ARC-02 · Fotos vinculadas sin portada pública

**P1 · C2 · Detectada en 4c36f8e.** Antes del ajuste una foto en preparación, reserva o pausa perdía su vista previa. La ficha podía dar la impresión de que faltaba la imagen y exigir otra carga al pasar de preparación a disponible.

La migración `20261223041000` añadió el conteo de fotos activas. La revisión `20261224010000` recupera además la misma portada en preparación, reserva y después de la venta para usuarios con stock.ver y publicaciones.editar. Solo incluye archivos activos del ingreso y vehículos sin baja.

La función `privado.archivos_panel` separa las portadas públicas y privadas. La política mostrar_foto y el [endpoint anónimo](../../app/api/catalogo/foto/%5Bid%5D/route.ts) exigen oferta vigente. La política portada_interna restringe la [lectura interna](../../app/api/panel/foto/%5Bid%5D/route.ts) a la sesión autorizada. Ambas rutas evitan la caché. La reserva retira la foto del portal sin pedir una nueva carga al liberarla.

## Evidencia

La [prueba de ciclo](../../tests/stock-cycle.test.ts) falló con el conteo ausente antes del ajuste y pasó con PGlite y Storage simulado tras la migración. Se comprobó el alta repetida en preparación con una sola foto, la publicación sin reenvío, el acceso sin permiso de editar anuncios, la reserva y liberación con la misma portada, el retiro y el reingreso sin heredar fotos. La comprobación de la interfaz en navegador y el ensayo con Auth y Storage reales se registran por separado en [estabilización](estabilizacion-gestion.md).

[Prueba de Storage en Gestión](../../tests/e2e/gestion.spec.ts) para WebP inválido, acceso revocado, reintento idéntico y contenido distinto con una misma clave. Verificar en el SHA de la candidata. [Comercio](../../tests/e2e/comercio.spec.ts) cubre lectura anónima antes y después de cada transición.
