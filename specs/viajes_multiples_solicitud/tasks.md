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

---

# Etapa 2 — Avance en kg, reparto del neto, `EN_EJECUCION` y vigencia

Spec: [`spec.md` § Etapa 2](./spec.md) · Plan: [`plan.md` fases 7–13](./plan.md) · Escenarios: [`pruebas-etapa2.md`](./pruebas-etapa2.md)

## Fase 7 — Datos y contratos compartidos

### T7.1 Migración

- **T7.1-R1** (Ubicuo) El enum `WasteRequestStatus` deberá incluir `EN_EJECUCION`.
- **T7.1-R2** (Ubicuo) `disposal_trip_entries` deberá tener `declared_kg` (decimal 12,2, nulo), `declared_kg_source` (enum `CONDUCTOR | CLIENTE | BASCULA`, nulo) y `allocated_net_weight` (decimal 12,2, nulo).
- **T7.1-R3** (Ubicuo) `waste_request_items` deberá tener `requested_kg` (nulo) y `delivered_kg` (default 0); `waste_requests` deberá tener `requested_kg`, `delivered_kg` (default 0), `progress_updated_at`, `close_suggested_at`, `overage_notified_at` y `shortfall_notified_at`.
- **T7.1-R4** (Ubicuo) `waste_request_notification_settings` deberá tener `close_tolerance_percent` (decimal 5,2, default 5).
- **T7.1-R5** (Ubicuo) `schema.prisma` no deberá presentar drift tras `prisma migrate dev`.

### T7.2 Shared

- **T7.2-R1** (Ubicuo) `@repo/shared` deberá exponer `EN_EJECUCION` con etiqueta "En ejecución", variante de badge y transiciones `PROGRAMADA → EN_EJECUCION` y `EN_EJECUCION → CERRADA`.
- **T7.2-R2** (Ubicuo) `EN_EJECUCION` deberá estar en `WASTE_REQUEST_SYSTEM_ONLY_STATUSES`.
- **T7.2-R3** (Ubicuo) `isWasteRequestInProgress(status)` deberá devolver verdadero solo para `PROGRAMADA` y `EN_EJECUCION`.
- **T7.2-R4** (Ubicuo) `disposalTripEntryInputSchema` deberá aceptar `declaredKg` opcional mayor que cero.
- **T7.2-R5** (Ubicuo) La entidad `WasteRequest` deberá exponer `progress` con solicitado, llevado, faltante, excedente, %, tolerancia, `closeSuggested`, ítems, otros residuos y viajes con kg asignados.
- **T7.2-R6** (Ubicuo) `@repo/shared` deberá exportar `closeWasteRequestSchema` (`reason` mínimo 5 caracteres) y el campo `closeTolerancePercent` (0–50) en la configuración de solicitudes.
- **T7.2-R7** (Ubicuo) `@repo/shared` deberá compilar sin errores.

## Fase 8 — Dominio puro + pruebas automáticas

### T8.1 Reparto del neto

- **T8.1-R1** (Ubicuo) `resolveDeclaredKg` deberá tomar primero las descargas del conductor del servicio y residuo convertidas a kg (`CONDUCTOR`), luego la cantidad de `ScheduledServiceWasteType` (`CLIENTE`), y devolver `null` si ninguna convierte.
- **T8.1-R2** (Evento) Cuando se indique un valor del operador distinto al sugerido, `resolveDeclaredKg` deberá devolverlo con fuente `BASCULA`.
- **T8.1-R3** (Ubicuo) `allocateNetWeight` deberá asignar a cada entrada `neto × declarado / Σ declarado` redondeado a 2 decimales.
- **T8.1-R4** (Ubicuo) La suma de lo asignado deberá ser exactamente el neto, sumando la diferencia de redondeo a la entrada con más kg declarados.
- **T8.1-R5** (No deseado) Si el neto es 0, entonces todas las entradas deberán quedar en 0.

### T8.2 Avance y decisiones

