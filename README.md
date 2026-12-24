# Yensen Automotores · Dynamo IT

## Piloto técnico de Gestión

[Definition of Done de producción y decisiones pendientes](docs/infraestructura/definition-of-done-produccion.md)

Usar Node 24, npm y Docker con contenedores Linux. En una copia nueva ejecutar `npm ci`, preparar Supabase y el [primer administrador](supabase/README.md#primer-administrador-y-equipo), luego ejecutar `npm run dev`. Abrir [Gestión local](http://127.0.0.1:3120/gestion). Usar datos sintéticos. La aceptación y la apertura productiva siguen pendientes.

[Versión candidata y jornada](docs/desarrollo/piloto-gestion.md) · [Estabilización y evidencia](docs/desarrollo/estabilizacion-gestion.md) · [Referencia histórica de SQLite](docs/desarrollo/prototipo-historico.md)

[Control de equivalencia de Gestión y pendientes de producción](docs/infraestructura/paridad-gestion.md)

Para desarrollar el producto real, empezar por la [guía para agentes e ingeniería](AGENTS.md), el [roadmap](docs/arquitectura/roadmap.md) y el [registro de decisiones](docs/arquitectura/decisiones/README.md). El producto usa Supabase para Gestión y el catálogo.

## Gestión y acceso

Usar [Gestión](http://127.0.0.1:3120/gestion) para iniciar sesión, operar y probar todos los circuitos del negocio. Las únicas pantallas separadas de acceso son [contraseña](http://127.0.0.1:3120/personas/clave) y [equipo y permisos](http://127.0.0.1:3120/personas/equipo). Ver la [guía de instalación, primer administrador y pruebas de navegador](supabase/README.md).

## Portal y WhatsApp

Publicar desde Vehículos de Gestión con stock disponible y permiso individual. El catálogo solo lee la oferta vigente. Las reservas la ocultan y las ventas retiran el anuncio. La consulta y la financiación abren WhatsApp. El portal no recopila contactos. Ver las [pruebas](docs/desarrollo/testing.md).
