# Requisitos EARS por tarea — Viajes múltiples, Etapa 1 (varios vehículos)

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos compartidos

### T1.1 Migración

- **T1.1-R1** (Ubicuo) La base de datos deberá permitir varios `scheduled_services` con el mismo `external_request_id`.
- **T1.1-R2** (Ubicuo) La base de datos deberá tener la columna `scheduled_services.request_sequence` (entero, nulo permitido), un índice único `(external_request_id, request_sequence)` y un índice por `external_request_id`.
- **T1.1-R3** (Evento) Cuando se aplique la migración, el sistema deberá asignar `request_sequence = 1` a los servicios existentes con `external_request_id` no nulo.
- **T1.1-R4** (Evento) Cuando se aplique la migración, el sistema deberá eliminar de `waste_requests` las columnas `scheduled_vehicle_id`, `scheduled_driver_name`, `scheduled_pickup_date`, `scheduled_pickup_time`, `scheduled_duration_minutes` y `scheduled_service_id` con sus índices y llaves foráneas.
- **T1.1-R5** (Ubicuo) `schema.prisma` deberá reflejar los cambios (sin relaciones `WasteRequest.scheduledVehicle`/`scheduledService` ni `ScheduledService.wasteRequests`) y no presentar drift tras `prisma migrate dev`.

### T1.2 Shared: programación con varias filas

- **T1.2-R1** (Ubicuo) `@repo/shared` deberá exportar `WASTE_REQUEST_MAX_VEHICLES = 20`.
- **T1.2-R2** (Ubicuo) `scheduleWasteRequestSchema` deberá aceptar `vehicles` con entre 1 y `WASTE_REQUEST_MAX_VEHICLES` filas `{ vehicleId, driverId?, driverName, pickupDate, pickupTime }` y `notificationEmail` opcional.
- **T1.2-R3** (No deseado) Si dos filas tienen el mismo `vehicleId`, `pickupDate` y `pickupTime`, entonces el schema deberá fallar con un error en la ruta de la fila repetida.
- **T1.2-R4** (Ubicuo) `@repo/shared` deberá exportar `addWasteRequestVehicleSchema`, `updateWasteRequestVehicleSchema` y `cancelWasteRequestVehicleSchema` (este último con `reason` obligatorio no vacío).
- **T1.2-R5** (Ubicuo) La entidad `WasteRequest` deberá exponer `services: WasteRequestService[]` (con datos del vehículo, conductor, fecha/hora, progreso del servicio y estado de pesaje/tiquete) y `nextService`, sin campos `scheduled*` ni `serviceProgress`.
- **T1.2-R7** (Ubicuo) `isWasteRequestOverdue` deberá considerar atrasada la solicitud `PROGRAMADA` si algún servicio no cancelado ni completado superó su hora de recolección.
- **T1.2-R6** (Ubicuo) `@repo/shared` deberá compilar sin errores.

### T1.3 Shared: propuestas con N vehículos

- **T1.3-R1** (Ubicuo) `DELIVERY_PROPOSAL_MAX_TRIPS` deberá valer 20.
- **T1.3-R2** (No deseado) Si la propuesta es `ENTREGA_RECURRENTE` o trae `replacesScheduledServiceId`/`replacesFixedRouteId` y tiene más de un vehículo, entonces el schema deberá fallar.
- **T1.3-R3** (No deseado) Si un vehículo no trae al menos un residuo, entonces el schema deberá fallar en la ruta de ese vehículo.
- **T1.3-R4** (Ubicuo) El schema de aprobación deberá aceptar ajustes por vehículo identificados por `position` (`vehicleId`, `driverId`, `date`, `time`).

## Fase 2 — API: route-scheduling

### T2.1 Repositorio y servicio de servicios ad hoc

- **T2.1-R1** (Evento) Cuando se programe un servicio ad hoc con un `externalRequestId`, el sistema deberá crear siempre un servicio nuevo con `requestSequence = max + 1` de esa solicitud dentro de la misma transacción.
- **T2.1-R2** (Ubicuo) El sistema no deberá reutilizar el `requestSequence` de un servicio cancelado.
- **T2.1-R3** (Evento) Cuando se reprograme un servicio por `id`, el sistema deberá actualizar vehículo, conductor, fecha, hora, carga y residuos solo de ese servicio.
- **T2.1-R4** (No deseado) Si el servicio a reprogramar o cancelar está `EJECUTADO` o tiene entradas de báscula, entonces el sistema deberá responder 409.
- **T2.1-R5** (Evento) Cuando se cancele un servicio ligado a una solicitud (desde la solicitud, la vista semanal o el cambio de estado), el sistema deberá dejarlo `CANCELADO` (sin borrarlo) y avisar al puerto de cambios (`onServiceCancelled`); el motivo queda en la auditoría del endpoint.
- **T2.1-R6** (Ubicuo) El repositorio deberá ofrecer `findAllByExternalRequestId` ordenado por `requestSequence` y no deberá conservar `upsertAdHoc` ni una búsqueda única por `externalRequestId`.

### T2.2 Disponibilidad por servicio

