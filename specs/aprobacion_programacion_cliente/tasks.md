# Requisitos EARS por tarea — Aprobación de la programación de entregas del cliente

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

- **T1.1-R1** (Ubicuo) El esquema deberá tener los enums `DeliveryProposalKind` (`ENTREGA_SOLICITUD`, `ENTREGA_ADICIONAL`, `ENTREGA_RECURRENTE`) y `DeliveryProposalStatus` (`PENDIENTE`, `APROBADA`, `RECHAZADA`, `CANCELADA`).
- **T1.1-R2** (Ubicuo) El esquema deberá tener las tablas `waste_request_delivery_proposals`, `waste_request_delivery_proposal_trips`, `waste_request_delivery_proposal_trip_wastes` y `delivery_proposal_counters` con las columnas, relaciones e índices de la sección "Diseño de base de datos" de la spec.
- **T1.1-R3** (Ubicuo) `waste_request_delivery_proposal_trips.scheduled_service_id` y `waste_request_delivery_proposals.created_fixed_route_id` deberán ser únicos.
- **T1.1-R4** (Ubicuo) La base de datos deberá tener índices únicos parciales que impidan dos propuestas `PENDIENTE` de `ENTREGA_SOLICITUD` sin reemplazo para la misma solicitud, dos `PENDIENTE` con el mismo `replaces_scheduled_service_id` y dos `PENDIENTE` con el mismo `replaces_fixed_route_id`.
- **T1.1-R5** (Evento) Cuando se aplique la migración, el sistema deberá crear una propuesta `ENTREGA_SOLICITUD` `PENDIENTE` con un viaje (vehículo principal, conductor, fecha y hora) por cada solicitud `BLOQUEADA` que tenga `delivery_driver_id`, `delivery_date` y `delivery_time`, con folio consecutivo por organización y el contador actualizado.
- **T1.1-R6** (Evento) Cuando se aplique la migración, el sistema deberá eliminar `waste_requests.delivery_driver_id` y `delivery_time` después del backfill, conservando `delivery_date` (fecha estimada), `delivery_vehicle_ids` y `delivery_principal_vehicle_id`.
- **T1.1-R7** (Ubicuo) Los servicios, entregas adicionales y rutas recurrentes ya existentes no deberán modificarse ni recibir propuestas retroactivas.
- **T1.1-R8** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración (los índices parciales se declaran solo en el SQL de la migración).

### T1.2. Esquemas compartidos

- **T1.2-R1** (Ubicuo) `@repo/shared` deberá exportar desde `schemas/delivery-proposal.ts` los esquemas Zod de creación de propuesta, viaje, residuo de viaje, ajustes de aprobación, rechazo, cancelación, reemplazo y las respuestas de lista, detalle y contador.
- **T1.2-R2** (No deseado) Si una propuesta trae más de un viaje o ninguno, entonces el esquema deberá rechazarla.
- **T1.2-R3** (No deseado) Si se rechaza una propuesta sin motivo (vacío tras `trim`), entonces el esquema deberá rechazar la petición.
- **T1.2-R4** (Estado) Mientras el tipo sea `ENTREGA_RECURRENTE`, el esquema deberá exigir días de la semana y vigencia (desde ≤ hasta) y no exigir fecha en el viaje.
- **T1.2-R5** (Estado) Mientras el tipo sea `ENTREGA_ADICIONAL` o `ENTREGA_RECURRENTE`, el esquema deberá exigir cantidad y unidad en cada residuo; en `ENTREGA_SOLICITUD` deberán ser opcionales.
- **T1.2-R6** (No deseado) Si un reemplazo trae `replacesScheduledServiceId` y `replacesFixedRouteId` a la vez o ninguno, entonces el esquema deberá rechazarlo.
- **T1.2-R7** (Ubicuo) `@repo/shared` deberá compilar sin errores.

### T1.3. Permiso

- **T1.3-R1** (Ubicuo) `customStatement` deberá incluir `deliveryProposal: ['read', 'approve']`.
- **T1.3-R2** (Ubicuo) `adminPermissions` y `comercialPermissions` deberán incluir `deliveryProposal: ['read', 'approve']`; `memberPermissions` no.
- **T1.3-R3** (Ubicuo) La matriz de permisos de `/roles` deberá mostrar el recurso nuevo sin cambios de UI.

---

## Fase 2 — API: núcleo de propuestas

