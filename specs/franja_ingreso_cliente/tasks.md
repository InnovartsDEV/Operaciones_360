# Requisitos EARS por tarea — Franja de ingreso del vehículo del cliente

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

### T1.1. Migración

- **T1.1-R1** (Ubicuo) El esquema deberá tener el enum `DeliveryWindowStatus` (`ACTIVA`, `COMPLETADA`, `VENCIDA`, `CANCELADA`) y las tablas `client_delivery_windows` y `client_delivery_window_wastes` con las columnas, relaciones e índices de la sección "Diseño de base de datos" de la spec; `client_delivery_windows` guarda la solicitud en `external_request_id` + `label` sin llave foránea a `waste_requests`.
- **T1.1-R1b** (Ubicuo) El índice `delivery_proposals_pending_request_key` deberá excluir las propuestas con `replaces_delivery_window_id` además de las que tienen `replaces_scheduled_service_id`.
- **T1.1-R2** (No deseado) Si se inserta una franja con `end_date < start_date` o `end_time <= start_time`, entonces la base de datos deberá rechazarla por `CHECK`.
- **T1.1-R3** (Ubicuo) `scheduled_services` deberá tener `delivery_window_id` (nullable, `SET NULL`, indexado) y `outside_window` (default `false`).
- **T1.1-R4** (Ubicuo) `waste_request_delivery_proposal_trips` deberá tener `window_end_date`, `window_end_time`, `proposed_window_end_date`, `proposed_window_end_time` y `delivery_window_id` único.
- **T1.1-R5** (Ubicuo) `waste_request_delivery_proposals` deberá tener `replaces_delivery_window_id` y un índice único parcial que impida dos propuestas `PENDIENTE` con el mismo valor.
- **T1.1-R6** (Ubicuo) Los servicios, propuestas, rutas y franjas ya existentes no deberán modificarse.
- **T1.1-R7** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración (los índices parciales se declaran en `schema.prisma` con `partialIndexes`, como el resto del repo; los `CHECK` solo en el SQL).

### T1.2. Esquemas compartidos

- **T1.2-R1** (Ubicuo) `@repo/shared` deberá exportar `clientDeliveryWindowVehicleSchema` (vehículo, conductor, `startDate`, `endDate`, `startTime`, `endTime`, residuos con cantidad estimada opcional), `clientDeliveryWindowPlanSchema` (aceptación) y `proposeRequestDeliveryWindowSchema` ("Proponer entrega" / "Agregar vehículo"), sin vehículos repetidos.
- **T1.2-R2** (No deseado) Si hasta < desde o hora fin ≤ hora inicio, entonces el esquema deberá rechazar la fila con "La fecha hasta no puede ser anterior a la fecha desde." o "La hora fin debe ser posterior a la hora inicio.".
- **T1.2-R3** (Ubicuo) `@repo/shared` deberá exportar el ajuste de aprobación con `windowEndDate`/`windowEndTime`, el cambio de franja del cliente (`requestDeliveryWindowChangeSchema`), la edición de franja del comercial (`updateDeliveryWindowSchema`) y la cancelación con motivo obligatorio (`cancelDeliveryWindowSchema`).
- **T1.2-R4** (Ubicuo) `@repo/shared` deberá exportar los tipos de franja (`ClientDeliveryWindow`: estado, solicitud, fechas, horario, vehículo, conductor, residuos, ingresos con tiquete, fecha, neto asignado y `outsideWindow`, motivo de cierre), el bloque de báscula (`PlateDeliveryWindow` con kg y aviso), los campos de franja en `DeliveryProposalTrip`/`DeliveryProposal`, las etiquetas `DELIVERY_WINDOW_STATUS_LABELS` y los mensajes de la spec.
- **T1.2-R4b** (Ubicuo) El DTO de propuesta de la API deberá llenar los campos nuevos del viaje (`windowEndDate`, `windowEndTime`, `proposedWindowEndDate`, `proposedWindowEndTime`, `deliveryWindowId`) y `replacesDeliveryWindowId`, y contar los cambios de franja en `isReplacement`.
- **T1.2-R5** (Ubicuo) Los esquemas y respuestas actuales no deberán cambiar en esta fase (salvo T1.2-R4b); las respuestas (consulta de placa, detalle interno y portal) incorporan los tipos nuevos en las tareas 3.1 y 4.4, y el uso de los esquemas nuevos en 2.2 y 6.1.
- **T1.2-R6** (Ubicuo) `ENTREGA_ADICIONAL` y `ENTREGA_RECURRENTE` deberán validarse igual que antes.
- **T1.2-R7** (Ubicuo) `@repo/shared`, `api` y `web` deberán compilar sin errores.

