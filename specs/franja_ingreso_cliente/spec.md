# Franja de ingreso del vehículo del cliente

> Estado: **aprobado** (validado contra el código 2026-11-10). Plan: [`plan.md`](./plan.md) · Requisitos: [`tasks.md`](./tasks.md).
> Relacionado: [`aprobacion_programacion_cliente`](../aprobacion_programacion_cliente/spec.md), [`viajes_multiples_solicitud`](../viajes_multiples_solicitud/spec.md) (avance en kg), [`flota_cliente`](../flota_cliente/spec.md).

## Historia de usuario

Un cliente con flota propia entrega en planta los residuos de una solicitud. Hoy programa cada vehículo para una fecha y hora, Bioger aprueba y el vehículo entra una vez a báscula. Cuando termina el pesaje, esa programación queda usada: para volver a entrar, el cliente tiene que programar otra vez y esperar otra aprobación, aunque todavía falten kg de la misma solicitud.

Se necesita que el cliente programe **una sola vez** por vehículo una **franja de ingreso** (rango de fechas + horario diario), que Bioger la apruebe una vez, y que el vehículo pueda entrar a báscula **todas las veces que necesite** dentro de esa franja hasta completar los kg de la solicitud.

## Contexto técnico (estado actual)

### Propuesta y aprobación
- El cliente propone desde el portal una `WasteRequestDeliveryProposal` con viajes (`WasteRequestDeliveryProposalTrip`: vehículo, conductor, fecha, hora y residuos con cantidad opcional). Tipos:

| Tipo | Qué programa | Qué crea al aprobar | ¿Suma kg a la solicitud? |
|---|---|---|---|
| `ENTREGA_SOLICITUD` | Por vehículo: fecha + hora | Un `ScheduledService` por vehículo (`isClientDelivery`, `externalRequestId`) vía `WasteRequestsService.approveRequestDelivery` | Sí |
| `ENTREGA_ADICIONAL` | Igual, con solicitud de referencia | Un `ScheduledService` por vehículo (`referenceWasteRequestId`) | No |
| `ENTREGA_RECURRENTE` | Días de la semana, hora, desde/hasta, un vehículo | `FixedRoute` del cliente, que genera un `ScheduledService` por día marcado (`RouteScheduleService.materializeForDate`) | No |

- El comercial aprueba en `DeliveryProposalsService.approve` y puede ajustar vehículo, conductor, fecha y hora. Los cambios del cliente sobre algo aprobado son propuestas de reemplazo (`replacesScheduledServiceId` / `replacesFixedRouteId`).

### Báscula
- `PlateLookupService.clientFleetOf` muestra las entregas del vehículo con fecha de hoy o anterior (`findClientDeliveriesDue`). Las de días anteriores se ven como atrasadas.
- `DisposalTripsService.registerClientArrival` pasa **todas** esas entregas a `PENDIENTE_INGRESO` y abre el viaje (`ensureOpenTrip`). Sin entregas pendientes responde "No hay entrega programada para este vehículo." o "La llegada ya fue registrada.".
- La hora programada no se valida en ningún punto; solo cuenta la fecha.
- Entrada → `EN_PLANTA`; salida o descarga → `FINALIZADO`. Al finalizar, `SERVICE_COMPLETION_PORT` → `WasteRequestCompletionAdapter` → `WasteRequestProgressService.recomputeForServices`.
- Los kg declarados por residuo salen de la cantidad del servicio; si no se pueden convertir a kg, el operador los digita (`declaredKgSource = BASCULA`).

### Avance de la solicitud
- `WasteRequestProgressService.snapshot` suma `allocatedNetWeight` de los viajes `FINALIZADO` cuyos servicios tienen `externalRequestId` = solicitud, y cuenta servicios activos y pendientes.
- `decideProgressActions`:
  - Sin servicios activos → `pendienteDeProgramacion = true`.
  - Todos pesados con faltante → `pendienteDeProgramacion = true` + aviso `SHORTFALL` al comercial.
  - En tolerancia (`closeTolerancePercent`) → aviso `CLOSE_SUGGESTED`.
  - Primer pesaje → `EN_EJECUCION`.
- El cierre de la solicitud es manual.