### T2.1. Creación, lectura y cancelación

- **T2.1-R1** (Evento) Cuando se cree una propuesta, el sistema deberá asignar el siguiente folio `PRG-NNNNNN` de la organización con `DeliveryProposalCounter` dentro de la transacción.
- **T2.1-R2** (Evento) Cuando se cree una propuesta, el sistema deberá guardar en el viaje los valores vigentes y una copia idéntica en `proposed*`.
- **T2.1-R3** (No deseado) Si el vehículo o el conductor no pertenecen a la flota activa del cliente, entonces el sistema deberá rechazar la propuesta con 404 (mismo criterio que `assertFleetOwnership`).
- **T2.1-R4** (No deseado) Si la fecha es anterior a hoy (Bogotá), queda fuera de la vigencia del contrato o algún residuo no es de la solicitud de referencia, entonces el sistema deberá rechazar la propuesta con 400 y el mensaje actual de cada validación.
- **T2.1-R5** (No deseado) Si ya existe una propuesta `PENDIENTE` para el mismo objetivo (entrega de la misma solicitud, mismo servicio o misma ruta a reemplazar), entonces el sistema deberá rechazar la nueva con 409 "Ya tienes una programación en revisión para esta entrega.", también ante `P2002` por concurrencia.
- **T2.1-R6** (Evento) Cuando el cliente cancele una propuesta `PENDIENTE` propia, el sistema deberá pasarla a `CANCELADA` con `cancelledAt` y el motivo opcional.
- **T2.1-R7** (No deseado) Si la propuesta a cancelar no está `PENDIENTE`, entonces el sistema deberá responder 409 "Esta programación ya fue revisada.".
- **T2.1-R8** (Ubicuo) El cliente solo deberá poder leer y cancelar propuestas de sus `ClientPortalAccount`; las demás deberán responder 404.
- **T2.1-R9** (Ubicuo) Crear una propuesta no deberá crear `ScheduledService` ni `FixedRoute`.

### T2.2. Aprobación y rechazo

- **T2.2-R1** (Evento) Cuando se apruebe una propuesta, el sistema deberá aplicar los ajustes recibidos sobre los valores vigentes del viaje (y días/vigencia en recurrente) y marcar `reviewAdjusted` si alguno difiere de lo propuesto.
- **T2.2-R2** (Evento) Cuando se apruebe una propuesta, el sistema deberá revalidar flota activa del cliente, fecha ≥ hoy, contrato vigente y residuos de la solicitud con los valores finales.
- **T2.2-R3** (Evento) Cuando se apruebe una `ENTREGA_SOLICITUD`, el sistema deberá crear el servicio con `ClientDeliveriesService.scheduleForRequest`, guardar `scheduledServiceId` en el viaje y dejar `pendienteDeProgramacion = false`.
- **T2.2-R4** (No deseado) Si la solicitud de una `ENTREGA_SOLICITUD` no está `PROGRAMADA` con `pendienteDeProgramacion = true`, entonces el sistema deberá rechazar la aprobación con 409 y la propuesta deberá seguir `PENDIENTE`.
- **T2.2-R5** (Evento) Cuando se apruebe una `ENTREGA_ADICIONAL`, el sistema deberá crear el servicio con `scheduleAdditional` y guardar `scheduledServiceId`.
- **T2.2-R6** (Evento) Cuando se apruebe una `ENTREGA_RECURRENTE`, el sistema deberá crear la ruta con `ClientRecurringDeliveriesService.create` y guardar `createdFixedRouteId`.
- **T2.2-R7** (Evento) Cuando se apruebe o rechace, el sistema deberá cambiar el estado solo si la propuesta sigue `PENDIENTE` (actualización condicionada en la misma transacción que la creación del servicio o ruta) y guardar `reviewedByMemberId` y `reviewedAt`.
- **T2.2-R8** (No deseado) Si la propuesta ya no está `PENDIENTE`, entonces el sistema deberá responder 409 "Esta programación ya fue revisada." sin crear servicios ni rutas.
- **T2.2-R9** (No deseado) Si falla cualquier validación o la creación del servicio o ruta, entonces el sistema deberá responder el error (400/404/409) sin cambiar el estado de la propuesta.
- **T2.2-R10** (Evento) Cuando se rechace, el sistema deberá guardar `rejectionReason` y pasar a `RECHAZADA` sin tocar la solicitud.
- **T2.2-R11** (Ubicuo) Aprobar, rechazar y cancelar deberán registrar auditoría `DeliveryProposal`.

