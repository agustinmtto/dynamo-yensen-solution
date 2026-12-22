# Registro de decisiones de arquitectura

Vigencia inicial del diseño v0.2. **Acordada** indica una definición de producto. **Adoptada** indica una elección técnica para implementar. **Condicional** indica que hay que verificar la necesidad antes de introducirla. El estado de implementación se comprueba en el repositorio.

| ID y estado | Decisión | Motivo y consecuencia | Cuándo revisar |
|---|---|---|---|
| ADR-001 · Acordada | Una empresa, una sede, carga manual desde cero, ARS. | Elimina importación de históricos, aislamiento entre empresas y tipos de cambio. Las aperturas deben ser explícitas. | Nuevas sedes, monedas o deuda previa. |
| ADR-002 · Acordada | 29 tablas propias, contacto por WhatsApp, sin listas de mercado ni seguimiento interno. | El portal es de lectura. No crear interesados al abrir WhatsApp. | Nuevo requisito comercial aprobado. |
| ADR-003 · Adoptada | Monolito modular con App Router en `app/` y módulos nuevos en `src/modules/`. | Permite migrar por flujo y confirmar ventas en una misma base. Los microservicios exigirían coordinación distribuida. | Necesidad medida de despliegue o escalado independiente. |
| ADR-004 · Adoptada | SDK de Supabase, SQL versionado y tipos generados. Posponer ORM. | Una sola definición de restricciones, políticas y funciones. Exige probar consultas y regenerar contratos al cambiar el esquema. | Duplicación de acceso demostrable que justifique otro nivel de abstracción. |
| ADR-005 · Acordada | Permisos directos por usuario y baja lógica. | La asignación cambia sin redefinir puestos. Conservar autoría, comprobar vigencia en cada operación y auditar restauraciones. | Administración de permisos a gran escala. |
| ADR-006 · Adoptada | Separar vehículo, ingreso y anuncio. | El mismo vehículo puede volver con costos y acuerdos distintos. La publicación depende de la disponibilidad efectiva. | Cambios en la operación de stock. |
| ADR-007 · Acordada | Cada trabajo pertenece a un ingreso y a un taller. Varios pagos por trabajo. | La deuda se calcula por trabajo. La acreditación vincula el pago al dinero efectivo. Evita contar un costo por cada pago. | Si se exige un pago único distribuido entre trabajos. |
| ADR-008 · Adoptada | Importes exactos, comandos idempotentes y reversión de movimientos confirmados. | Evita errores de redondeo y doble cobro por reintentos. Exige bloqueo, referencia al original y pruebas concurrentes. | Nuevos instrumentos o reglas de redondeo. |
| ADR-009 · Condicional | Zod para entradas, React Hook Form para formularios complejos y TanStack Query para estado remoto interactivo. | Mantener las pantallas simples con las herramientas del framework. Cada dependencia debe resolver una necesidad concreta. | Primera venta multimedio y listas con refresco coordinado. |
| ADR-010 · Adoptada | Conservar pruebas actuales y avanzar hacia Vitest, Playwright, pruebas SQL, GitHub Actions y Vercel. | Permite comparar cada flujo con el prototipo y ensayar despliegues sin datos reales. Requiere separar entornos. | Antes del primer despliegue y al evaluar costos de operación. |

Para cambiar una decisión, agregar una entrada con fecha, contexto, alternativas, consecuencias, responsable y decisión reemplazada. Conservar el historial y actualizar las guías, pruebas y diagramas afectados. Las preguntas abiertas de negocio están en el [roadmap](../roadmap.md).