- **T8.2-R1** (Ubicuo) `computeProgress` deberá sumar por ítem las entradas con su `wasteTypeId` y dejar en "otros" las de residuos que no están en la solicitud.
- **T8.2-R2** (Ubicuo) `computeProgress` deberá devolver `requestedKg = null` y `percent = null` si algún ítem no tiene `requestedKg`.
- **T8.2-R3** (Evento) Cuando la solicitud esté `PROGRAMADA` y tenga al menos un viaje finalizado, `decideProgressActions` deberá devolver `nextStatus = EN_EJECUCION`.
- **T8.2-R4** (Evento) Cuando `llevado ≥ solicitado × (1 − tolerancia)` y no se haya avisado antes, `decideProgressActions` deberá incluir `CLOSE_SUGGESTED`.
- **T8.2-R5** (Evento) Cuando `llevado > solicitado` y no se haya avisado antes, `decideProgressActions` deberá incluir `OVERAGE`.
- **T8.2-R6** (Evento) Cuando no queden vehículos no cancelados por ejecutar o pesar y el llevado no alcance el umbral, `decideProgressActions` deberá devolver `pendienteDeProgramacion = true` e incluir `SHORTFALL` si no se avisó.
- **T8.2-R7** (Evento) Cuando no queden vehículos por pesar y `requestedKg` sea nulo, `decideProgressActions` deberá incluir `ALL_WEIGHED` si no se avisó y dejar `pendienteDeProgramacion = false`.
- **T8.2-R8** (Ubicuo) `decideProgressActions` nunca deberá devolver `CERRADA`.

### T8.3 Pruebas automáticas

- **T8.3-R1** (Ubicuo) Deberán existir pruebas Jest de T8.1 y T8.2 cubriendo: viaje compartido entre solicitudes, ruta fija y adicional en el mismo viaje, entrada sin kg con valor del operador, redondeo 1.000/3, neto 0, tolerancia 0 % y 5 %, excedente, faltante sin vehículos, `requestedKg` nulo y avisos ya enviados.
- **T8.3-R2** (Ubicuo) Las pruebas nuevas deberán pasar con `pnpm --filter api test`.

## Fase 9 — API: báscula

### T9.1 Ingreso con kg declarados

- **T9.1-R1** (Evento) Cuando se registre un ingreso, el sistema deberá guardar en cada entrada `declaredKg` y `declaredKgSource` resueltos con `resolveDeclaredKg`.
- **T9.1-R2** (No deseado) Si alguna entrada queda sin kg declarados, entonces el sistema deberá responder 400 indicando generador y residuo, sin registrar el ingreso.
- **T9.1-R3** (Evento) Cuando el operador cambie un valor sugerido, el sistema deberá registrar en la auditoría del ingreso el valor sugerido, el digitado y la entrada.
- **T9.1-R4** (Ubicuo) La información para el formulario de ingreso deberá incluir por entrada `suggestedDeclaredKg` y `suggestedSource`.

### T9.2 Reparto al finalizar

- **T9.2-R1** (Evento) Cuando un viaje pase a `FINALIZADO` (salida o descarga con tara), el sistema deberá guardar `allocatedNetWeight` en cada entrada en la misma transacción.
- **T9.2-R2** (Ubicuo) El detalle del viaje, la exportación y el tiquete PDF deberán mostrar los kg asignados por entrada.
- **T9.2-R3** (Evento) Cuando el reparto termine, el sistema deberá avisar a bioger por `SERVICE_COMPLETION` con los servicios del viaje.

## Fase 10 — API: bioger-360

### T10.1 Solicitado en kg

- **T10.1-R1** (Evento) Cuando se cree o edite una solicitud, el sistema deberá guardar `requestedKg` por ítem convertido a `KG` y la suma en la solicitud.
- **T10.1-R2** (No deseado) Si un ítem no convierte a kg, entonces su `requestedKg` y el de la solicitud deberán quedar en `null`.
- ~~**T10.1-R3**~~ Descartado (2026-10-27): no se hace script de recálculo; los datos actuales son de prueba.

### T10.2 Recálculo del avance