---

## Fase 2 — API: franjas

### T2.1. Servicio de franjas

- **T2.1-R1** (Ubicuo) El servicio de franjas deberá vivir en `route-scheduling` y no importar código de `bioger-360`; los kg de la solicitud deberán llegar por `DELIVERY_WINDOW_PROGRESS_PORT`, implementado en `bioger-360/scheduling-integration`.
- **T2.1-R2** (Evento) Cuando se cree una franja, el sistema deberá guardarla `ACTIVA` con sus residuos, validando que vehículo y conductor sean de la flota activa del cliente.
- **T2.1-R3** (No deseado) Si la franja se cruza en fechas con otra `ACTIVA` del mismo vehículo, entonces el sistema deberá rechazarla con 409 "El vehículo <placa> ya tiene una franja de ingreso del <desde> al <hasta>.", validando con bloqueo para evitar carreras.
- **T2.1-R4** (Ubicuo) El sistema deberá exponer la búsqueda de la franja vigente de un vehículo para una fecha: `ACTIVA` y `endDate ≥ fecha`.
- **T2.1-R5** (Ubicuo) El sistema deberá calcular si un momento está fuera de franja: fecha antes de `startDate` o hora (Bogotá) fuera de `startTime`–`endTime`.
- **T2.1-R6** (Ubicuo) El sistema deberá permitir pasar franjas `ACTIVA` a `COMPLETADA`, `VENCIDA` o `CANCELADA` con `closedAt`, `closedReason` y actor opcional, con actualización condicionada al estado `ACTIVA`.

### T2.2. Propuestas con franja

- **T2.2-R1** (Evento) Cuando el cliente cree una propuesta `ENTREGA_SOLICITUD` (al aceptar la cotización, "Proponer entrega" o "Agregar vehículo"), el sistema deberá guardar por viaje desde, hasta, hora inicio y hora fin (propuestos y finales).
- **T2.2-R2** (No deseado) Si desde < hoy, el rango sale de las fechas de contrato de la solicitud, el vehículo no está entre los elegidos en la solicitud (si los hay), un residuo no es de la solicitud o hay cruce con una franja `ACTIVA` del vehículo, entonces el sistema deberá rechazar la propuesta con 400/409 y el mensaje correspondiente.
- **T2.2-R2b** (Estado) Mientras la solicitud esté en curso, tenga una franja `ACTIVA` y no tenga los kg completos, el sistema deberá aceptar "Agregar vehículo" aunque la solicitud no esté `pendienteDeProgramacion`.
- **T2.2-R3** (Evento) Cuando el comercial apruebe una propuesta `ENTREGA_SOLICITUD`, el sistema deberá crear una franja `ACTIVA` por viaje con los valores finales (ajustados o propuestos), enlazar `trip.deliveryWindowId`, dejar la solicitud `pendienteDeProgramacion = false`, fijar `deliveryDate` al "desde" más temprano y no crear `ScheduledService`.
- **T2.2-R3b** (Estado) Mientras "hasta" sea hoy o posterior, la aprobación deberá aceptarse aunque "desde" ya haya pasado.
- **T2.2-R4** (Ubicuo) La aprobación deberá marcar `reviewAdjusted` si cambió alguno de: vehículo, conductor, desde, hasta, hora inicio u hora fin.
- **T2.2-R5** (Evento) Cuando se apruebe una propuesta con `replacesDeliveryWindowId`, el sistema deberá pasar la franja reemplazada a `CANCELADA` ("Reemplazada por la programación <folio>") y crear la nueva en la misma transacción; la validación de cruce deberá ignorar la franja reemplazada.
- **T2.2-R6** (No deseado) Si la franja a reemplazar ya no está `ACTIVA`, entonces el sistema deberá responder 409 con `DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE`.
- **T2.2-R7** (Ubicuo) Las aprobaciones y reemplazos de `ENTREGA_ADICIONAL` y `ENTREGA_RECURRENTE` deberán funcionar igual que antes.

