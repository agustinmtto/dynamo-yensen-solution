# Entornos, despliegue y recuperación

Plan de implementación. La configuración de los servicios, los secretos y la automatización están pendientes.

| Entorno | Datos y destino | Uso |
|---|---|---|
| Desarrollo | Supabase local con datos sintéticos y Next.js local | Construir migraciones y probar flujos. Mantener SQLite aislado para regresiones del prototipo. |
| Integración y vista previa | Base efímera o proyecto Supabase de pruebas, Storage y usuarios de prueba | GitHub Actions verifica cambios y la vista previa de Vercel permite validar la interfaz. Aislar cada ejecución que reconstruya datos. |
| Producción | Proyecto Supabase propio y despliegue de producción de Vercel | Arranque vacío, permisos individuales y carga manual. Sin semillas de demostración. |

## Configuración

Versionar únicamente nombres y valores ficticios en `.env.example` al crear la integración. Separar configuración por entorno. Limitar las variables públicas a la URL y clave publicable cuando sean necesarias. Guardar credenciales administrativas, de base de datos y automatización en almacenes de secretos restringidos. No conectar vistas previas a producción. Verificar el destino antes de cada migración.

## Secuencia de entrega

1. Instalar desde el archivo de bloqueo. Ejecutar tipos, pruebas y compilación. Para cambios de esquema, reconstruir localmente, probar políticas y concurrencia, regenerar tipos y fallar si difieren de lo entregado.
2. Mantener migraciones aplicadas inmutables. Agregar una migración por cambio coherente con índices, permisos y políticas. Revisar los asesores de Supabase y probar el paso desde la versión anterior además de la creación desde cero.
3. Desplegar en pruebas. Verificar sesiones, publicación, una operación de venta y conciliación. Comprobar permisos negativos con usuarios diferentes.
4. Preparar cambios compatibles con la aplicación anterior. Agregar estructuras, desplegar el código, verificar el funcionamiento y recién después retirar estructuras en desuso en otra migración. Antes de operaciones destructivas comprobar respaldo y recuperación.
5. Registrar versión, migraciones y responsable. Verificar en producción con lecturas autorizadas y comprobaciones que no creen ventas ficticias. Vigilar errores, latencia, conflictos, accesos denegados y fallos de conciliación.

## Incidentes

Si falla solo la aplicación, volver al despliegue compatible. Si hay riesgo de corrupción, detener las escrituras afectadas, preservar evidencias y comparar saldos y movimientos por identificador. Corregir con una migración posterior o restaurar en un entorno aislado y conciliar los cambios posteriores al respaldo. Reabrir tras validar datos, permisos y archivos.

Acordar con Yensen el tiempo máximo de recuperación, la pérdida máxima de datos aceptable, la retención y los responsables. Ensayar periódicamente la recuperación de PostgreSQL y los objetos de Storage por separado. Los [respaldos de base de datos](https://supabase.com/docs/guides/platform/backups) no incluyen esos archivos. Registrar tiempos reales y diferencias detectadas.
