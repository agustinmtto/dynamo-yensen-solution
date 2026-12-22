# Stack tecnológico de Yensen

Estas decisiones orientan la implementación. La disponibilidad de cada paquete y comando se comprueba en [package.json](../../package.json) y el archivo de bloqueo. Esta guía no instala herramientas.

| Área | Selección | Cuándo usarla |
|---|---|---|
| Aplicación | Next.js App Router, React, TypeScript estricto, npm | Conservar la base existente. Mantener Node compatible con el prototipo mientras las pruebas usen SQLite. |
| Interfaz | CSS existente, componentes React y Lucide | Conservar la experiencia validada. Extraer componentes compartidos cuando haya usos concretos. |
| Persistencia | Supabase PostgreSQL, migraciones SQL, `@supabase/supabase-js` y `@supabase/ssr` | Incorporar en la primera entrega. Generar tipos desde el esquema y usar RPC para comandos atómicos. Sin ORM inicial. |
| Identidad y archivos | Supabase Auth y Storage | Sesión por usuario desde la primera entrega. Añadir archivos privados al implementar mandatos y fotos. |
| Entradas | Zod y React Hook Form | Zod en los límites de entrada. React Hook Form para formularios con múltiples líneas o validación cruzada, como ventas. |
| Datos remotos | Lecturas del servidor y TanStack Query cuando se necesite | Incorporar TanStack Query si una pantalla interactiva requiere refresco, paginación o invalidación coordinada. Evitar dos cachés para la misma lista. |
| Pruebas | `node:test` y `tsx` actuales, Vitest como destino, Playwright y pruebas SQL | Mantener la suite actual hasta demostrar equivalencia. Incorporar cada herramienta con su primera prueba y comando reproducible. |
| Entrega | GitHub Actions y Vercel | Automatizar verificaciones y vistas previas antes de publicar la aplicación conectada a Supabase. |

Fijar versiones compatibles al incorporar cada dependencia y entregar el cambio de `package-lock.json` junto con el código que la usa. Verificar las guías instaladas y las versiones vigentes al implementar. No instalar por anticipado todas las herramientas de esta tabla.

Ver [decisiones y motivos](./decisiones/README.md) y [arquitectura del software](./arquitectura-software.md).