### T2.3. Edición y cancelación por el comercial

- **T2.3-R1** (Evento) Cuando el comercial edite una franja `ACTIVA` desde la solicitud, el sistema deberá validar fechas, horario, contrato, flota y cruce, guardar los cambios y registrar auditoría `deliveryWindow.updated`.
- **T2.3-R2** (Evento) Cuando el comercial cancele una franja `ACTIVA` con motivo, el sistema deberá pasarla a `CANCELADA`, registrar auditoría `deliveryWindow.cancelled` y recalcular el avance de la solicitud.
- **T2.3-R3** (No deseado) Si la franja no está `ACTIVA`, entonces el sistema deberá responder 409 "La franja ya no se puede cambiar.".
- **T2.3-R4** (Ubicuo) Los endpoints deberán usar el mismo permiso que hoy permite reprogramar la entrega de la solicitud y quedar en el ámbito de la organización activa.

---

## Fase 3 — API: báscula

### T3.1. Consulta de placa

- **T3.1-R1** (Estado) Mientras el vehículo tenga una franja vigente, la consulta de placa deberá devolver la franja con solicitud (folio), desde, hasta, horario, ingresos realizados, kg entregados y kg pedidos.
- **T3.1-R2** (Estado) Mientras el momento de la consulta esté fuera de la franja, la respuesta deberá incluir el motivo del aviso ("Antes de la fecha de inicio (<desde>)" o "Fuera del horario <inicio>–<fin>").
- **T3.1-R3** (Ubicuo) Las franjas `COMPLETADA`, `VENCIDA`, `CANCELADA` o con `endDate` < hoy no deberán devolverse como vigentes.

### T3.2. Llegada con franja

- **T3.2-R1** (Evento) Cuando se registre la llegada de un vehículo con franja vigente, el sistema deberá crear un `ScheduledService` con `deliveryWindowId`, `externalRequestId` = solicitud, `isClientDelivery`, fecha de hoy, hora de llegada, conductor de la franja, residuos copiados de la franja y `outsideWindow` calculado, en `PENDIENTE_INGRESO` con `arrivedAt` y resultado de ejecución, igual que una llegada actual.
- **T3.2-R2** (Evento) Cuando el vehículo tenga además entregas pendientes del día (adicionales, recurrentes o de solicitud antiguas), el sistema deberá tomarlas en la misma llegada y el mismo viaje.
- **T3.2-R3** (No deseado) Si el vehículo tiene un viaje sin finalizar, entonces el sistema no deberá crear otro ingreso y deberá responder "La llegada ya fue registrada." (viaje en `PENDIENTE_INGRESO`) o "El vehículo sigue en planta. Registra la salida (o confirma la descarga) antes de una nueva llegada." (viaje `EN_PLANTA`).
- **T3.2-R3b** (No deseado) Si dos ingresos de la misma solicitud chocan en `requestSequence`, entonces el sistema deberá reintentar con el siguiente consecutivo.
- **T3.2-R4** (No deseado) Si el vehículo no tiene franja vigente ni entregas pendientes, entonces el sistema deberá responder "No hay entrega programada para este vehículo.".
- **T3.2-R5** (Ubicuo) La auditoría `disposalTrip.clientArrivalRegistered` deberá incluir `deliveryWindowId` y `outsideWindow`.
- **T3.2-R6** (Ubicuo) Entrada, salida, descarga, tiquete, evidencias y reparto de neto deberán funcionar para el ingreso igual que para cualquier entrega del cliente.
- **T3.2-R7** (Ubicuo) Dos llegadas concurrentes del mismo vehículo no deberán crear dos ingresos.