- **T10.2-R1** (Evento) Cuando bioger reciba servicios finalizados, el sistema deberá recalcular `deliveredKg` de ítems y solicitudes sumando `allocatedNetWeight` de entradas de viajes `FINALIZADO` cuyos servicios tengan `externalRequestId` igual a la solicitud.
- **T10.2-R2** (Ubicuo) Lo pesado en entregas adicionales (`referenceWasteRequestId`) y rutas fijas no deberá sumar al avance de ninguna solicitud.
- **T10.2-R3** (Evento) Cuando el recálculo termine, el sistema deberá aplicar `decideProgressActions`: estado `EN_EJECUCION` con motivo que incluya el tiquete, `pendienteDeProgramacion`, `progressUpdatedAt` y marcas de aviso.
- **T10.2-R4** (Ubicuo) El sistema no deberá cerrar solicitudes automáticamente ni al finalizar viajes ni al cancelar vehículos.
- **T10.2-R5** (Evento) Cuando se agregue un vehículo, el sistema deberá limpiar `shortfallNotifiedAt` y poner `pendienteDeProgramacion = false`.

### T10.3 Avisos

- **T10.3-R1** (Evento) Cuando `decideProgressActions` incluya un aviso, el sistema deberá encolar un correo a `commercialEmails` con folio, cliente, solicitado, llevado, faltante/excedente y enlace a la solicitud.
- **T10.3-R2** (Ubicuo) Cada tipo de aviso deberá enviarse una sola vez por solicitud mientras su marca esté puesta.
- **T10.3-R3** (No deseado) Si no hay `commercialEmails` configurados, entonces el sistema deberá registrar la omisión en el log sin fallar.

### T10.4 Cierre manual

- **T10.4-R1** (Evento) Cuando se llame `POST /api/waste-requests/:id/close` sobre una solicitud `PROGRAMADA` o `EN_EJECUCION` con motivo, el sistema deberá pasarla a `CERRADA` con ese motivo.
- **T10.4-R2** (No deseado) Si algún vehículo está `EN_RUTA`, `RECOLECTANDO`, `PENDIENTE_INGRESO` o en un viaje sin finalizar, entonces el sistema deberá responder 409 indicando el vehículo.
- **T10.4-R3** (Evento) Cuando se cierre, el sistema deberá cancelar los vehículos `PROGRAMADO`/`CONFIRMADO` y las propuestas pendientes.
- **T10.4-R4** (Ubicuo) El endpoint deberá exigir `wasteRequest:update` y quedar auditado; `changeStatus` a `CERRADA` deberá usar el mismo camino.

### T10.5 `EN_EJECUCION` en consumidores

- **T10.5-R1** (Ubicuo) Agregar/reprogramar/cancelar vehículo, propuestas, entregas del cliente, referencias de entregas adicionales/recurrentes, atraso, portal (detalle, línea de tiempo, campana), filtros, IA, exportaciones y revalidación deberán tratar `EN_EJECUCION` igual que `PROGRAMADA`.
- **T10.5-R2** (Ubicuo) Detalle, lista y portal deberán exponer `progress`.

### T10.6 Configuración

- **T10.6-R1** (Ubicuo) La configuración de solicitudes deberá leer y guardar `closeTolerancePercent` entre 0 y 50.

## Fase 11 — API: vigencia del contrato

### T11.1 Solicitudes

- **T11.1-R1** (No deseado) Si una fecha de `confirmScheduling`, agregar vehículo, reprogramar vehículo, aprobación de propuesta con ajustes o reprogramar entrega del cliente queda fuera de `contractStartDate`–`contractEndDate`, entonces el sistema deberá responder 400 indicando la fila/vehículo y la vigencia.
- **T11.1-R2** (Estado) Mientras la solicitud no tenga fechas de contrato, el sistema deberá permitir programar sin restricción de vigencia.

### T11.2 Rutas fijas de Bioger

- **T11.2-R1** (Ubicuo) `route-scheduling` deberá consultar la vigencia por `CLIENT_CONTRACT_COVERAGE_PORT` sin importar código de `bioger-360`.
- **T11.2-R2** (Ubicuo) Una fecha deberá estar cubierta si alguna solicitud del cliente en `PROGRAMADA`, `EN_EJECUCION` o `CERRADA` tiene contrato que la incluye; un cliente sin solicitudes con fechas de contrato no tendrá restricción.
- **T11.2-R3** (Evento) Cuando se generen los servicios de una ruta fija, el sistema no deberá crear servicio para paradas fuera de vigencia y deberá registrarlo en el log.
- **T11.2-R4** (Ubicuo) La vista semanal deberá marcar "Fuera de vigencia" en esas paradas.
- **T11.2-R5** (Evento) Cuando se cree o edite una ruta fija, el sistema deberá devolver advertencias (sin bloquear) por cliente sin vigencia en el rango de la ruta.