### T2.3. Reemplazos

- **T2.3-R1** (Evento) Cuando se apruebe un reemplazo de servicio, el sistema deberá actualizar fecha, hora, vehículo y conductor de `replacesScheduledServiceId` con la lógica de reprogramación existente y no llenar `scheduledServiceId` en el viaje del reemplazo.
- **T2.3-R2** (Evento) Cuando se apruebe un reemplazo de ruta, el sistema deberá terminar la ruta anterior el día antes de `recurringFrom` (o hoy si ya llegó), crear la nueva y guardar `createdFixedRouteId`.
- **T2.3-R3** (No deseado) Si el servicio a reemplazar está `EN_RUTA` o posterior o `CANCELADO`, o la ruta está `TERMINADA`, entonces el sistema deberá responder 409 "El servicio ya no se puede cambiar." y la propuesta deberá seguir `PENDIENTE`.
- **T2.3-R4** (Estado) Mientras un reemplazo esté `PENDIENTE` o sea `RECHAZADA`, el servicio o la ruta original deberán seguir sin cambios.
- **T2.3-R5** (Ubicuo) `route-scheduling` no deberá importar código de `bioger-360` para soportar reemplazos.

### T2.4. API interna

- **T2.4-R1** (Ubicuo) `GET /api/delivery-proposals` deberá listar las propuestas de la organización activa con filtros `status`, `kind`, `clientId`, `wasteRequestId`, `search` (folio de propuesta o de solicitud) y paginación; pendientes de más antiguas a más recientes, el resto al revés.
- **T2.4-R2** (Ubicuo) `GET /api/delivery-proposals/pending-count` deberá devolver la cantidad de propuestas `PENDIENTE` de la organización activa.
- **T2.4-R3** (Evento) Cuando se consulte el detalle de un reemplazo, el sistema deberá incluir los valores actuales del servicio o ruta a reemplazar.
- **T2.4-R4** (Ubicuo) Lectura deberá exigir `deliveryProposal:read`; aprobar y rechazar, `deliveryProposal:approve`.
- **T2.4-R5** (No deseado) Si la propuesta es de otra organización, entonces el sistema deberá responder 404.

---

## Fase 3 — API: integración con los flujos actuales

### T3.1. Aceptación y revalidación

- **T3.1-R1** (Evento) Cuando el cliente acepte una cotización sin recogida con `delivery`, el sistema deberá crear una propuesta `ENTREGA_SOLICITUD` `PENDIENTE` con los residuos de los ítems de la solicitud y no llamar a `scheduleForRequest`.
- **T3.1-R2** (Estado) Mientras el cliente esté verificado, la aceptación deberá dejar la solicitud `PROGRAMADA` con `pendienteDeProgramacion = true`.
- **T3.1-R3** (Estado) Mientras el cliente no esté verificado, la aceptación deberá dejar la solicitud `BLOQUEADA` como hoy y la propuesta `PENDIENTE`.
- **T3.1-R4** (Evento) Cuando la revalidación pase una solicitud sin recogida a `PROGRAMADA`, el sistema deberá dejar `pendienteDeProgramacion = true` y no crear el servicio.
- **T3.1-R5** (Evento) Cuando el cliente use `POST .../requests/:id/delivery-proposal`, el sistema deberá crear una propuesta `ENTREGA_SOLICITUD` sin volver a aplicar la decisión de la cotización.
- **T3.1-R6** (No deseado) Si la solicitud no está `PROGRAMADA` (o `BLOQUEADA` de cliente nuevo) con `pendienteDeProgramacion = true`, entonces "Proponer entrega" deberá responder 409.

### T3.2. Portal: entregas, reemplazos y lista

