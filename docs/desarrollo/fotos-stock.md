# ARC-02 · Fotos vinculadas sin portada pública

**P1 · C2 · Detectada en 4c36f8e.** Antes del ajuste una foto en preparación, reserva o pausa perdía su vista previa. La ficha podía dar la impresión de que faltaba la imagen y exigir otra carga al pasar de preparación a disponible.

La migración `20261223041000` añade `photoCount` a cada vehículo con ingreso abierto en `api.panel()` para quienes ya pueden ver [Publicaciones](../../app/publicaciones/page.tsx), con `stock.ver` y `publicaciones.editar`. Cuenta las fotos activas de la publicación actual. Gestión muestra la cantidad y explica cuándo se verá la portada. Si la ficha ya tiene fotos se puede agregar otra de forma opcional. Se mantiene la revisión del anuncio para publicar.

La función `privado.archivos_panel` solo devuelve fotos unidas a `privado.oferta`. La política `mostrar_foto` y el [endpoint anónimo](../../app/api/catalogo/foto/%5Bid%5D/route.ts) también dependen de esa oferta. Una miniatura privada fuera de la oferta vigente requeriría extender la autorización de lectura en Storage. Se mantiene el alcance actual.

## Evidencia

La [prueba de ciclo](../../tests/stock-cycle.test.ts) falló con el conteo ausente antes del ajuste y pasó con PGlite y Storage simulado tras la migración. Se comprobó el alta repetida en preparación con una sola foto, la publicación sin reenvío, el acceso sin permiso de editar anuncios, la reserva y liberación con la misma portada, el retiro y el reingreso sin heredar fotos. La comprobación de la interfaz en navegador y el ensayo con Auth y Storage reales se registran por separado en [estabilización](estabilizacion-gestion.md).

[Prueba de Storage en Gestión](../../tests/e2e/gestion.spec.ts) para WebP inválido, acceso revocado, reintento idéntico y contenido distinto con una misma clave. Verificar en el SHA de la candidata. [Comercio](../../tests/e2e/comercio.spec.ts) cubre lectura anónima antes y después de cada transición.
