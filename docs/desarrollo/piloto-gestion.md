# Yensen Automotores · Candidata de Gestión para pruebas

La [validación de producción](../infraestructura/definition-of-done-produccion.md) actualiza la evidencia para `codex/pruebas-funcionales-yensen`. La jornada inicial que sigue se conserva como antecedente.

**23/12/2026 · Rama `codex/estabilizacion-gestion`**. Código de aplicación [8c817a7](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51216107775), con 65 pruebas y 22 casos de navegador aprobados. La revisión [4a63e85](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51216740107) amplía la prueba de Storage sin cambiar la aplicación. Identificar la versión por el SHA de la rama que haya completado [Validación de Yensen](https://github.com/agustinmtto/dynamo-yensen-solution/actions/workflows/validacion.yml?query=branch%3Acodex%2Festabilizacion-gestion). El [registro](estabilizacion-gestion.md) conserva los enlaces de cada avance. El alcance es una jornada sintética. No se creó un despliegue, una etiqueta ni un proyecto remoto.

## Preparación y recorrido

1. En una copia de la rama usar Node 24, npm, Docker Linux y `npm ci`. Configurar un proyecto de pruebas separado siguiendo [Supabase y primer administrador](../../supabase/README.md). No ejecutar el inicializador del prototipo. Para automatización usar exclusivamente el [flujo descartable](../../.github/workflows/validacion.yml).
2. Ejecutar `npm run build` y `npm start`. Abrir [Gestión local](http://127.0.0.1:3120/gestion). Para el ensayo visual usar anchos de 390 y 1280 px. Abrir una segunda sesión autorizada para contrastar los registros. Usar solo Gestión para operar y comprobar resultados en ambas sesiones.
3. Hacer los ejercicios siguientes con unidades y cuentas independientes. Después de cada comando recargar, verificar la ficha y contrastar con el libro. No sumar resultados de escenarios independientes. Para reproducir la automatización completa ver [pruebas](testing.md).
4. Registrar diferencias, fecha y SHA con Yensen en la [guía de aceptación](../infraestructura/aceptacion-yensen.md). Una ejecución técnica no firma esa acta.

Anotar errores de uso o mensajes confusos, con su causa y corrección pendiente, en el [registro de incidencias de las pruebas](incidencias-pruebas-gestion.md), un párrafo por caso.

## Evidencia técnica por recorrido

Los resultados comunes corresponden a [a83e318](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51214099389) y se repitieron en [2077818](https://github.com/agustinmtto/dynamo-yensen-solution/actions/runs/51215311858) tras extraer los componentes. SQL usa PGlite con todas las migraciones salvo donde se indica PostgreSQL. El navegador usa Chromium y Supabase descartable.

| Ejercicio | Evidencia y resultado |
|---|---|
| Stock y precio | Gestión a ambos anchos más otra sesión. De 100 a 220 km, mantiene chasis, TEST LX, costo y precio ajeno de 6200000. Al intentar 6300000 tras otro cambio devuelve conflicto y conserva el borrador. |
| Personas y mandato | Gestión en ambos tamaños conserva roles al cambiar teléfono y nota, permite consultar retiro, autor y motivo. API y navegador verifican PDF anterior y nuevo, descarga privada y reintento. [Pruebas de mandato](../../tests/e2e/panel-mandatos.spec.ts). |
| Venta mixta | Gestión y SQL. Base 1000000, efectivo 200000, permuta 300000, interés 10 %. Venta 1050000, caja +200000, una permuta, plan 550000 y referencia CONTROL-123. En 8c817a7 se confirma a 390 px tras volver atrás, se repite la misma clave y se verifican 183333,34 y dos cuotas de 183333,33. El error de cuenta tras permuta revierte todo en SQL. |
| Dos operadores | [PostgreSQL](../../tests/integration/comercio.ts) confirma una sola reserva, venta, liquidación, aplicación de pago al taller y anulación por carrera. |
| Cobranza | Gestión cobra 1000 sobre 2500. [Jornada SQL](../../tests/jornada.test.ts) verifica saldo 1500, anulación repetida con mismo recibo, asiento opuesto y Agenda de nuevo en 2500. |
| Comisión y liquidación | Venta preparada por RPC, liquidación en Gestión. De 880000 reservados paga 600000 y rechaza 280001. SQL cubre imputación de comisión, permuta directa al titular y cheque pendiente antes de liquidar por banco. |
| Taller | Gestión registra 100000 y 40000, paga 30000 y 20000 al primero. Preparación 140000, deuda 90000. Dos pagos de 40000 compiten por 50000 pendientes en PostgreSQL. |
| Gastos y crédito | Gestión registra 1500 sin caja, paga 500, rechaza 1001 y completa 1000. Crédito 10000, desembolso 3000, pago 500 y cuota de 9500 en Agenda a ambos anchos. SQL comprueba cargo, cancelación y reutilización del acreedor. |
| Cheques | Gestión deposita y entrega sin acreditación automática. SQL exige elegir entre dos asientos, rechaza otro banco, conserva un vínculo y bloquea la reversión directa. |
| Caja e informes | Apertura única 500000 en Gestión, ajuste y reversión en SQL. Gestión e informes coinciden en mes, trimestre móvil y año, saldos actuales y seis meses de Inicio. El [caso ampliado](../../tests/commerce.test.ts) liquida 800000, con 9 movimientos, 9 acreditaciones, saldo 550000, reserva 80000 y disponible 470000. |
| Portal | Publicaciones y API anónima. Foto 200 al publicar, 404 al reservar sin comprador, 200 al liberar y 404 al vender. WhatsApp se comprueba con catálogo simulado sin enviar mensajes. |

## Trazabilidad y límites

Consultar [vehículos](campos-stock.md), [personas y mandatos](campos-mandatos.md), [fotos](fotos-stock.md), [ventas y créditos](campos-comercio.md) y [finanzas](campos-finanzas.md). Los campos sin respaldo quedan fuera del formulario o en lectura. El tipo y costo inicial no admiten corrección en ficha. Agenda no crea cuotas libres. Los importes que el panel no puede transportar con precisión se rechazan. Para conciliación prevalecen los decimales de PostgreSQL.

Ante una respuesta perdida, mantener la pestaña y reintentar con los mismos datos. Si el recibo está confirmado, revisar el historial antes de marcarlo revisado. Tras cerrar la pestaña o cambiar de dispositivo cotejar la operación y el libro antes de iniciar otra. Los cortes de pago y acuerdo se ensayan en navegador. Otros cortes se simulan en el transporte común. Una carga interrumpida antes del vínculo puede dejar un objeto privado. No eliminarlo sin verificar referencias e historial.

**Recuperación.** La rama de pruebas incluye 40 migraciones hasta `20261225070000`. Ante una regresión detener las escrituras afectadas y usar únicamente un build probado con el esquema instalado. Verificar sesiones, recibos pendientes, saldos y adjuntos. No reiniciar bases operativas ni editar movimientos confirmados. El ensayo local restaura a otra base y otro bucket del mismo clúster. Falta el ensayo independiente antes de producción.

**Decisiones pendientes.** SEG-01 y permisos por empleado siguen diferidos. También quedan comprobantes, reversión de ventas cobradas, rechazos y endosos, número comercial, derechos de medios, capacitación y las seis aprobaciones del acta. No se habilita carga real.