- **T3.2-R1** (Evento) Cuando el cliente use `POST .../deliveries`, el sistema deberá crear una propuesta `ENTREGA_ADICIONAL` con las validaciones actuales y no crear el servicio.
- **T3.2-R2** (Evento) Cuando el cliente use `POST .../deliveries/recurring`, el sistema deberá crear una propuesta `ENTREGA_RECURRENTE` y no crear la ruta.
- **T3.2-R3** (Evento) Cuando el cliente use `POST .../delivery-proposals/replacements`, el sistema deberá crear un reemplazo del mismo tipo que el servicio o ruta original, solo si es de una entrega del propio cliente en estado modificable.
- **T3.2-R4** (Ubicuo) `GET .../delivery-proposals` deberá devolver las propuestas del cliente `PENDIENTE` y las decididas en los últimos 90 días, con valores propuestos y aprobados.
- **T3.2-R5** (Evento) Cuando el cliente pause, reanude o termine una ruta recurrente, el sistema deberá aplicar la acción sin propuesta, como hoy, y avisar al comercial.
- **T3.2-R6** (Ubicuo) La lista de servicios del portal deberá indicar por servicio y por ruta si tiene un reemplazo `PENDIENTE`.

### T3.3. Cancelación automática

- **T3.3-R1** (Evento) Cuando una solicitud pase a `RECHAZADA`, el sistema deberá pasar a `CANCELADA` todas sus propuestas `PENDIENTE` (incluidas adicionales/recurrentes con esa referencia); cuando pase a `CERRADA`, solo las `ENTREGA_SOLICITUD`, con `cancelReason` "Solicitud <estado>".
- **T3.3-R2** (Ubicuo) La cancelación automática no deberá enviar avisos.
- **T3.3-R3** (No deseado) Si la cancelación automática falla, entonces el cambio de estado de la solicitud deberá conservarse y el error deberá registrarse en el log.

### T3.4. Avisos

- **T3.4-R1** (Evento) Cuando se cree una propuesta (incluye reemplazo), el sistema deberá encolar un correo al comercial asignado a la solicitud o, si no hay, a los destinatarios actuales del aviso de entrega adicional, con enlace a `/delivery-proposals`.
- **T3.4-R2** (Evento) Cuando se apruebe una propuesta, el sistema deberá crear una notificación de campana y encolar un correo a las cuentas del portal del cliente, indicando "aprobada con cambios" y lo aprobado si `reviewAdjusted`.
- **T3.4-R3** (Evento) Cuando se rechace una propuesta, el sistema deberá crear campana y correo al cliente con el motivo.
- **T3.4-R4** (Evento) Cuando el cliente cancele una propuesta o pause/reanude/termine una ruta, el sistema deberá encolar un correo al comercial.
- **T3.4-R5** (Ubicuo) Los correos deberán enviarse por la cola de `MailPort` con métodos nuevos y plantillas con la marca Bioger 360.
- **T3.4-R6** (No deseado) Si el encolado de un aviso falla, entonces la operación principal deberá conservarse y el error deberá registrarse en el log.
- **T3.4-R7** (Ubicuo) El aviso de "entrega programada" que hoy se envía al crear la entrega adicional deberá reemplazarse por el aviso de propuesta nueva.

### T3.5. Detalle de la solicitud

- **T3.5-R1** (Ubicuo) El detalle de la solicitud (interno y portal) deberá exponer la propuesta `ENTREGA_SOLICITUD` vigente (la última no cancelada) con estado, valores propuestos y aprobados y motivo de rechazo, en lugar de `deliveryDriverId/Date/Time`.
- **T3.5-R2** (Ubicuo) El detalle interno deberá exponer también las propuestas adicionales y recurrentes que referencian la solicitud.
- **T3.5-R3** (Ubicuo) Ningún código deberá leer las columnas eliminadas `deliveryDriverId` ni `deliveryTime`.

---

## Fase 4 — Web interna

### T4.1. Página "Programaciones por aprobar"

- **T4.1-R1** (Ubicuo) La ruta `/delivery-proposals` deberá llamar a `requirePermission(queryClient, 'deliveryProposal', 'read')` en `beforeLoad`.
- **T4.1-R2** (Ubicuo) `NAV_GROUPS` deberá incluir "Programaciones por aprobar" en COMERCIAL con `resource: 'deliveryProposal'`, oculto sin permiso.
- **T4.1-R3** (Estado) Mientras haya propuestas pendientes, el enlace del menú deberá mostrar el contador de `pending-count`.
- **T4.1-R4** (Ubicuo) La página deberá tener pestañas Pendientes e Historial, filtros por tipo, cliente y búsqueda, y la tabla con las columnas de F5 de la spec.
- **T4.1-R5** (Ubicuo) La tabla deberá usar `MotionTableBody`/`MotionTableRow` y el patrón de diálogo de la página para abrir la revisión.

### T4.2. Formulario de revisión

