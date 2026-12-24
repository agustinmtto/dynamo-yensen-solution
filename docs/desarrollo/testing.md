# Estrategia de pruebas

## Validación del piloto · 23/12/2026

La [validación automática](../../.github/workflows/validacion.yml) usa Node 24 y un Supabase descartable. El orden es chequeo y suite local, instalación de Chromium, arranque aislado, comparación de tipos, build, concurrencia PostgreSQL, Playwright y recuperación. El [registro](estabilizacion-gestion.md) vincula cada resultado al SHA.

- SQLite en memoria comprueba reglas heredadas. Un rechazo posterior al inicio revierte la transacción también en Node 22.14. El producto usa PostgreSQL.
- PGlite por etapa incluye las cuatro migraciones iniciales en Personas. Inventario y Tesorería acotan su esquema y omiten documentos privados.
- [Arranque completo](../../tests/migrate.ts) aplica las migraciones SQL en orden con Auth y Storage simulados. Lo usan Comercio, Jornada, Portal, mandatos y regresiones del panel. [Reintentos](../../tests/retry.test.ts) simula el transporte. El [ensayo REN-01](../../tests/integration/rendimiento.ts) se ejecuta aparte.
- Playwright usa Auth, Storage y Mailpit locales en el proyecto descartable. Portal aislado con catálogo simulado cubre WhatsApp. Comercio contrasta fotos y datos reales del stack sintético. La recuperación compara base restaurada y archivos en otro bucket del mismo clúster.

## Repetir la validación de producción

Usar la [secuencia de CI](../../.github/workflows/validacion.yml) en una copia de trabajo aislada. El [informe de la candidata](../infraestructura/definition-of-done-produccion.md) incluye versiones, evidencia y límites.

1. Para ensayar la actualización, preparar el proyecto descartable con las migraciones hasta `20261224010000`. Confirmar el nombre `Yensen_E2E_<sufijo>`, la API 55321, PostgreSQL 55322 y las 33 versiones instaladas. Añadir las siete migraciones restantes en esa copia y ejecutar `npx supabase migration up`. Verificar las 40 versiones y los tipos de `api`. Para el arranque limpio, crear un proyecto descartable vacío con toda la serie.
2. Ejecutar los chequeos, la compilación y `npx tsx tests/integration/comercio.ts`. La prueba crea una base temporal sin alterar los usuarios del proyecto. Deben comprobarse ocho conflictos esperados y los saldos finales.
3. Ejecutar `npm run test:e2e` con un solo trabajador. Acceso requiere Auth y Personas vacíos. El resto de los recorridos genera sus propias referencias. Mantener los objetos sintéticos de fotos y acuerdos para la recuperación. La prueba de mandatos acorta únicamente la vigencia de su propia fila para simular el paso del tiempo.
4. Sin escrituras concurrentes, ejecutar `npx tsx tests/integration/recuperacion.ts`. Comprobar las 29 tablas, los privilegios, el catálogo y la igualdad de archivos. El ensayo retira su copia temporal de archivos, base y volcado. El número de objetos depende de los recorridos realizados.

## Línea de base actual

Usar Node 24 para coincidir con integración continua. Desde la raíz, ejecutar `npm ci` en una copia nueva, `npm run check` para tipos, `npm test` para la suite existente y `npm run build` para compilación de la aplicación. El prototipo utiliza `node:test` con `tsx` y SQLite en memoria para las reglas de negocio. Las pruebas automatizadas deben aislarse de la base local del operador.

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

Las pruebas de navegador controlan las respuestas de `GET /api/catalogo` con datos sintéticos. Revisan el texto completo de los enlaces, el cambio de destacado, los favoritos, el catálogo vacío y la recuperación de un error. La navegación a WhatsApp se intercepta antes de salir del equipo. El [recorrido de venta](../../tests/e2e/comercio.spec.ts) verifica contra Supabase que el POST de contactos ya no exista, el catálogo excluya datos privados y el acceso por URL a la foto se revoque al reservar y vender.

## Etapa 4 · Caja y cheques

Las [pruebas de tesorería](../../tests/treasury.test.ts) se ejecutan con `npm test`. PGlite aplica las migraciones de negocio con usuarios sintéticos. Se prueban los límites de los importes, una única apertura, reenvío con clave repetida, reversión, rechazo de una segunda reversión, baja y restauración, normalización de cheques, permisos y trazabilidad de los cambios.

Todas las operaciones de navegador se prueban en `/gestion`. La [prueba de acceso](../../tests/e2e/acceso.spec.ts) usa además `/personas/clave` y `/personas/equipo` para credenciales y permisos. El [control de rutas](../../tests/e2e/rutas.spec.ts) exige 404 para las páginas retiradas, con y sin sesión. El portal público se comprueba como catálogo de lectura. Las pruebas técnicas de API y concurrencia y la preparación de datos sintéticos se ejecutan en el [entorno descartable](../../supabase/README.md).

## Etapas 4 a 6 · Circuitos de Gestión

El [recorrido de Gestión](../../tests/e2e/gestion.spec.ts) utiliza el panel original, una sesión individual con permisos de prueba y datos sintéticos. Para ejecutarlo, preparar la instancia local descartable siguiendo el [flujo de validación](../../.github/workflows/validacion.yml), incluidas las variables de entorno del proceso y el build. Ejecutar `npm run test:e2e -- gestion.spec.ts` para repetir solo estos circuitos. Playwright y los ensayos PostgreSQL se detienen antes de operar si falta `YENSEN_TEST_STACK` (siete caracteres hexadecimales en minúscula) o si `SUPABASE_URL` difiere de `http://127.0.0.1:55321`. Exportar también las claves del proyecto descartable en el proceso. El recorrido general de acceso necesita una instancia vacía al inicio.

| Circuito | Preparación | Resultado que se debe comprobar |
|---|---|---|
| Caja, gasto y taller | Dos cuentas creadas por RPC. Vehículo y taller sintéticos. | Apertura única de 500.000. Un gasto de 1.500 se paga en dos partes. Rechazar 1.001 cuando quedan 1.000. Dos arreglos suman 140.000 y dos pagos reducen la deuda a 90.000. La caja termina en 448.500. |
| Cuotas y cheque de tercero | Venta financiada de 5.000 en dos cuotas creada por RPC. | El cobro cancela la primera cuota sin acreditar el banco hasta conciliar. Depositar conserva el saldo. Conciliar acredita 2.500. Cobrar 1.000 en efectivo de la segunda cuota deja 1.500 pendientes y un único ingreso vinculado al cobro. |
| Cheque propio y apertura | Banco y caja con saldo cero. | Abrir el banco con 1.200. Pagar el gasto con cheque conserva el saldo hasta debitarlo. El débito deja el banco en cero. Una apertura independiente en caja se revierte con motivo y conserva el asiento original. |

La prueba de [caja](../../tests/cash-accounts.test.ts) distingue cuentas con nombres similares mediante sus identificadores. La de [Finanzas](../../tests/finance-dashboard.test.ts) compara el gasto completo del período con el saldo pendiente tras pagos parciales. Revisar además la [matriz de equivalencia](../infraestructura/paridad-gestion.md) para las comprobaciones con permisos restringidos y las variantes sin cobertura.