### El problema en el código
Cada ingreso consume un `ScheduledService`. Después de pesar, el vehículo ya no tiene entregas pendientes, la solicitud queda `pendienteDeProgramacion` y el cliente tiene que proponer otra vez.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Qué es la franja | Por vehículo: **fecha desde, fecha hasta y horario diario** (hora inicio y hora fin) |
| Cuántos ingresos | **Ilimitados mientras falten kg** de la solicitud |
| Aprobación | Bioger aprueba **una vez por franja**; los ingresos dentro de ella no requieren otra aprobación |
| Llegada fuera de la franja | **Se permite con aviso** en báscula (no bloquea) |
| Kg completos antes de la fecha final | La franja **se cierra sola al 100 % de los kg pedidos** y deja de aceptar ingresos. Entre la tolerancia y el 100 % sigue abierta y el comercial recibe el aviso de cierre sugerido (el cierre de la solicitud sigue manual) |
| Franja vencida con faltante | El cliente **propone una nueva franja** y el comercial la aprueba otra vez |
| Vehículo sin franja vigente | **Se bloquea como hoy** ("No hay entrega programada para este vehículo.") |
| Alcance | La franja **reemplaza la entrega de la solicitud** (`ENTREGA_SOLICITUD`). La entrega adicional y la recurrente no cambian |
| Sumar vehículos con franja activa | Mientras la solicitud esté en curso y falten kg, el portal ofrece **"Agregar vehículo"**: propuesta nueva que el comercial aprueba; las franjas activas siguen igual |
| "Desde" ya pasado al aprobar | Se aprueba si **"hasta" es hoy o posterior**; no hace falta mover "desde" |

## Decisiones adicionales (a validar si no convienen)

