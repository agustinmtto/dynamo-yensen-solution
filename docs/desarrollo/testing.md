# Estrategia de pruebas

## Línea de base actual

Usar Node 24 para disponer de `DatabaseSync.isTransaction` en las pruebas de SQLite. Desde la raíz, ejecutar `npm ci` en una copia nueva, `npm run check` para tipos, `npm test` para la suite existente y `npm run build` para compilación de la aplicación. El prototipo utiliza `node:test` con `tsx` y SQLite en memoria para las reglas de negocio. Las pruebas automatizadas deben aislarse de la base local del operador.

## Cobertura objetivo

La [prueba integral de acceso](../../tests/e2e/acceso.spec.ts) se ejecuta con `npm run test:e2e` después del build en un entorno local vacío. Seguir los [requisitos de Supabase y Mailpit](../../supabase/README.md). No usar bases compartidas ni SMTP externo.

| Nivel | Qué demostrar | Ejemplos mínimos |
|---|---|---|
| Dominio | Cálculos deterministas con datos sintéticos | Interés sobre capital restante, distribución de centavos, comisión, pago al titular y calendario de fin de mes. |
| PostgreSQL | Migraciones desde vacío, restricciones, funciones, RLS y relaciones | FK inválida, dos reservas simultáneas, anulación, restauración en conflicto, reversión duplicada. |
| Integración | SDK y contratos reales con distintas identidades | Sin sesión, usuario suspendido, permiso revocado con sesión abierta, filtrado de columnas y acceso a PDF. |
| Navegador | Flujos completos con Playwright | Iniciar sesión, alta y baja de persona, reservar y liberar, venta mixta, contacto por WhatsApp sin enviar mensajes ni crear registros. |
| Operación | Recuperación y trazabilidad | Reponer datos y objetos en un entorno aislado, comparar saldos e identificar al responsable de una corrección. |

### Casos que deben impedir una regresión

1. Dos sesiones intentan vender el mismo ingreso. Solo una confirma. Forzar un fallo tras crear el plan y comprobar que la transacción fallida no deja comprador, pago ni permuta.
2. Repetir un cobro con la misma clave y contenido. Debe devolver la operación existente. Cambiar el importe con esa clave debe producir conflicto.
3. Trabajos de 100.000 y 40.000 ARS, pagos de 30.000 y 20.000 al primero. Preparación 140.000 y deuda 90.000. Dos pagos concurrentes de 40.000 sobre el primero solo permiten un éxito. Confirmar que otro ingreso del mismo vehículo mantiene costos separados.
4. Conciliar un cheque con un movimiento existente. Comprobar un solo vínculo de acreditación y un único efecto en el saldo. Revertir y comprobar el movimiento opuesto.
5. Dar de baja una ficha. Debe salir de listados, búsqueda y selección. Verificar papelera, restauración con clave ocupada y auditoría según la [matriz de acceso](../arquitectura/roadmap.md).
6. Probar el portal vacío y con un fallo de conexión. No deben aparecer vehículos ficticios en ninguno de los dos casos.

Incorporar Vitest por grupos de pruebas y mantener `npm test` como entrada de regresión. Al coexistir ejecutores, aislar patrones de descubrimiento y ejecutar ambos en CI. Retirar un caso anterior solo al cubrir su comportamiento o documentar el requisito eliminado. Añadir comandos de SQL y navegador al implementar esas suites. Mientras falten, declararlas pendientes en la revisión.

## Etapa 3 · Portal y WhatsApp

Con Node 24, ejecutar `npm run check`, `npm test` y `npm run build`. Para probar solo el portal, usar `npm run test:e2e -- portal.spec.ts` con Chromium instalado o seleccionar Edge con `$env:PLAYWRIGHT_CHANNEL="msedge"` en PowerShell. Este recorrido se puede repetir sin reiniciar Supabase. El puerto 3132 debe estar libre.

Las pruebas de navegador controlan las respuestas de `GET /api/catalogo` con datos sintéticos. Revisan el texto completo de los enlaces, el cambio de destacado, los favoritos, el catálogo vacío y la recuperación de un error. La navegación a WhatsApp se intercepta antes de salir del equipo. El formulario se prueba por separado con los manejadores reales de GET y POST en una base SQLite temporal. Se comprueba que un vehículo reservado deja de aparecer y que el POST responde con 409 sin guardar una consulta hasta que vuelva a estar disponible.

## Etapa 4 · Caja y cheques

Las [pruebas de tesorería](../../tests/treasury.test.ts) se ejecutan con `npm test`. PGlite aplica las migraciones de negocio con usuarios sintéticos. Se prueban los límites de los importes, una única apertura, reenvío con clave repetida, reversión, rechazo de una segunda reversión, baja y restauración, normalización de cheques, permisos y trazabilidad de los cambios.

La [prueba de concurrencia](../../tests/e2e/treasury.ts) forma parte del recorrido de acceso en Supabase local. Seguir la [guía del entorno descartable](../../supabase/README.md) y ejecutar `npm run test:e2e` después del build. Dos usuarios con sesiones distintas intentan revertir la apertura de ARS 1.000,75. Debe haber un éxito y un conflicto, dos asientos enlazados y saldo cero. Revocar el permiso de ajuste y comprobar la denegación con la sesión abierta. Al registrar y depositar un cheque de ARS 8.500,01 desde una pantalla móvil, el libro debe seguir teniendo dos asientos.