- **T2.2-R1** (Ubicuo) El chequeo de conflicto horario y la carga programada deberán excluir solo el servicio indicado (por `id`), no todos los servicios de la solicitud.
- **T2.2-R2** (Evento) Cuando se programen varias filas de la misma solicitud con el mismo vehículo en horarios que chocan entre sí, el sistema deberá responder 409 indicando la fila.
- **T2.2-R3** (Evento) Cuando dos servicios de la misma solicitud usen el mismo vehículo en horarios distintos, el sistema deberá aceptarlos.

### T2.3 Consumidores de `externalRequestId`

- **T2.3-R1** (Ubicuo) Portal del conductor, ruta planeada, búsqueda por placa, resolución de dirección, detalle de residuos y evidencias deberán funcionar por servicio aunque la solicitud tenga varios.
- **T2.3-R2** (Ubicuo) `ClientDeliveriesService` deberá crear un servicio por vehículo y cancelar por servicio o por todos los servicios no ejecutados de la solicitud.
- **T2.3-R3** (Ubicuo) Ningún código de `route-scheduling` deberá asumir un único servicio por `externalRequestId`.

## Fase 3 — API: bioger-360

### T3.1 `confirmScheduling` con varias filas

- **T3.1-R1** (Evento) Cuando el comercial confirme la programación con N filas, el sistema deberá crear N servicios con `requestSequence` 1..N y etiqueta igual al folio.
- **T3.1-R2** (Ubicuo) Cada servicio de recolección deberá llevar todos los residuos de la solicitud.
- **T3.1-R3** (Ubicuo) La carga estimada de cada servicio deberá repartirse proporcional al `pesoMaximoKg` del vehículo de la fila, o en partes iguales si algún vehículo no tiene capacidad conocida.
- **T3.1-R4** (Ubicuo) El sistema deberá revalidar cartera una sola vez por confirmación.
- **T3.1-R5** (No deseado) Si alguna fila falla (vehículo inválido, conflicto, residuos), entonces el sistema no deberá crear ningún servicio y deberá indicar la fila.
- **T3.1-R6** (Evento) Cuando la confirmación termine, el sistema deberá poner `pendienteDeProgramacion = false` y enviar un único aviso con la lista de vehículos.

### T3.2 Agregar, reprogramar y cancelar vehículos

- **T3.2-R1** (Evento) Cuando se llame `POST /api/waste-requests/:id/vehicles` sobre una solicitud `PROGRAMADA` con transporte, el sistema deberá crear un servicio con el siguiente `requestSequence`.
- **T3.2-R2** (No deseado) Si la solicitud no está `PROGRAMADA`, no requiere transporte o ya alcanzó `WASTE_REQUEST_MAX_VEHICLES` servicios no cancelados, entonces el sistema deberá responder 400.
- **T3.2-R3** (Evento) Cuando se reprograme un vehículo, el sistema deberá validar conflicto horario solo contra otros servicios.
- **T3.2-R4** (No deseado) Si el `serviceId` no pertenece a la solicitud, entonces el sistema deberá responder 404.
- **T3.2-R5** (Evento) Cuando se cancele el último servicio no cancelado, el sistema deberá poner `pendienteDeProgramacion = true`.
- **T3.2-R6** (Evento) Cuando tras cancelar un vehículo todos los servicios restantes no cancelados estén finalizados en báscula, el sistema deberá cerrar la solicitud.
- **T3.2-R7** (Ubicuo) Los tres endpoints deberán exigir `wasteRequest:update` y quedar auditados.

### T3.3 Eliminación de `scheduled*`

- **T3.3-R1** (Ubicuo) Ningún archivo de `apps/api` deberá leer o escribir `WasteRequest.scheduledVehicleId`, `scheduledDriverName`, `scheduledPickupDate`, `scheduledPickupTime`, `scheduledDurationMinutes` ni `scheduledServiceId`.
- **T3.3-R2** (Ubicuo) El detalle de la solicitud (interno y portal) deberá exponer `services` ordenados por `requestSequence` con estado de pesaje y tiquete; el detalle del portal agrega `serviceDetails` (evidencia y pesaje por vehículo) en lugar de `collectionEvidence`/`weighing` únicos.
- **T3.3-R3** (Ubicuo) La lista de solicitudes deberá exponer `services` y `nextService` (próximo servicio no cancelado ni ejecutado).
- **T3.3-R4** (Ubicuo) Portal (servicios, pesajes, notificaciones), herramientas de IA, sync de programación y resumen/exportación/tiquete de báscula deberán resolver la solicitud desde el servicio (`externalRequestId`).

### T3.4 Cierre automático

- **T3.4-R1** (Evento) Cuando un viaje de báscula quede `FINALIZADO`, el sistema deberá cerrar cada solicitud afectada solo si todos sus servicios no cancelados tienen su viaje de báscula `FINALIZADO`.
- **T3.4-R2** (Estado) Mientras quede algún servicio no cancelado sin pesaje finalizado, la solicitud deberá seguir `PROGRAMADA`.
- **T3.4-R3** (Ubicuo) El motivo de cierre deberá incluir el tiquete del último pesaje que completó la solicitud.