- **Una franja por vehículo en la propuesta**: cada fila de vehículo de la propuesta trae su propia franja (desde, hasta, hora inicio, hora fin, conductor y residuos). Se mantiene el máximo de `DELIVERY_PROPOSAL_MAX_TRIPS` vehículos.
- **El ingreso se crea al llegar**: al aprobar, no se crean `ScheduledService`; se crea la franja. Cada llegada a báscula dentro de una franja vigente crea en ese momento un `ScheduledService` "ingreso" (`isClientDelivery`, `externalRequestId` = solicitud, `deliveryWindowId`, fecha de hoy) ya en `PENDIENTE_INGRESO`. Desde ahí, el pesaje, el tiquete, las evidencias, el reparto de kg y la línea de tiempo funcionan igual que hoy.
- **Residuos de la franja**: la franja guarda los residuos que trae el vehículo con una cantidad **estimada por ingreso** (opcional). Cada ingreso copia esos residuos. Si la cantidad no se puede convertir a kg, el operador digita los kg declarados como hoy.
- **Franja vigente**: estado `ACTIVA` y fecha hasta ≥ hoy (Bogotá). Antes de la fecha desde también es vigente, pero con aviso.
- **Aviso "fuera de franja"**: aparece si hoy es antes de la fecha desde o si la hora actual (Bogotá) está fuera del horario. Se muestra en la consulta de placa antes de registrar la llegada, queda marcado en el ingreso (`outsideWindow`) y en la auditoría. Se ve en el detalle del viaje y en el detalle de la solicitud.
- **Un ingreso abierto a la vez por vehículo**: se mantiene la regla actual de un viaje abierto por vehículo. Si el viaje está en `PENDIENTE_INGRESO`, una nueva llegada responde "La llegada ya fue registrada."; si está `EN_PLANTA`, responde "El vehículo sigue en planta. Registra la salida (o confirma la descarga) antes de una nueva llegada.". Un vehículo que pesa con tara (`ENTRADA_TARA`) solo puede volver a llegar cuando se confirme la descarga.
- **Módulos**: la franja vive en `route-scheduling` (como la ruta recurrente del cliente) y guarda la solicitud como `externalRequestId` + `label` (folio), sin relación Prisma a `WasteRequest`. Lo que necesita de `bioger-360` (kg entregados / pedidos para báscula) entra por un puerto nuevo `DELIVERY_WINDOW_PROGRESS_PORT` que implementa `scheduling-integration`. El job de vencimiento y el recálculo de avance viven en `bioger-360`, que llama al servicio de franjas exportado por `route-scheduling` (dirección permitida).
- **Validaciones heredadas de la entrega de la solicitud** (`assertDeliveryVehicles` / `assertDeliveryConfirmation`): el vehículo debe ser uno de los elegidos en la solicitud (`deliveryVehicleIds`) si los hay; vehículo y conductor de la flota activa del cliente; residuos solo de la solicitud; el rango desde/hasta dentro de las fechas de contrato **de la solicitud** cuando existen (`assertWithinContract`; sin fechas de contrato no se limita).
- **Fecha estimada de entrega**: al aprobar, `WasteRequest.deliveryDate` = el "desde" más temprano de las franjas aprobadas.
- **Consecutivo del ingreso**: cada ingreso toma `requestSequence` siguiente de la solicitud; si dos vehículos de la misma solicitud llegan a la vez y chocan con el único (`externalRequestId`, `requestSequence`), se reintenta.
- **Sin solaparse**: un vehículo no puede tener dos franjas `ACTIVA` que se crucen en fechas, aunque sean de solicitudes distintas, para que báscula no tenga que elegir a qué solicitud va el ingreso. Se valida al proponer y al aprobar.
- **Convive con lo demás**: si el vehículo llega con una franja vigente y además una entrega adicional o recurrente del día, la llegada toma ambas en el mismo viaje y el neto se reparte como hoy (proporcional a los kg declarados).
- **Kg completos**: la franja pasa a `COMPLETADA` cuando `deliveredKg ≥ requestedKg` (100 %). Se cierran todas las franjas `ACTIVA` de esa solicitud. El aviso `CLOSE_SUGGESTED` (tolerancia) no cambia. Si la solicitud no tiene kg pedidos conocidos (unidades que no convierten a kg), la franja solo termina por fecha, cancelación o cierre de la solicitud.
- **Agregar vehículo**: con la solicitud en curso (`PROGRAMADA` / `EN_EJECUCION`), con al menos una franja `ACTIVA` y sin kg completos, el cliente puede proponer otra `ENTREGA_SOLICITUD` con uno o más vehículos nuevos. Sigue la regla de una propuesta `ENTREGA_SOLICITUD` pendiente a la vez por solicitud (sin contar los cambios de franja).
- **"Desde" ya pasado**: al proponer, "desde" ≥ hoy. Al aprobar o editar, basta con "hasta" ≥ hoy.
- **Vencimiento**: un job diario (00:05, Bogotá) pasa a `VENCIDA` las franjas `ACTIVA` con fecha hasta < hoy y recalcula el avance de sus solicitudes. Báscula además trata como no vigente cualquier franja con fecha hasta < hoy, aunque el job no haya corrido.
- **Avance con franjas**: una franja `ACTIVA` cuenta como programación vigente. Mientras la solicitud tenga una franja `ACTIVA`, no queda `pendienteDeProgramacion` ni se envía `SHORTFALL` aunque todos los ingresos ya estén pesados. Cuando no queda ninguna franja `ACTIVA` y faltan kg → `pendienteDeProgramacion = true` + `SHORTFALL` al comercial, y el cliente ve "Proponer entrega" como hoy.
- **Aviso al cliente al vencer**: campana del portal "Tu franja de ingreso del vehículo <placa> venció. Faltan <kg> kg de la solicitud <folio>. Programa una nueva franja." (`ClientPortalNotification`). Sin correo.
- **Cambios**:
  - Cliente: "Solicitar cambio" sobre una franja `ACTIVA` crea una propuesta de reemplazo (`replacesDeliveryWindowId`). La franja actual sigue vigente hasta que se apruebe el reemplazo; al aprobarse, la actual pasa a `CANCELADA` y se crea la nueva.
  - Comercial: puede editar la franja directamente (fechas, horario, conductor, vehículo de la flota del cliente) y cancelarla con motivo desde el detalle de la solicitud, sin propuesta, como hoy reprograma la entrega.
- **Cancelación automática**: al pasar la solicitud a `CERRADA` o `RECHAZADA`, sus franjas `ACTIVA` pasan a `CANCELADA`.
- **Vista semanal y atrasos**: la franja no genera servicios por adelantado, así que no aparece como servicio en la vista semanal ni genera atrasos. Los ingresos realizados sí aparecen como servicios del día en que entraron.
- **Sin cambios**: recogidas con vehículos de Bioger (`confirmScheduling`), entrega adicional, entrega recurrente, permisos (`deliveryProposal:read/approve`).
- **Datos existentes**: no hay producción. Las entregas de solicitud ya aprobadas como servicio único siguen funcionando como hoy; no se migran a franja.

## Diseño de base de datos

### 1. Franja