---

## Fase 4 — API: avance, vencimiento y cancelación

### T4.1. Avance con franjas

- **T4.1-R1** (Estado) Mientras la solicitud tenga una franja `ACTIVA`, `decideProgressActions` deberá dejar `pendienteDeProgramacion = false` y no emitir `SHORTFALL` ni `ALL_WEIGHED`.
- **T4.1-R2** (Evento) Cuando tras un recálculo `requestedKg` sea conocido y `deliveredKg ≥ requestedKg`, el sistema deberá pasar todas las franjas `ACTIVA` de la solicitud a `COMPLETADA` ("Cantidad de la solicitud completada").
- **T4.1-R2b** (Estado) Mientras `deliveredKg` esté entre el umbral de tolerancia y `requestedKg`, las franjas deberán seguir `ACTIVA` y el aviso `CLOSE_SUGGESTED` deberá emitirse como hoy.
- **T4.1-R3** (Estado) Mientras la solicitud no tenga franja `ACTIVA` ni servicios pendientes y tenga faltante, el sistema deberá dejarla `pendienteDeProgramacion = true` y emitir `SHORTFALL` una vez, como hoy.
- **T4.1-R4** (Ubicuo) Los ingresos de la franja deberán sumar `allocatedNetWeight` a `deliveredKg` de la solicitud.
- **T4.1-R5** (Ubicuo) Las pruebas existentes de `waste-request-progress` deberán actualizarse para el dato nuevo de franjas activas y seguir pasando.

### T4.2. Vencimiento

- **T4.2-R0** (Ubicuo) El job deberá vivir en `bioger-360` y usar el servicio de franjas exportado por `route-scheduling`.
- **T4.2-R1** (Evento) Cuando se ejecute el job diario (00:05, `America/Bogota`), el sistema deberá pasar a `VENCIDA` las franjas `ACTIVA` con `endDate` < hoy y recalcular el avance de sus solicitudes.
- **T4.2-R2** (Evento) Cuando una franja venza y su solicitud tenga faltante, el sistema deberá crear una notificación en la campana del portal con placa, kg faltantes y folio.
- **T4.2-R3** (No deseado) Si el job falla con una franja, entonces el sistema deberá registrar el error y seguir con las demás.

### T4.3. Cancelación por estado de la solicitud

- **T4.3-R1** (Evento) Cuando la solicitud pase a `CERRADA` o `RECHAZADA`, el sistema deberá pasar sus franjas `ACTIVA` a `CANCELADA` con el motivo del cambio de estado.
- **T4.3-R2** (Evento) Cuando la solicitud pase a `CERRADA` o `RECHAZADA`, el sistema deberá cancelar las propuestas `PENDIENTE` de reemplazo de sus franjas.

### T4.4. Detalles

- **T4.4-R1** (Ubicuo) El detalle interno de la solicitud deberá devolver sus franjas con ingresos (tiquete, fecha, neto asignado, `outsideWindow`) y kg aportados.
- **T4.4-R2** (Ubicuo) El detalle del portal deberá devolver las mismas franjas (sin datos internos), si cada una tiene un cambio en revisión y si el cliente puede agregar vehículo.

---

## Fase 5 — Web interna

### T5.1. Revisión de propuestas

