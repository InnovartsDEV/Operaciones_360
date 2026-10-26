# Plan: Viajes múltiples — Etapa 1 (varios vehículos por solicitud)

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contratos compartidos
- [x] 1.1 Migración: `scheduled_services.external_request_id` deja de ser único, nueva columna `request_sequence` (backfill `1` donde hay `external_request_id`), único `(external_request_id, request_sequence)` e índice por `external_request_id`; borrado de columnas `scheduled_*` de `waste_requests` con sus índices y relaciones en `schema.prisma`.
- [x] 1.2 `@repo/shared`: `scheduleWasteRequestSchema` con `vehicles[]` (1..20, sin filas duplicadas vehículo+fecha+hora), schemas de agregar/reprogramar/cancelar vehículo, `WASTE_REQUEST_MAX_VEHICLES`, entidad `WasteRequestService` y `services`/`nextService` en la solicitud en lugar de `scheduled*`/`serviceProgress`; `isWasteRequestOverdue` por servicios.
- [x] 1.3 `@repo/shared`: propuestas con `DELIVERY_PROPOSAL_MAX_TRIPS = 20`, 1 vehículo exacto para `ENTREGA_RECURRENTE` y reemplazos, al menos un residuo por vehículo y ajustes de aprobación por vehículo (`position`).

## Fase 2 — API: route-scheduling con N servicios por solicitud
- [x] 2.1 Repositorio de servicios: `createAdHoc` (siempre crea, asigna `requestSequence`), `updateAdHoc` por `id`, `findAllByExternalRequestId`; se eliminan `upsertAdHoc` y `findByExternalRequestId` único. `ScheduledServicesService`: `scheduleAdHoc` crea, `rescheduleAdHoc(serviceId)` y `cancelAdHoc(serviceId, reason)`.
- [x] 2.2 Disponibilidad: conflicto horario y carga programada excluyen por `serviceId` (no por solicitud); se aceptan conflictos entre filas nuevas de la misma petición.
- [x] 2.3 Consumidores de `externalRequestId` único adaptados a N servicios: driver portal, ruta planeada, búsqueda por placa, resolución de dirección, detalle de residuos, evidencias de recolección, controlador de servicios, `ClientDeliveriesService` (crear/cancelar por servicio) y el script de backfill.

## Fase 3 — API: bioger-360
- [x] 3.1 `confirmScheduling` con varias filas: revalida cartera una vez, reparte la carga estimada, crea un servicio por fila (etiqueta = folio) y pone `pendienteDeProgramacion = false`; todo o nada.
- [x] 3.2 Endpoints `POST :id/vehicles`, `PATCH :id/vehicles/:serviceId`, `POST :id/vehicles/:serviceId/cancel` con validaciones, recálculo de `pendienteDeProgramacion`, cierre si quedan solo finalizados, auditoría y aviso.
- [x] 3.3 Eliminar `scheduled*` de entidad, repositorio y consumidores (portal: detalle/servicios/pesajes/notificaciones; IA; sync de programación; resumen/exportación/tiquete de báscula; aviso de recolección) leyendo los servicios por `externalRequestId`; detalle expone `services`, lista expone `services`/`nextService`.
- [x] 3.4 `closeForCompletedServices`: cerrar solo cuando todos los servicios no cancelados de la solicitud tienen su viaje de báscula `FINALIZADO`.
- [x] 3.5 Propuestas con N vehículos: creación (validaciones por vehículo), aprobación todo o nada con ajustes por vehículo (un servicio de entrega por vehículo con sus residuos y `requestSequence`), rechazo/cancelación y notificador con lista de vehículos; `applyClientDecision`/revalidación sin `trips[0]`.

## Fase 4 — Web interna
- [x] 4.1 `WasteRequestScheduleForm`: tabla de filas con vehículo/conductor/fecha/hora, disponibilidad y conflicto por fila, agregar/quitar fila, precarga `max(1, tripsCount)`.
- [x] 4.2 Detalle de la solicitud: bloque "Vehículos" con estado de servicio y pesaje, Reprogramar/Cancelar por vehículo y "Agregar vehículo" (gated por `wasteRequest:update`).
- [x] 4.3 `DeliveryProposalReviewForm`, `delivery-proposal-review.ts`, `ClientDeliveryProposalsTable`, `WasteRequestDeliveryRescheduleForm` y bloque "Programaciones del cliente" con N vehículos.
- [x] 4.4 Resto de consumidores de `scheduled*` en web (`waste-requests.tsx`, `WasteRequestStatusForm`, `WeighingTab`, `WeighingEntryForm`, `CollectionEvidenceDetails`, `PlannedRouteLayer`, `fixed-routes.tsx`, `audit-log.ts`) y columna de programación con "+N vehículos".

## Fase 5 — Portal
- [x] 5.1 `PortalAcceptDeliveryDialog` / "Proponer entrega": varios vehículos con vehículo, conductor, fecha, hora y residuos por vehículo; agregar/quitar vehículo.
- [x] 5.2 Detalle `/portal/:id`, "Programaciones enviadas", línea de tiempo (`portal-timeline.ts`), campana y `/portal/pesajes/:tripId` con N vehículos.

## Fase 6 — Verificación
- [x] 6.1 `pnpm check-types`, `pnpm --filter api test` (actualizando solo pruebas existentes afectadas) y lint de archivos tocados sin errores; `grep` sin referencias a `scheduledServiceId`/`scheduledVehicleId`/`scheduledPickup*`/`scheduledDriverName`/`scheduledDurationMinutes` en `WasteRequest`.
- [ ] 6.2 Revisión manual del usuario: criterios de aceptación 1–10.
