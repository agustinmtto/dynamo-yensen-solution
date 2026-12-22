# Convenciones de desarrollo

## Código y contratos

- TypeScript estricto. Usar `unknown` para datos externos y validarlos antes de leer sus propiedades. Evitar `any`, conversiones forzadas y supresiones de errores para hacer pasar el chequeo.
- Seguir el estilo existente de TypeScript con nombres en inglés, `camelCase` para funciones y valores, `PascalCase` para tipos y componentes. Mantener SQL en español y `snake_case` según el modelo. Traducir en el adaptador. Usar español para textos de interfaz.
- Separar filas generadas, comandos y respuestas. Evitar `select *` y copias completas de filas en el portal. Representar variantes de pago mediante uniones discriminadas. Evitar duplicar tipos generados a mano.
- Validar entradas con Zod en el servidor. Compartir el esquema con el cliente si mejora la experiencia. PostgreSQL garantiza integridad y autorización aunque se invoque directamente la API.
- Procesar dinero en ARS con centavos exactos y transportar decimales como cadenas. Evitar aritmética monetaria en punto flotante y conversiones silenciosas desde JSON. Aplicar las reglas de redondeo del [modelo](../arquitectura/modelo-de-datos.md).
- Distinguir la fecha comercial en Argentina del instante de auditoría. Probar fin de mes, medianoche local y cambio de año.

## Contrato de errores

Responder con código estable, mensaje comprensible y un identificador de solicitud. Los errores de campo pueden incluir el nombre del campo. No enviar SQL, trazas, cookies ni respuestas internas del proveedor.

| HTTP | Ejemplo | Comportamiento del cliente |
|---|---|---|
| 400 | Datos mal formados | Corregir los campos y conservar los valores válidos. |
| 401 | Sesión vencida | Solicitar identificación. |
| 403 | Acción sin permiso | Informar la restricción y actualizar capacidades. |
| 404 | Registro inexistente o fuera del alcance visible | Evitar revelar existencia o datos privados. |
| 409 | Versión antigua, duplicado o saldo modificado | Releer y permitir revisar la operación. No sobrescribir automáticamente. |
| 422 | Regla de negocio incumplida | Explicar cómo corregir la operación. |
| 500 o 503 | Error inesperado o dependencia indisponible | Mostrar identificador de soporte. Ante resultado incierto, reintentar con la misma clave. |

## Listas y cambios

Filtrar y paginar en servidor con orden determinista, por ejemplo fecha e ID. Limitar tamaño, filtros y criterios de orden admitidos. Mantener el contexto de búsqueda al volver del detalle. Diferenciar lista vacía, carga y fallo. Después de escribir, refrescar las proyecciones afectadas. Separar cachés por identidad y permisos e invalidar al cerrar sesión. No compartir respuestas privadas entre usuarios.

Formatear solo archivos tocados con Prettier del proyecto. Conservar navegación por teclado, foco, etiquetas y mensajes de error accesibles en formularios. Verificar escritorio y móvil al cambiar interfaz.