- **T4.2-R1** (Ubicuo) `components/forms/DeliveryProposalReviewForm.tsx` deberá mostrar datos de la propuesta, residuos, observaciones y, en reemplazos, columnas Actual / Propuesto.
- **T4.2-R2** (Ubicuo) El formulario deberá permitir ajustar fecha, hora, vehículo y conductor (solo flota activa del cliente) y, en recurrente, días y vigencia.
- **T4.2-R3** (Evento) Cuando se pulse "Rechazar", el formulario deberá exigir motivo antes de enviar.
- **T4.2-R4** (Evento) Cuando la API responda error, el formulario deberá mostrar el mensaje y permanecer abierto.
- **T4.2-R5** (Evento) Cuando se apruebe o rechace con éxito, el sistema deberá cerrar el diálogo e invalidar la lista, el contador y el detalle de la solicitud.
- **T4.2-R6** (Estado) Mientras el miembro no tenga `deliveryProposal:approve` o la propuesta no esté `PENDIENTE`, el formulario deberá mostrarse en solo lectura sin botones de decisión.

### T4.3. Detalle de la solicitud

- **T4.3-R1** (Ubicuo) El detalle interno de la solicitud deberá mostrar el bloque "Programaciones del cliente" con las propuestas de la solicitud y acceso a su revisión.
- **T4.3-R2** (Estado) Mientras la solicitud tenga una propuesta de entrega pendiente, el detalle deberá indicar "Esperando aprobación" en lugar de los datos del servicio.

---

## Fase 5 — Portal

### T5.1. Aceptación y "Proponer entrega"

- **T5.1-R1** (Ubicuo) `PortalAcceptDeliveryDialog` deberá decir "Bioger revisará y confirmará tu entrega.".
- **T5.1-R2** (Estado) Mientras la última propuesta de entrega de la solicitud esté `RECHAZADA`, el detalle deberá mostrar el motivo y el botón "Proponer entrega", que abre el mismo diálogo y llama al endpoint de T3.1-R5.

### T5.2. Programaciones enviadas

- **T5.2-R1** (Ubicuo) "Entregas en planta" deberá mostrar la tabla "Programaciones enviadas" con folio, tipo, solicitud, fecha/hora (o días), vehículo, conductor y estado.
- **T5.2-R2** (Ubicuo) Los estados deberán mostrarse como Pendiente, Aprobada, Aprobada con cambios (con lo propuesto vs lo aprobado), Rechazada (con motivo) y Cancelada.
- **T5.2-R3** (Evento) Cuando el cliente cancele una pendiente, el sistema deberá pedir confirmación con motivo opcional e invalidar la tabla.
- **T5.2-R4** (Evento) Cuando el cliente envíe una entrega adicional o recurrente, el sistema deberá mostrar "Enviamos tu entrega a Bioger para aprobación.".

### T5.3. Solicitar cambio

- **T5.3-R1** (Estado) Mientras un servicio de entrega del cliente esté `PROGRAMADO` o `CONFIRMADO`, o una ruta recurrente esté `ACTIVA` o `PAUSADA`, el portal deberá ofrecer "Solicitar cambio" con el formulario prellenado.
- **T5.3-R2** (Estado) Mientras exista un reemplazo `PENDIENTE`, la fila deberá mostrar "Cambio en revisión" y deshabilitar "Solicitar cambio".

### T5.4. Detalle y línea de tiempo

- **T5.4-R1** (Estado) Mientras la propuesta de entrega esté `PENDIENTE`, el paso "Programada" deberá decir "Esperando aprobación de Bioger.".
- **T5.4-R2** (Estado) Mientras la última propuesta esté `RECHAZADA`, el paso "Programada" deberá decir "Bioger no aprobó la entrega: <motivo>.".
- **T5.4-R3** (Estado) Mientras la propuesta esté `APROBADA`, el paso deberá mostrar fecha y hora del servicio como hoy.
- **T5.4-R4** (Ubicuo) El bloque de entrega del detalle deberá tomar los datos de la propuesta vigente.

---

## Fase 6 — Verificación

### T6.1. Verificación automática

- **T6.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados deberán terminar sin errores.
- **T6.1-R2** (Ubicuo) Solo se deberán actualizar las pruebas existentes que se rompan; no se escriben pruebas nuevas.

### T6.2. Revisión manual

- **T6.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–11 de la spec.