```prisma
enum DeliveryWindowStatus {
  ACTIVA
  COMPLETADA
  VENCIDA
  CANCELADA
}

model ClientDeliveryWindow {
  id                String               @id @default(dbgenerated("uuidv7()")) @db.Uuid
  organizationId    String               @map("organization_id")
  externalRequestId String               @map("external_request_id") @db.Uuid
  label             String?              @map("label")
  clientId          String               @map("client_id") @db.Uuid
  vehicleId      String               @map("vehicle_id") @db.Uuid
  vehicle        Vehicle              @relation(fields: [vehicleId], references: [id], onDelete: Restrict)
  driverId       String               @map("driver_id") @db.Uuid
  driver         Drivers              @relation(fields: [driverId], references: [id], onDelete: Restrict)
  startDate      DateTime             @map("start_date") @db.Date
  endDate        DateTime             @map("end_date") @db.Date
  startTime      String               @map("start_time")
  endTime        String               @map("end_time")
  status         DeliveryWindowStatus @default(ACTIVA)
  closedAt       DateTime?            @map("closed_at")
  closedReason   String?              @map("closed_reason") @db.Text
  closedByUserId String?              @map("closed_by_user_id")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  wastes   ClientDeliveryWindowWaste[]
  services ScheduledService[]          @relation("DeliveryWindowServices")
  proposalTrip WasteRequestDeliveryProposalTrip? @relation("ProposalTripWindow")
  replacementProposals WasteRequestDeliveryProposal[] @relation("ProposalReplacesWindow")

  @@index([organizationId, vehicleId, status])
  @@index([externalRequestId, status])
  @@map("client_delivery_windows")
}

model ClientDeliveryWindowWaste {
  id                String               @id @default(dbgenerated("uuidv7()")) @db.Uuid
  windowId          String               @map("window_id") @db.Uuid
  window            ClientDeliveryWindow @relation(fields: [windowId], references: [id], onDelete: Cascade)
  wasteTypeId       String               @map("waste_type_id") @db.Uuid
  wasteType         TipoResiduo          @relation(fields: [wasteTypeId], references: [id], onDelete: Restrict)
  declaredQuantity  Decimal?             @map("declared_quantity") @db.Decimal(10, 2)
  measurementUnitId String?              @map("measurement_unit_id")

  @@unique([windowId, wasteTypeId])
  @@map("client_delivery_window_wastes")
}
```

- `startTime < endTime` y `startDate ≤ endDate` con `CHECK` en el SQL de la migración.
- Sin solaparse por vehículo: se valida en la aplicación con bloqueo (`SELECT … FOR UPDATE` sobre el vehículo) al aprobar y al editar.

### 2. Ingreso

`ScheduledService` gana:

```prisma
  deliveryWindowId String?               @map("delivery_window_id") @db.Uuid
  deliveryWindow   ClientDeliveryWindow? @relation("DeliveryWindowServices", fields: [deliveryWindowId], references: [id], onDelete: SetNull)
  outsideWindow    Boolean               @default(false) @map("outside_window")

  @@index([deliveryWindowId])
```

### 3. Propuesta

`WasteRequestDeliveryProposalTrip` gana el final de la franja (el inicio reutiliza `serviceDate`/`serviceTime` y `proposedDate`/`proposedTime`):

```prisma
  windowEndDate         DateTime? @map("window_end_date") @db.Date
  windowEndTime         String?   @map("window_end_time")
  proposedWindowEndDate DateTime? @map("proposed_window_end_date") @db.Date
  proposedWindowEndTime String?   @map("proposed_window_end_time")
  deliveryWindowId      String?   @unique @map("delivery_window_id") @db.Uuid
  deliveryWindow        ClientDeliveryWindow? @relation("ProposalTripWindow", fields: [deliveryWindowId], references: [id], onDelete: SetNull)
```

`WasteRequestDeliveryProposal` gana:

```prisma
  replacesDeliveryWindowId String?               @map("replaces_delivery_window_id") @db.Uuid
  replacesDeliveryWindow   ClientDeliveryWindow? @relation("ProposalReplacesWindow", fields: [replacesDeliveryWindowId], references: [id], onDelete: SetNull)
```

- Índice único parcial: una sola propuesta `PENDIENTE` por `replaces_delivery_window_id` (igual que los de servicio y ruta).
- El índice actual `delivery_proposals_pending_request_key` (una `ENTREGA_SOLICITUD` pendiente por solicitud) pasa a excluir también los cambios de franja: `… AND replaces_scheduled_service_id IS NULL AND replaces_delivery_window_id IS NULL`. Así el cliente puede pedir cambio de varias franjas a la vez y agregar un vehículo mientras tanto.
- En `ENTREGA_SOLICITUD` sin reemplazo de servicio, los cuatro campos de franja son obligatorios (validado en Zod y en la aplicación).

