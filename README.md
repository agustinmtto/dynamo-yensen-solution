# Yensen Automotores · Dynamo IT

## Piloto técnico de Gestión

Rama `codex/estabilizacion-gestion`. Usar Node 24, npm y Docker con contenedores Linux. En una copia nueva ejecutar `npm ci`, preparar Supabase y el [primer administrador](supabase/README.md#primer-administrador-y-equipo), luego ejecutar `npm run dev`. Abrir [Gestión local](http://127.0.0.1:3120/gestion). Usar datos sintéticos. La aceptación y la apertura productiva siguen pendientes.

[Versión candidata y jornada](docs/desarrollo/piloto-gestion.md) · [Estabilización y evidencia](docs/desarrollo/estabilizacion-gestion.md) · [Referencia histórica de SQLite](docs/desarrollo/prototipo-historico.md)

[Control de equivalencia de Gestión y pendientes de producción](docs/infraestructura/paridad-gestion.md)

Para desarrollar el producto real, empezar por la [guía para agentes e ingeniería](AGENTS.md), el [roadmap](docs/arquitectura/roadmap.md) y el [registro de decisiones](docs/arquitectura/decisiones/README.md). El producto usa Supabase para Gestión y el catálogo.

## Acceso, personas, stock y caja

El [directorio de personas](http://127.0.0.1:3120/personas) y el [panel de equipo y permisos](http://127.0.0.1:3120/personas/equipo) funcionan con Supabase local. Seguir la [guía de instalación, primer administrador y pruebas de navegador](supabase/README.md). Las pantallas de [Stock y mandatos](http://127.0.0.1:3120/stock) y [Caja y cheques](http://127.0.0.1:3120/caja) también usan Supabase. Para registrar una apertura o un ajuste se requieren los permisos de lectura y ajuste de caja. La entrada para usuarios es [Gestión](http://127.0.0.1:3120/gestion), con la navegación, los tableros y el asistente de venta del prototipo. Las rutas técnicas siguientes todavía sirven para verificar comandos individuales. En `/comercio` se registran ventas, pagos y obligaciones. `/informes` muestra saldos, períodos y ventas por mes.

## Portal y WhatsApp

Publicar desde `/publicaciones` con stock disponible y permiso individual. El catálogo solo lee la oferta vigente. Las reservas la ocultan y las ventas retiran el anuncio. La consulta y la financiación abren WhatsApp. El portal no recopila contactos. Ver las [pruebas](docs/desarrollo/testing.md).
