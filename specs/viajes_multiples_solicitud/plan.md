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

---

# Plan: Etapa 2 — Avance en kg, reparto del neto, `EN_EJECUCION` y vigencia

Spec: [spec.md § Etapa 2](./spec.md) · Requisitos: [tasks.md § Etapa 2](./tasks.md) · Escenarios: [pruebas-etapa2.md](./pruebas-etapa2.md)

Orden pensado para no romper: primero datos y dominio puro con pruebas, luego báscula (reparto), luego bioger (avance/estado/avisos/cierre), luego vigencia, luego UI, y al final verificación a fondo antes de QA.

## Fase 7 — Datos y contratos compartidos
- [x] 7.1 Migración: `EN_EJECUCION` en `WasteRequestStatus`; enum `DeclaredKgSource`; `DisposalTripEntry.declaredKg/declaredKgSource/allocatedNetWeight`; `WasteRequestItem.requestedKg/deliveredKg`; `WasteRequest.requestedKg/deliveredKg/progressUpdatedAt/closeSuggestedAt/overageNotifiedAt/shortfallNotifiedAt`; `WasteRequestNotificationSettings.closeTolerancePercent` (default 5).
- [x] 7.2 `@repo/shared`: estado `EN_EJECUCION` (etiqueta, badge, transiciones, solo sistema), `isWasteRequestInProgress`; `declaredKg` en entrada de báscula; vista de entrada con kg declarados/fuente/asignados y sugerencia; `progress` en `WasteRequest`; `closeWasteRequestSchema`; `closeTolerancePercent` en configuración.

## Fase 8 — Dominio puro + pruebas automáticas
- [x] 8.1 `net-weight-allocation.ts`: `resolveDeclaredKg` y `allocateNetWeight` (proporcional, redondeo con residuo a la mayor).
- [x] 8.2 `waste-request-progress.ts`: `computeProgress` y `decideProgressActions`.
- [x] 8.3 Pruebas Jest de 8.1 y 8.2 (casos de la matriz: compartido, ruta fija, adicional, sin kg, redondeo, tolerancia 0/5, excedente, faltante, `requestedKg` nulo).

## Fase 9 — API: báscula (reparto)
- [x] 9.1 Ingreso: resolver kg declarados por entrada (conductor → cliente → operador), exigir los faltantes con mensaje por generador/residuo, guardar `declaredKg/declaredKgSource`, auditar cambios del operador; la vista de ingreso expone las sugerencias.
- [x] 9.2 Finalización (`registerExit`, `confirmUnload` con tara): repartir el neto en la misma transacción y exponerlo en detalle del viaje, resumen/exportación y tiquete PDF.

## Fase 10 — API: bioger-360 (avance, estado, avisos, cierre)
- [x] 10.1 `requestedKg` de ítems y solicitud al crear/editar (conversión a `KG`, `null` si no convierte) (sin script: datos de prueba desechables).
- [x] 10.2 `recomputeProgressForServices` reemplaza `closeForCompletedServices`/`closeIfFullyWeighed`: recalcula `deliveredKg` (solo servicios con `externalRequestId = id`), pasa a `EN_EJECUCION`, ajusta `pendienteDeProgramacion`, marca y envía avisos; `syncAfterServiceChange` sin cierre automático.
- [x] 10.3 Correos de avance (`CLOSE_SUGGESTED`, `OVERAGE`, `SHORTFALL`, `ALL_WEIGHED`) en `MailPort`/cola/Nodemailer a `commercialEmails`.
- [x] 10.4 Cierre manual `POST :id/close` (+ `changeStatus` a `CERRADA` por el mismo camino): motivo, bloqueo si hay vehículo en curso o en báscula, cancelar vehículos no ejecutados y propuestas pendientes, auditoría.
- [x] 10.5 `EN_EJECUCION` en todos los consumidores de `PROGRAMADA` (vehículos, propuestas, entregas del cliente, `ELIGIBLE_REFERENCE_STATUSES`, atraso, portal/línea de tiempo/campana, filtros, IA, exportaciones, revalidación Siesa) y `progress` en detalle/lista/portal.
- [x] 10.6 Configuración: `closeTolerancePercent` en GET/PATCH de la configuración de solicitudes.

## Fase 11 — API: vigencia del contrato
- [x] 11.1 `assertWithinContract` en `confirmScheduling`, agregar/reprogramar vehículo, aprobación de propuesta con ajustes y reprogramar entrega del cliente.
- [x] 11.2 Puerto `CLIENT_CONTRACT_COVERAGE_PORT` (route-scheduling) + adaptador en `scheduling-integration`; generación de servicios de ruta fija omite paradas fuera de vigencia (log + marca en vista semanal); advertencia en crear/editar ruta.

## Fase 12 — Web interna y portal
- [x] 12.1 Báscula: columna "Kg declarados" (prellenada, fuente, editable, obligatoria si vacía) en `WeighingEntryForm`; kg asignados en detalle del viaje.
- [x] 12.2 Detalle de solicitud: bloque **Avance** (barra con tolerancia, faltante/excedente, por residuo, por tiquete), banners de aviso y botón **Cerrar solicitud** con motivo.
- [x] 12.3 Lista/filtros/badges con `EN_EJECUCION` y % de avance; diálogo de programación con "Faltan X kg", capacidad de filas y error de vigencia por fila; vehículos gestionables en `EN_EJECUCION`.
- [x] 12.4 `/waste-requests/settings`: tolerancia (%); rutas fijas: advertencia de vigencia y marca "Fuera de vigencia" en vista semanal.
- [x] 12.5 Portal `/portal/:id`: avance (solicitado/llevado/faltante, por residuo y por tiquete) y estado "En ejecución" en lista y línea de tiempo.

## Fase 13 — Verificación a fondo (antes de QA)
- [x] 13.1 Script de datos de prueba (`apps/api/scripts/seed-etapa2.ts`, `pnpm --filter api db:seed:etapa2`): organización Bioger con báscula, vehículos con/sin tara y distintas capacidades, conductores, cliente con contrato vigente y otro sin contrato, solicitudes (kg convertibles y no convertibles), ruta fija con parada del cliente y entrega adicional, dejando servicios listos para recorrer la matriz.
- [x] 13.2 `pnpm check-types`, `pnpm --filter api test` (suite existente + pruebas nuevas de fase 8), lint de archivos tocados.
- [x] 13.3 Recorrido de la matriz [pruebas-etapa2.md](./pruebas-etapa2.md) en local con el script, registrando resultado por escenario.
- [ ] 13.4 Revisión manual del usuario: criterios de aceptación 1–16 de la Etapa 2.