### 4. Esquemas compartidos
- La aceptación de la cotización (`applyClientDecision` → `delivery`) y "Proponer entrega" usan hoy `clientDeliveryPlanSchema` / `proposeRequestDeliverySchema` (`schemas/client-fleet.ts` y `schemas/delivery-proposal.ts`), compartidos con la reprogramación y la entrega adicional. Se agregan esquemas nuevos de franja (`clientDeliveryWindowVehicleSchema`, `clientDeliveryWindowPlanSchema`, `proposeRequestDeliveryWindowSchema`) en lugar de cambiar los existentes; la Fase 2 cambia el uso y la Fase 6 el portal.

## Alcance funcional

### 1. Propuesta de entrega de la solicitud (portal)
- Al aceptar la cotización con entrega en planta y en "Proponer entrega", cada fila de vehículo pide: vehículo, conductor, **desde**, **hasta**, **hora inicio**, **hora fin** y residuos con cantidad estimada por ingreso (opcional).
- Validaciones: desde ≥ hoy, hasta ≥ desde, hora fin > hora inicio, rango dentro de las fechas de contrato de la solicitud (si tiene), vehículo entre los elegidos en la solicitud (si los hay) y de la flota activa del cliente, residuos de la solicitud, sin cruce con otra franja `ACTIVA` del mismo vehículo, sin vehículos repetidos en la misma propuesta.
- "Agregar vehículo" en el detalle de la solicitud del portal cuando hay franja `ACTIVA` y faltan kg (mismo diálogo y validaciones).
- Texto de ayuda: "El vehículo podrá ingresar a báscula las veces que necesite dentro de estas fechas y este horario, hasta completar la cantidad de la solicitud."

### 2. Revisión del comercial (`/delivery-proposals`)
- `DeliveryProposalReviewForm` muestra y permite ajustar por vehículo desde, hasta, hora inicio, hora fin, vehículo y conductor; "Actual / Propuesto" en reemplazos.
- Al aprobar se crea una `ClientDeliveryWindow` `ACTIVA` por vehículo con sus residuos, se enlaza `trip.deliveryWindowId`, la solicitud queda `pendienteDeProgramacion = false` y `deliveryDate` = "desde" más temprano. Mismas revalidaciones que hoy (estado de la solicitud, Siesa, contrato, flota) más el cruce de franjas; "hasta" ≥ hoy basta aunque "desde" ya haya pasado.
- La aprobación de "Agregar vehículo" no exige `pendienteDeProgramacion` (la solicitud ya tiene franja activa).
- Reemplazo aprobado: la franja anterior pasa a `CANCELADA` ("Reemplazada por la programación <folio>") y se crea la nueva.

### 3. Báscula
- **Consulta de placa** (`PlateLookupPanel` / `PlateLookupService`): si el vehículo tiene una franja vigente, se muestra un bloque "Franja de ingreso" con la solicitud, desde/hasta, horario, ingresos realizados, kg entregados / pedidos (vía `DELIVERY_WINDOW_PROGRESS_PORT`) y, si aplica, el aviso "Fuera de franja: <motivo>" (antes de la fecha de inicio, o fuera del horario HH:mm–HH:mm). El botón "Registrar llegada" se muestra también cuando solo hay franja vigente (hoy solo aparece con entregas pendientes).
- **Registrar llegada** (`registerClientArrival`):
  1. Toma las entregas pendientes como hoy (adicionales, recurrentes, entregas de solicitud antiguas).
  2. Si el vehículo tiene una franja vigente, crea el ingreso (`ScheduledService` con `deliveryWindowId`, `externalRequestId`, `isClientDelivery`, fecha de hoy, hora de llegada, conductor de la franja, residuos copiados, `outsideWindow`) directamente en `PENDIENTE_INGRESO` con su resultado de ejecución, como hace hoy la llegada.
  3. Si no hay nada que tomar → mismos mensajes de hoy.
  4. Abre el viaje y registra auditoría con `deliveryWindowId` y `outsideWindow`.