### T3.5 Propuestas con N vehículos

- **T3.5-R1** (Evento) Cuando el cliente cree una propuesta con N vehículos, el sistema deberá validar por vehículo que vehículo y conductor sean de su flota y que los residuos pertenezcan a la solicitud.
- **T3.5-R2** (Evento) Cuando el comercial apruebe, el sistema deberá aplicar los ajustes por vehículo y crear un servicio de entrega por vehículo con sus residuos y el siguiente `requestSequence`, en una sola transacción.
- **T3.5-R3** (No deseado) Si algún vehículo tiene conflicto o datos inválidos al aprobar, entonces el sistema deberá responder 409/400 indicando el vehículo y no crear ningún servicio.
- **T3.5-R4** (Ubicuo) Notificador, detalle de propuesta, `applyClientDecision` y revalidación no deberán usar `trips[0]`.
- **T3.5-R5** (Evento) Cuando se rechace o cancele una propuesta con N vehículos, el sistema deberá aplicarlo a la propuesta completa.

## Fase 4 — Web interna

### T4.1 Diálogo de programación

- **T4.1-R1** (Evento) Cuando se abra el diálogo, el sistema deberá precargar `max(1, tripsCount)` filas vacías.
- **T4.1-R2** (Ubicuo) Cada fila deberá permitir elegir vehículo, conductor, fecha y hora y mostrar disponibilidad/conflicto de esa fila.
- **T4.1-R3** (Ubicuo) El diálogo deberá permitir agregar filas hasta `WASTE_REQUEST_MAX_VEHICLES` y quitar filas dejando al menos una.
- **T4.1-R4** (No deseado) Si la API rechaza una fila, entonces el diálogo deberá marcar esa fila con el mensaje.

### T4.2 Bloque "Vehículos" en el detalle

- **T4.2-R1** (Ubicuo) El detalle deberá listar los vehículos con n.º, vehículo, conductor, fecha/hora, estado del servicio y estado de pesaje/tiquete.
- **T4.2-R2** (Opcional) Donde el usuario tenga `wasteRequest:update`, el detalle deberá ofrecer Reprogramar y Cancelar por vehículo (deshabilitados si el vehículo está ejecutado o en báscula) y "Agregar vehículo".
- **T4.2-R3** (Evento) Cuando se cancele un vehículo, el sistema deberá pedir motivo obligatorio.

### T4.3 Propuestas en web interna

- **T4.3-R1** (Ubicuo) `DeliveryProposalReviewForm` deberá mostrar Actual/Propuesto y permitir ajustes por cada vehículo.
- **T4.3-R2** (Ubicuo) La tabla de propuestas deberá mostrar la fecha del primer vehículo y la cantidad de vehículos.
- **T4.3-R3** (Ubicuo) Ningún componente web de propuestas deberá usar `trips[0]` como único vehículo.

### T4.4 Resto de consumidores web

- **T4.4-R1** (Ubicuo) Ningún archivo de `apps/web` deberá leer campos `scheduled*` de la solicitud.
- **T4.4-R2** (Ubicuo) La lista de solicitudes deberá mostrar el próximo vehículo y "+N vehículos" cuando haya más de uno.

## Fase 5 — Portal

### T5.1 Propuesta con varios vehículos

- **T5.1-R1** (Ubicuo) El diálogo de aceptación/"Proponer entrega" deberá permitir varias filas, cada una con vehículo, conductor, fecha, hora y residuos (cantidad opcional).
- **T5.1-R2** (Ubicuo) El diálogo deberá permitir agregar vehículos hasta `DELIVERY_PROPOSAL_MAX_TRIPS` y quitar dejando al menos uno.
- **T5.1-R3** (No deseado) Si un vehículo no tiene residuos, entonces el diálogo deberá impedir enviar y marcar ese vehículo.
- **T5.1-R4** (Estado) Mientras la propuesta sea recurrente o un reemplazo, el diálogo deberá limitarse a un vehículo.

### T5.2 Vistas del portal

- **T5.2-R1** (Ubicuo) El detalle `/portal/:id` y "Programaciones enviadas" deberán listar todos los vehículos con su estado.
- **T5.2-R2** (Ubicuo) La línea de tiempo deberá resumir la cantidad de vehículos programados.
- **T5.2-R3** (Ubicuo) Campana y `/portal/pesajes/:tripId` deberán funcionar para servicios de solicitudes con varios vehículos.

## Fase 6 — Verificación

### T6.1 Verificación automática

- **T6.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T6.1-R2** (Ubicuo) `pnpm --filter api test` deberá pasar, actualizando solo las pruebas existentes afectadas.
- **T6.1-R3** (Ubicuo) El lint de los archivos tocados deberá terminar sin errores.
- **T6.1-R4** (Ubicuo) Una búsqueda de `scheduledServiceId|scheduledVehicleId|scheduledPickup|scheduledDriverName|scheduledDurationMinutes` sobre `WasteRequest` no deberá devolver resultados.

### T6.2 Revisión manual

- **T6.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–10 del spec.
