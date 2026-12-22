# Supabase local · Etapa 1

La ruta [Personas](http://127.0.0.1:3120/personas) utiliza Auth y el esquema `api`. El portal y Gestión del prototipo siguen separados. Aquí no se ejecuta `prototype:init` ni se importan Excel o SQLite.

## Instalación

1. Ejecutar Docker Desktop en modo Linux, `npm ci` y `npx supabase start` desde la raíz. Usar la CLI fijada en el proyecto. Para una instalación mínima sin Studio, usar `npx supabase start -x realtime,storage-api,imgproxy,mailpit,studio,edge-runtime,logflare,vector,supavisor`.
2. En una base local existente, comprobar el destino y ejecutar `npx supabase migration up`. Las migraciones crean los esquemas, el rol interno y siete permisos. El primer arranque no crea empleados, personas ni contraseñas.
3. Si falta `.env.local`, copiar `.env.example`. Obtener URL y clave publicable con `npx supabase status` y completar `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`. No usar la clave secreta o service role en Next.js.
4. Ejecutar `npm run dev` y abrir `/personas`. La aplicación requiere una cuenta habilitada. Una conexión faltante o fallida nunca activa SQLite en esta ruta.

## Primer administrador y equipo

En desarrollo local usar identidades sintéticas. Para disponer de Studio si arrancó la instalación mínima, detener el proyecto con `npx supabase stop` y volver a iniciarlo sin excluir Studio. Abrir Studio desde la URL de estado. En Auth crear una cuenta con contraseña y correo confirmado. El registro abierto está deshabilitado.

En el editor SQL administrativo sustituir el UUID y nombre por los de esa identidad. El orden importa. **Solo el primer usuario vinculado obtiene todos los permisos.** La operación toma un bloqueo para impedir dos administradores iniciales simultáneos.

```sql
select privado.alta_usuario('<uuid de Auth>'::uuid, 'Responsable inicial');
```

Para cada empleado posterior, repetir el alta con su propia identidad. Guardar el UUID interno devuelto. Desde una sesión de administrador autenticada, llamar mediante el SDK a `api.asignar_permiso` con `destino` (UUID interno), `codigo_permiso` y `conceder`. Ejemplo de uso con el cliente autenticado de Gestión.

```ts
await client.schema("api").rpc("asignar_permiso", {
  destino: usuarioInterno,
  codigo_permiso: "personas.ver",
  conceder: true,
});
```

Conceder lectura y edición para altas o cambios. La baja requiere además `registros.dar_baja`. Restaurar requiere edición, acceso a papelera y `registros.restaurar`. El historial exige `auditoria.ver`. La suspensión mediante `api.suspender_usuario` con destino y motivo retira permisos y bloquea los comandos aunque persista el token. El administrador debe revocar también las sesiones en Auth. Las funciones impiden cambiar los permisos propios o suspenderse a sí mismo.

## Verificación y alcance

- `npm run check`, `npm test` y `npm run build`. La prueba de personas aplica las migraciones en PGlite con identidades simuladas. Probar por separado con dos sesiones de Auth reales en desarrollo.
- Para regenerar tipos ejecutar `npx supabase gen types --schema api > src/server/database.types.ts` y `npx prettier --write src/server/database.types.ts`. Revisar el diff y los asesores locales.
- Comprobar que un usuario sin lectura no reciba fichas, incluso mediante RPC. Repetir un alta con la misma clave. Editar una versión desde dos sesiones. Dar de baja y restaurar con motivo. Comprobar la autoría y revocar acceso sin cerrar sesión.
- Reservar `npx supabase db reset --no-seed` para bases locales descartables. Elimina los datos locales de Supabase, incluidos los usuarios de prueba.

## Pendiente antes de producción

La administración de permisos se hace por RPC. Faltan la pantalla de administración, invitación y recuperación de contraseña desde la aplicación, revocación automática de sesiones de Auth, pruebas automatizadas de navegador y despliegue. El historial de ficha muestra los últimos diez eventos. La matriz real de permisos requiere validación de Yensen. No exponer el entorno de desarrollo a Internet.