- **T5.1-R1** (Estado) Mientras la propuesta sea `ENTREGA_SOLICITUD`, `DeliveryProposalReviewForm` deberá mostrar y permitir ajustar por vehículo desde, hasta, hora inicio y hora fin.
- **T5.1-R2** (Estado) Mientras la propuesta sea un reemplazo de franja, el formulario deberá mostrar "Actual" y "Propuesto".
- **T5.1-R3** (No deseado) Si hasta < desde u hora fin ≤ hora inicio, entonces el formulario deberá mostrar el error y no enviar.

### T5.2. Franjas en el detalle de la solicitud

- **T5.2-R1** (Ubicuo) `WasteRequestVehiclesSection` deberá listar las franjas con vehículo, conductor, desde/hasta, horario, estado, ingresos y kg aportados.
- **T5.2-R2** (Opcional) Donde el usuario tenga el permiso de reprogramar la entrega, el detalle deberá ofrecer "Editar franja" y "Cancelar franja" (motivo obligatorio) solo en franjas `ACTIVA`.
- **T5.2-R3** (Ubicuo) Los ingresos fuera de franja deberán mostrar la marca "Fuera de franja".

### T5.3. Báscula

- **T5.3-R1** (Estado) Mientras la placa consultada tenga franja vigente, `PlateLookupPanel` deberá mostrar el bloque "Franja de ingreso" con solicitud, fechas, horario, ingresos y kg entregados / pedidos.
- **T5.3-R2** (Estado) Mientras la llegada esté fuera de la franja, el panel deberá mostrar el aviso "Fuera de franja: <motivo>" sin bloquear "Registrar llegada".
- **T5.3-R2b** (Estado) Mientras el vehículo tenga franja vigente aunque no tenga entregas pendientes, el panel deberá mostrar "Registrar llegada".
- **T5.3-R3** (Ubicuo) El detalle del viaje deberá mostrar la marca "Fuera de franja" en el ingreso que la tenga.

---

## Fase 6 — Portal

### T6.1. Propuesta con franja

- **T6.1-R0** (Estado) Mientras la solicitud tenga franja `ACTIVA` y falten kg, el detalle del portal deberá ofrecer "Agregar vehículo" con el mismo diálogo.
- **T6.1-R1** (Ubicuo) `PortalAcceptDeliveryDialog`, "Proponer entrega" y "Agregar vehículo" deberán pedir por vehículo: vehículo, conductor, desde, hasta, hora inicio, hora fin y residuos con cantidad estimada por ingreso opcional.
- **T6.1-R2** (Ubicuo) El diálogo deberá mostrar el texto de ayuda de la spec.
- **T6.1-R3** (No deseado) Si desde < hoy, hasta < desde u hora fin ≤ hora inicio, entonces el diálogo deberá mostrar el error y no enviar.

### T6.2. Detalle del portal

- **T6.2-R1** (Ubicuo) El detalle de la solicitud deberá mostrar una tarjeta por franja con vehículo, conductor, desde/hasta, horario, estado, ingresos y kg entregados / pedidos.
- **T6.2-R2** (Estado) Mientras la franja esté `ACTIVA` y sin cambio en revisión, la tarjeta deberá ofrecer "Solicitar cambio"; con cambio en revisión deberá mostrar la insignia "Cambio en revisión".
- **T6.2-R3** (Ubicuo) La línea de tiempo deberá mostrar "Franja aprobada: puedes ingresar del <desde> al <hasta>, de <hora inicio> a <hora fin>." y un paso por ingreso pesado.
- **T6.2-R4** (Ubicuo) La campana deberá mostrar el aviso de franja vencida con faltante.

---

## Fase 7 — Verificación

### T7.1. Tipos y pruebas

- **T7.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T7.1-R2** (Ubicuo) `pnpm --filter api test` deberá pasar, actualizando solo las pruebas existentes afectadas, sin escribir pruebas nuevas.

### T7.2. Revisión manual

- **T7.2-R1** (Ubicuo) El usuario deberá validar en la aplicación los criterios de aceptación 1–14 de la spec.
