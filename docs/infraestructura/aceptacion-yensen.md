# Yensen · Guía de capacitación y aceptación

[Control de equivalencia de Gestión y pendientes de producción](paridad-gestion.md)

Realizar esta práctica en una instancia de pruebas con datos sintéticos. Reservar producción para la carga inicial verificada. Registrar por ejercicio quién lo hizo, fecha, versión de Git, resultado y diferencias sin copiar documentos ni claves.

| Responsable | Ejercicio | Resultado esperado |
|---|---|---|
| Administración | Ingresar en Personas, invitar un vendedor en Equipo y asignar permisos individuales. Probar la revocación con la pestaña abierta. | Un permiso revocado deja de funcionar. El vendedor no administra accesos ni ve costos sin autorización. |
| Stock | Crear un vehículo propio y dejarlo disponible. Crear un anuncio con una foto en Anuncios. Abrir el portal desde otro navegador. | Solo se ven datos públicos. El enlace de WhatsApp permite consultar la unidad. |
| Ventas | Reservar sin comprador, vencimiento ni seña. Probar la URL anterior de la foto. Liberar la reserva. | El anuncio desaparece y la foto queda inaccesible durante la reserva. Ambos vuelven al liberarla. |
| Caja | Crear una caja ARS vacía y una cuenta bancaria. Comprobar que un cheque en cartera no cambia el saldo. | No se crean movimientos al registrar un cheque. |
| Taller | Cargar dos trabajos por 100.000 y 40.000 al mismo ingreso y taller. Pagar 30.000 y 20.000 del primero. | Preparación de 140.000 y deuda de 90.000. El libro muestra dos egresos. |
| Ventas | Vender a 1.000.000 con 200.000 en efectivo y permuta de 300.000. Aplicar 10 % al saldo y dividir en tres cuotas. | Entran 200.000, la permuta abre un ingreso y el plan suma 550.000. La unidad vendida sale del portal. |
| Cobranzas | Cobrar parcialmente la primera cuota. Revisar Agenda. Anular el cobro desde Historial de pagos con permiso y motivo. | El saldo baja y vuelve al original. Queda un contramovimiento y no se pierde el cobro original. |
| Tesorería | En otra unidad por mandato al 12 %, cobrar 1.000.000 y liquidar 600.000. | Se reservan inicialmente 880.000 y quedan 280.000 para el titular. Se rechaza una nueva liquidación de 280.001. |
| Dirección | Comparar Inicio y finanzas con el libro y cambiar el período. | Cambian los flujos del período. Los saldos actuales se conservan. |

La [jornada técnica](../desarrollo/piloto-gestion.md) deja evidencia automática con datos ficticios. Yensen todavía debe realizar las nueve prácticas y registrar su aceptación.

## Acta para autorizar la apertura

- [ ] Yensen aprobó el recorrido, la conciliación y los responsables de cada cuenta.
- [ ] Se definieron comprobantes, anulación de ventas cobradas, rechazos, endosos y tratamiento de excepciones. No usar ajustes manuales para ocultar diferencias.
- [ ] Se acordaron retención, pérdida admisible de datos y tiempo de recuperación. El responsable restauró datos y archivos en un entorno independiente y verificó accesos.
- [ ] Se revisaron las cuentas individuales y se separaron las credenciales de pruebas y producción.
- [ ] En producción se verificó que no existan datos de demostración. Se cargaron manualmente personas, stock y saldos iniciales aprobados una sola vez.
- [ ] El responsable de Yensen registró fecha, versión, incidencias pendientes y autorización de apertura.

Si falta una aprobación, mantener el sistema en pruebas. Ante un incidente seguir la [guía de recuperación](entornos-y-despliegue.md).
