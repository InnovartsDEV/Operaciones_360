# Plan: Franja de ingreso del vehículo del cliente

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contratos compartidos
- [x] 1.1 Migración: enum `DeliveryWindowStatus`, tablas `client_delivery_windows` (solicitud como `external_request_id` + `label`, sin FK a `waste_requests`) y `client_delivery_window_wastes` con `CHECK` de fechas y horas, columnas nuevas en `scheduled_services` (`delivery_window_id`, `outside_window`), en `waste_request_delivery_proposal_trips` (fin de franja propuesto/final, `delivery_window_id`) y en `waste_request_delivery_proposals` (`replaces_delivery_window_id` con índice único parcial de pendiente); `delivery_proposals_pending_request_key` excluye los cambios de franja.
- [x] 1.2 `@repo/shared`: esquemas nuevos de franja (fila de vehículo con desde/hasta/hora inicio/hora fin, plan de aceptación, "Proponer entrega" / "Agregar vehículo", ajustes de aprobación con fin de franja, cambio de franja del cliente, edición y cancelación del comercial) sin quitar los actuales; tipos de franja, ingreso, bloque de báscula y progreso; mensajes y etiquetas de estado.

## Fase 2 — API: franjas
- [x] 2.1 Servicio de franjas en `route-scheduling` (crear, editar, cancelar, buscar vigente por vehículo, validar cruce con bloqueo, cerrar con estado) y puerto `DELIVERY_WINDOW_PROGRESS_PORT` con su adaptador en `scheduling-integration`.
- [x] 2.2 Propuestas: aceptación, "Proponer entrega" y "Agregar vehículo" con franja; aprobación de `ENTREGA_SOLICITUD` (crea franjas, enlaza viajes, `pendienteDeProgramacion = false`, `deliveryDate`, "hasta" ≥ hoy) y aprobación de cambio de franja.
- [x] 2.3 Endpoints del comercial: editar y cancelar franja desde la solicitud, con auditoría.

## Fase 3 — API: báscula
- [x] 3.1 Consulta de placa: bloque de franja vigente con ingresos, kg (puerto) y aviso fuera de franja.
- [x] 3.2 `registerClientArrival`: crear el ingreso de la franja vigente (`PENDIENTE_INGRESO`, residuos copiados, `outsideWindow`, reintento de consecutivo), convivir con entregas pendientes, mensaje de vehículo en planta, auditoría.

## Fase 4 — API: avance, vencimiento y cancelación
- [x] 4.1 `WasteRequestProgressService`/`decideProgressActions`: franjas `ACTIVA` como programación vigente y cierre de franjas a `COMPLETADA` al 100 % de los kg.
- [x] 4.2 Job diario de vencimiento en `bioger-360` con recálculo de avance y campana al cliente.
- [x] 4.3 Cancelación de franjas al cerrar o rechazar la solicitud.
- [x] 4.4 Detalle de la solicitud (interno y portal) expone franjas, ingresos y si se puede agregar vehículo.

## Fase 5 — Web interna
- [x] 5.1 `DeliveryProposalReviewForm`: franja por vehículo (desde, hasta, horario), Actual/Propuesto en cambios.
- [x] 5.2 `WasteRequestVehiclesSection`: franjas con ingresos, editar y cancelar.
- [x] 5.3 `PlateLookupPanel`: bloque "Franja de ingreso", aviso "Fuera de franja", botón "Registrar llegada" con solo franja; marca en el detalle del viaje.

## Fase 6 — Portal
- [x] 6.1 `PortalAcceptDeliveryDialog`, "Proponer entrega" y "Agregar vehículo": filas con desde, hasta, hora inicio, hora fin y texto de ayuda.
- [x] 6.2 Detalle de la solicitud: tarjetas de franja, "Solicitar cambio", línea de tiempo y aviso de vencimiento en la campana.

## Fase 7 — Verificación
- [ ] 7.1 `pnpm check-types` y `pnpm --filter api test` (actualizando solo las pruebas existentes afectadas) sin errores.
- [ ] 7.2 Revisión manual del usuario: criterios de aceptación 1–14.
