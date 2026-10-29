# Requisitos EARS por tarea — Programar recolección en dos pasos

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — API

### T1.1 Tipo compartido

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar el tipo de un elemento de la lista con `vehicleId`, `maxCapacity`, `maxCapacityUnit`, `scheduledLoad`, `estimatedNewLoad`, `remainingCapacity`, `hasCapacity`, `servicesCount` y `timeConflict`.

### T1.2 Endpoint de lista

- **T1.2-R1** (Evento) Cuando se consulte `vehicles-availability` con una fecha, el sistema deberá devolver un elemento por cada vehículo activo de la organización.
- **T1.2-R2** (Ubicuo) Cada elemento deberá calcularse con `VehicleAvailabilityService.checkAvailability` y la carga de la solicitud.
- **T1.2-R3** (Opcional) Donde se envíe `pickupTime`, cada elemento deberá incluir su `timeConflict`.
- **T1.2-R4** (Ubicuo) El endpoint deberá exigir el mismo permiso que el endpoint de disponibilidad individual y no deberá modificar datos.

---

## Fase 2 — Frontend

### T2.1 Estructura del wizard

- **T2.1-R1** (Ubicuo) El diálogo deberá mostrar "Paso N de 2" con el nombre del paso.
- **T2.1-R2** (Evento) Cuando el usuario pulse "Atrás" en el paso 2, el sistema deberá volver al paso 1 conservando los datos.

### T2.2 Paso 1 — datos

- **T2.2-R1** (Ubicuo) El paso 1 deberá mostrar la carga de la solicitud con su unidad.
- **T2.2-R2** (Estado) Mientras haya cartera pendiente, el paso 1 deberá mostrar el aviso amarillo sin bloquear.
- **T2.2-R3** (Estado) Mientras no haya fecha, el selector de vehículos deberá indicar "Elige primero la fecha".
- **T2.2-R4** (Ubicuo) Cada vehículo de la lista deberá mostrar su cupo para la fecha ("Libre · X", "Quedan X", "Sin cupo" o "Capacidad no configurada") y su número de servicios ese día.
- **T2.2-R5** (Estado) Mientras un vehículo no tenga cupo para la carga, deberá aparecer deshabilitado al final de la lista.

### T2.3 Paso 1 — panel y bloqueo

- **T2.3-R1** (Evento) Cuando se elija un vehículo, el sistema deberá mostrar debajo del selector la barra de capacidad, el texto de cuánto queda o cuánto excede y los servicios de ese día.
- **T2.3-R2** (Estado) Mientras haya hora y choque de horario, el panel deberá mostrar el servicio y la hora en conflicto.
- **T2.3-R3** (No deseado) Si el vehículo no tiene cupo o hay choque de horario, entonces "Siguiente" deberá quedar deshabilitado.
- **T2.3-R4** (Estado) Mientras el vehículo no tenga capacidad configurada, el sistema deberá permitir avanzar indicándolo.

### T2.4 Paso 2

- **T2.4-R1** (Ubicuo) El paso 2 deberá mostrar el conductor con la lógica actual de precarga y el correo de seguimiento opcional.
- **T2.4-R2** (Ubicuo) El paso 2 deberá mostrar un resumen con folio, cliente, fecha, hora, placa, carga y capacidad restante.
- **T2.4-R3** (Evento) Cuando el usuario pulse "Confirmar", el sistema deberá enviar la misma petición que hoy a `confirm-scheduling`.

---

## Fase 3 — Verificación

- **T3.1-R1** (Ubicuo) `pnpm check-types`, lint web/api y `pnpm --filter api test` no deberán reportar errores nuevos.
- **T3.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios 1–8 del spec deberán cumplirse.
