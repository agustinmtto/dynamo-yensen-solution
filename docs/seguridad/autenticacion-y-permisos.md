# Autenticación y permisos

## Ciclo de acceso

1. Crear el primer administrador mediante un procedimiento restringido y auditado. Invitar al personal mediante Supabase Auth. Vincular la identidad a `privado.usuarios`. Una cuenta sin vínculo activo carece de acceso a Gestión.
2. Verificar identidad en el servidor por solicitud. Resolver permisos vigentes mediante `usuarios_permisos` y `permisos`. Ignorar el actor o privilegios enviados por el cliente. La interfaz usa capacidades para mostrar controles.
3. Aplicar la autorización también dentro de la operación en PostgreSQL. La [matriz de pruebas](../arquitectura/roadmap.md) define escenarios. El [modelo de datos](../arquitectura/modelo-de-datos.md) enumera permisos propuestos. El responsable del negocio debe asignarlos a personas reales.
4. Auditar asignaciones y revocaciones. Evitar la autoasignación y bloquear cambios concurrentes que eliminen al último administrador. Al suspender, revocar asignaciones y sesiones y comprobar denegación con un token anterior.
5. Restaurar una ficha de usuario requiere nueva concesión explícita de permisos. Mantener las referencias históricas al autor.

## Revisión por superficie

La [administración de equipo](../../app/personas/equipo/page.tsx) usa la sesión del administrador para las RPC de permisos. Solo el servidor utiliza la clave secreta para enviar invitaciones y bloquear el ingreso tras una suspensión. El formulario de recuperación usa la clave publicable y presenta la misma respuesta para cualquier dirección. Las plantillas transportan el token en el fragmento del enlace. Se verifica en una acción de servidor al guardar la contraseña.

El bloqueo del ingreso por sí solo deja sesiones existentes. La [migración de revocación](../../supabase/migrations/20261222135609_revocar_sesiones.sql) elimina las sesiones efímeras al suspender, conservando la identidad. La [validación del actor](../../supabase/migrations/20261222135157_administracion_acceso.sql) comprueba que el identificador de sesión del JWT pertenezca al usuario. Esta integración depende de tablas administradas por Auth. Repetir la prueba de renovación después de actualizar el proveedor y antes de cada despliegue. Ver [sesiones de Supabase](https://supabase.com/docs/guides/auth/sessions) y [administración de usuarios](https://supabase.com/docs/guides/auth/managing-user-data).

| Superficie | Control | Prueba negativa |
|---|---|---|
| Portal | Solo anuncios vigentes con columnas públicas y medios aprobados. | No acceder a patente, costos, acuerdos ni datos de titulares. Probar también la respuesta de red. |
| Gestión | Sesión verificada, permiso por acción y protección de escrituras frente a solicitudes de otros orígenes. | Invocar el endpoint directamente con permiso revocado. |
| Datos | Exponer solo contratos revisados de `api`. Privilegios mínimos y RLS. Validar fila actual y resultante. | Intentar modificar una relación o acceder a una baja desde la API. |
| Funciones | Revisar privilegios de ejecución, identidad y permiso dentro del comando. Aislar elevaciones justificadas en `privado`. | Invocar el comando sin pasar por Next.js. |
| Storage | Autorizar objeto y registro asociado. Enlaces de vida corta para archivos privados. | Intentar obtener otro acuerdo cambiando la ruta o después de una baja. |
| Auditoría | Registrar actor, instante, motivo, solicitud y cambios mínimos. Restringir consulta y edición. | Un empleado sin permiso no puede leer la auditoría ni modificar su historial. |

Para el diseño de políticas y funciones seguir la sección de Supabase del [roadmap](../arquitectura/roadmap.md) y las guías oficiales de [privilegios de la API](https://supabase.com/docs/guides/api/securing-your-api) y [seguridad por fila](https://supabase.com/docs/guides/database/postgres/row-level-security).
