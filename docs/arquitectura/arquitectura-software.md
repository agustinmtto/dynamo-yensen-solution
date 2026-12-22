# Arquitectura del software

Yensen usa un monolito modular. Next.js entrega el portal y Gestión. PostgreSQL confirma las operaciones que cambian varias entidades. Un cambio en una pantalla no debería exigir reescribir reglas de negocio o consultas de otros módulos.

## Estructura objetivo

| Ruta | Responsabilidad |
|---|---|
| `app/` | Rutas actuales, páginas, layouts y adaptadores HTTP. Mantener una sola raíz de rutas durante la transición. |
| `src/modules/<modulo>/domain/` | Valores, estados y cálculos puros, sin React, HTTP ni SDK. |
| `src/modules/<modulo>/application/` | Casos de uso, validación del comando, capacidades exigidas y contrato de resultado. |
| `src/modules/<modulo>/infrastructure/` | Consultas, mapeo de filas y llamadas a funciones SQL de ese módulo. Solo servidor. |
| `src/modules/<modulo>/ui/` | Formularios y componentes del flujo. Reciben datos mínimos y muestran estados de carga, vacío, error y conflicto. |
| `src/server/` | Sesión, cliente Supabase por solicitud, tipos generados, autorización y traducción de errores comunes. |
| `src/shared/` | Valores reutilizados como dinero y fechas, utilidades sin dependencias de módulos y componentes comunes. |
| `supabase/migrations/`, `supabase/tests/` | Cambios versionados y pruebas de base de datos. |
| `tests/`, `tests/e2e/` | Regresión del prototipo, integración entre módulos y recorridos de navegador. |

Crear solo las carpetas necesarias al implementar el flujo. Mantener `app/` en la raíz evita mezclar una mudanza de rutas con el reemplazo de persistencia. Una eventual mudanza a `src/app/` debe ser un cambio independiente.

## Límites del dominio

| Módulo | Datos y operaciones que gobierna |
|---|---|
| `access` | Usuarios, permisos, asignaciones y validación de identidad. Solicitudes y auditoría son servicios transversales del servidor y la base. |
| `people` | Personas y sus roles comerciales. Ser cliente o taller no da acceso a Gestión. |
| `inventory` | Vehículos, ingresos de stock, reservas, mandatos y documentos. |
| `catalog` | Publicaciones, fotos y proyección pública de disponibilidad. Contacto por WhatsApp. |
| `sales` | Venta, permuta y condiciones económicas congeladas al cerrar. Coordina el cierre completo. |
| `financing` | Planes, créditos, calendario, cargos y aplicaciones a cuotas. |
| `workshop` | Trabajos, costo por ingreso y saldo por taller. |
| `treasury` | Gastos, cuentas, pagos, cheques, eventos, movimientos y acreditaciones. |
| `reports` | Consultas de lectura para Inicio, Finanzas y Agenda. No mantiene saldos alternativos. |

La interfaz invoca casos de uso mediante el servidor. El dominio desconoce el framework y la persistencia. Infraestructura implementa los contratos de aplicación. Exponer una entrada pública por módulo y evitar importar componentes internos de otro. Mantener separados los puntos de entrada de servidor y navegador para evitar que un import compartido arrastre credenciales.

## Ejemplo de escritura desde Gestión

1. El operador abre un trabajo con saldo de 80.000 ARS y confirma un pago de 30.000. El formulario envía trabajo, importe, medio, cuenta si corresponde, versión y clave de idempotencia.
2. El adaptador verifica identidad, valida el comando y exige `taller.pagar`. El servidor obtiene el autor de la sesión.
3. Un comando SQL verifica el permiso vigente y bloquea el trabajo. Si es un reintento idéntico autorizado, recupera el resultado previo. Para un pago nuevo comprueba la versión y recalcula saldo.
4. Inserta `pagos.trabajo_id`. En efectivo o transferencia propia agrega movimiento y acreditación. Un cheque pendiente sigue su circuito hasta el débito. Actualiza la versión y audita dentro de la transacción.
5. Devuelve identificadores y saldo de 50.000 ARS. Refrescar trabajo, saldo del taller y caja cuando corresponda. El costo de preparación permanece igual. Una falla previa a confirmar revierte toda la operación.

Las lecturas usan consultas específicas por pantalla. Una venta mixta requiere un único comando SQL aunque involucre varios módulos. Evitar encadenar escrituras HTTP que puedan dejar una venta parcial.

## Transición

Tomar un flujo del [roadmap](./roadmap.md), reproducir sus casos de aceptación y sustituir su acceso a datos. Conservar la interfaz validada cuando corresponda. Aislar las dependencias de SQLite y datos ficticios. Retirar el adaptador anterior del flujo al verificar paridad. No ejecutar migraciones al atender solicitudes ni escribir en dos bases para sincronizarlas.
