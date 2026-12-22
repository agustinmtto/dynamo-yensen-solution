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