- Franja `COMPLETADA`, `VENCIDA` o `CANCELADA` → no cuenta; si no hay otra cosa pendiente, se bloquea con "No hay entrega programada para este vehículo.".
- Entrada, salida, descarga, tiquete y evidencias no cambian.

### 4. Avance y cierre de la franja
- `WasteRequestProgressService`: las franjas `ACTIVA` cuentan como programación vigente (ver decisiones). Tras cada recálculo:
  - Si `requestedKg` es conocido y `deliveredKg ≥ requestedKg` → todas las franjas `ACTIVA` de la solicitud pasan a `COMPLETADA` ("Cantidad de la solicitud completada").
  - Si no queda franja `ACTIVA` ni servicio pendiente y hay faltante → `pendienteDeProgramacion = true` + `SHORTFALL` (como hoy).
- Job diario de vencimiento (`@Cron` 00:05 Bogotá): `ACTIVA` con `endDate < hoy` → `VENCIDA`, recálculo de avance y campana al cliente si hay faltante.
- Solicitud a `CERRADA`/`RECHAZADA` → franjas `ACTIVA` a `CANCELADA`.

### 5. Detalle interno de la solicitud
- `WasteRequestVehiclesSection` muestra las franjas: vehículo, conductor, desde/hasta, horario, estado, ingresos realizados (con tiquete, fecha, neto asignado y marca "Fuera de franja") y kg aportados.
- Acciones (con el permiso actual de reprogramar la entrega): "Editar franja" (desde, hasta, horario, vehículo, conductor, con las mismas validaciones) y "Cancelar franja" con motivo. No se puede editar ni cancelar una franja que no esté `ACTIVA`.

### 6. Portal del cliente
- Detalle de la solicitud: tarjeta por franja con vehículo, conductor, desde/hasta, horario, estado, ingresos realizados y kg entregados / pedidos. "Solicitar cambio" en franjas `ACTIVA` (propuesta de reemplazo; insignia "Cambio en revisión").
- Línea de tiempo: "Franja aprobada: puedes ingresar del <desde> al <hasta>, de <hora inicio> a <hora fin>." y un paso por ingreso pesado.
- Campana al vencer la franja con faltante.
- "Proponer entrega" aparece como hoy cuando la solicitud queda `pendienteDeProgramacion`.

## Fuera de alcance
- Franjas para entregas adicionales o recurrentes.
- Límite de vehículos por día en planta, cupos o turnos por hora.
- Bloquear la llegada fuera de la franja.
- Cierre automático de la solicitud (sigue manual).
- Mostrar franjas en la vista semanal de programación.

## Criterios de aceptación
1. El cliente propone una entrega con franja (desde, hasta, horario) por vehículo y el comercial la aprueba, con o sin ajustes.
2. Con la franja aprobada, el vehículo registra llegada, entrada y salida varias veces el mismo día y en días distintos sin nueva programación ni aprobación.
3. Cada ingreso suma kg a la solicitud; el avance se ve en el detalle interno y en el portal.
4. Al llegar a la tolerancia, el comercial recibe el aviso de cierre sugerido y el vehículo puede seguir entrando; al llegar al 100 % de los kg, las franjas pasan a `COMPLETADA` y una nueva llegada del vehículo se bloquea.
5. Una llegada antes de la fecha desde o fuera del horario se permite y queda marcada "Fuera de franja" en báscula, el ingreso y la auditoría.
6. Un vehículo sin franja vigente ni otras entregas se bloquea con el mensaje de hoy.
7. Al vencer la franja con faltante, pasa a `VENCIDA`, la solicitud queda pendiente de programación, el comercial recibe `SHORTFALL`, el cliente ve el aviso en la campana y puede proponer una nueva franja.
8. Mientras haya una franja `ACTIVA`, la solicitud no queda pendiente de programación ni se avisa faltante aunque todos los ingresos estén pesados.
9. No se aprueba ni se edita una franja que se cruce con otra `ACTIVA` del mismo vehículo.
10. El comercial edita o cancela una franja desde el detalle; el cliente solicita cambio y la franja actual sigue vigente hasta que se apruebe.
11. Cerrar o rechazar la solicitud cancela sus franjas activas.
12. Entrega adicional, recurrente y recogidas con vehículos de Bioger funcionan igual que antes.
13. Con una franja activa y kg pendientes, el cliente agrega otro vehículo desde el portal y el comercial lo aprueba.
14. Una propuesta cuya fecha "desde" ya pasó se aprueba si su "hasta" es hoy o posterior.
