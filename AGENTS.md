<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Yensen · Instrucciones para agentes de código

## Antes de modificar el proyecto

1. Revisar `git status --short` y los cambios locales relevantes. Conservar el trabajo previo. Respetar los bloques automáticos de Next.js de este archivo y leer la guía instalada aplicable antes de escribir código.
2. Identificar la etapa y el criterio de aceptación en el [roadmap](docs/arquitectura/roadmap.md). Distinguir el prototipo local del producto objetivo. Los archivos actuales y `package.json` indican lo implementado.
3. Leer el [modelo de datos](docs/arquitectura/modelo-de-datos.md) y las [decisiones de arquitectura](docs/arquitectura/decisiones/README.md) que afecten al cambio. Si el prototipo conserva una función descartada, seguir el alcance acordado para el producto.

## Reglas de producto

- Una empresa, una sede, permisos individuales, carga manual desde cero y operaciones en ARS. El portal solo lee anuncios públicos y deriva a WhatsApp. No crear seguimiento de interesados ni listas de precios de mercado.
- Distinguir vehículo físico, ingreso de stock y anuncio. Un reingreso conserva el historial y tiene sus propios costos.
- Cada trabajo pertenece a un ingreso y a un taller. Admitir varios pagos mediante `pagos.trabajo_id`. Sumar cada trabajo una sola vez para el costo de preparación. Restar pagos vigentes por trabajo para la deuda. Conservar `acreditaciones` para vincular pagos y movimientos efectivos.
- Aplicar baja lógica con autor, motivo y versión en registros editables. Anular o revertir operaciones confirmadas de forma trazable. Proteger el historial. Los ajustes financieros requieren una operación explícita.
- El diseño vigente contiene 29 tablas propias. Si cambia el modelo, actualizar juntos el documento, el [DBML](docs/arquitectura/modelo-de-datos.dbml), el [diagrama de clases](docs/arquitectura/diagrama-de-clases.mmd) y los casos de prueba.

## Guías según la tarea

| Tarea | Lectura y criterio |
|---|---|
| Módulos y dependencias | [Arquitectura](docs/arquitectura/arquitectura-software.md) y [stack](docs/arquitectura/stack-tecnologico.md). Usar TypeScript estricto, separar dominio, aplicación, persistencia e interfaz. Incorporar paquetes al necesitarlos. |
| Formularios, errores y datos | [Convenciones](docs/desarrollo/convenciones.md). Validar entradas, usar importes exactos y respuestas mínimas. |
| Sesiones, API, SQL y archivos | [Autenticación y permisos](docs/seguridad/autenticacion-y-permisos.md). Verificar permisos en servidor y PostgreSQL. Mantener credenciales privadas fuera del navegador. |
| Operaciones financieras | Una transacción por comando, bloqueo del registro padre, idempotencia, auditoría y prueba concurrente. No simular atomicidad con escrituras HTTP independientes. |
| Migraciones y despliegues | [Entornos y recuperación](docs/infraestructura/entornos-y-despliegue.md). Verificar destino, usar migraciones versionadas y datos sintéticos en pruebas. No ejecutar reinicios de la demo sobre datos operativos. |

## Antes de entregar

Aplicar el [flujo de trabajo](docs/desarrollo/flujo-de-trabajo.md) y la [estrategia de pruebas](docs/desarrollo/testing.md). Para cambios de aplicación ejecutar `npm run check`, `npm test` y `npm run build`. Para documentación validar enlaces y consistencia. Informar alcance, pruebas realizadas, limitaciones y decisiones pendientes. No afirmar que un servicio, permiso o migración funciona solo porque figura en el diseño.