## Fase 12 — Web interna y portal

### T12.1 Báscula

- **T12.1-R1** (Ubicuo) `WeighingEntryForm` deberá mostrar por entrada "Kg declarados" prellenado con su fuente y editable.
- **T12.1-R2** (No deseado) Si una entrada no tiene kg, entonces el formulario deberá impedir enviar y marcar la entrada.
- **T12.1-R3** (Ubicuo) El detalle del viaje finalizado deberá mostrar los kg asignados por entrada.

### T12.2 Detalle de la solicitud

- **T12.2-R1** (Ubicuo) El detalle deberá mostrar el bloque **Avance** con barra (marca de tolerancia), faltante o excedente, tabla por residuo (incluido "Otros residuos") y tabla por tiquete.
- **T12.2-R2** (Estado) Mientras haya sugerencia de cierre, excedente o faltante sin vehículos, el detalle deberá mostrar el banner correspondiente.
- **T12.2-R3** (Opcional) Donde el usuario tenga `wasteRequest:update`, el detalle deberá ofrecer **Cerrar solicitud** con motivo obligatorio en `PROGRAMADA`/`EN_EJECUCION` y mostrar el error 409 si hay vehículos en curso.

### T12.3 Lista y programación

- **T12.3-R1** (Ubicuo) La lista deberá mostrar `EN_EJECUCION` con su badge y % de avance, y el filtro de estado deberá incluirlo.
- **T12.3-R2** (Estado) Mientras la solicitud tenga pesajes, el diálogo de programación deberá mostrar "Faltan X kg" y la capacidad sumada de las filas, con aviso no bloqueante si no cubre.
- **T12.3-R3** (No deseado) Si la API rechaza una fila por vigencia, entonces el diálogo deberá marcar esa fila con el mensaje.
- **T12.3-R4** (Ubicuo) Los controles de vehículos deberán estar disponibles en `EN_EJECUCION`.

### T12.4 Configuración y rutas fijas

- **T12.4-R1** (Ubicuo) `/waste-requests/settings` deberá permitir editar "Tolerancia para sugerir cierre (%)".
- **T12.4-R2** (Ubicuo) El formulario de ruta fija deberá mostrar las advertencias de vigencia y la vista semanal la marca "Fuera de vigencia".

### T12.5 Portal

- **T12.5-R1** (Ubicuo) `/portal/:id` deberá mostrar solicitado, llevado, faltante, kg por residuo y por tiquete.
- **T12.5-R2** (Ubicuo) La lista y la línea de tiempo del portal deberán mostrar "En ejecución".

## Fase 13 — Verificación a fondo

### T13.1 Datos de prueba

- **T13.1-R1** (Ubicuo) Deberá existir `apps/api/scripts/seed-etapa2.ts` ejecutable con `pnpm --filter api db:seed:etapa2`; cada corrida archiva la anterior (servicios cancelados y baja lógica de vehículos, solicitudes y rutas) y crea datos nuevos con un código de corrida.
- **T13.1-R2** (Ubicuo) El script deberá dejar listos los datos de cada escenario de `pruebas-etapa2.md` (vehículos con y sin tara, capacidades distintas, cliente con y sin contrato, solicitudes con kg convertibles y no convertibles, ruta fija, entrega adicional, servicios en `PENDIENTE_INGRESO`).

### T13.2 Verificación automática

- **T13.2-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T13.2-R2** (Ubicuo) `pnpm --filter api test` deberá pasar (suite existente actualizada solo donde cambie el comportamiento + pruebas de fase 8).
- **T13.2-R3** (Ubicuo) El lint de los archivos tocados deberá terminar sin errores.
- **T13.2-R4** (Ubicuo) Una búsqueda de `closeIfFullyWeighed` y de cierres automáticos por pesaje no deberá devolver resultados.

### T13.3 Recorrido de la matriz

- **T13.3-R1** (Ubicuo) Cada escenario de `pruebas-etapa2.md` deberá quedar marcado con resultado (OK / falla con detalle) tras recorrerlo en local.

### T13.4 Revisión manual

- **T13.4-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–16 de la Etapa 2 antes de subir a QA.
