# Viajes múltiples por solicitud

> Estado: **Etapa 1 (varios vehículos) en curso** — ver [plan.md](./plan.md) y [tasks.md](./tasks.md). La Etapa 2 (avance en kg, reparto del neto, cierre por faltante, `EN_EJECUCION`, vigencia de contrato) sigue **en pausa** y se conserva abajo como diseño de referencia. La aprobación de propuestas vive en [`aprobacion_programacion_cliente`](../aprobacion_programacion_cliente/spec.md), fuente de verdad del modelo de propuesta.

---

# Etapa 1 — Varios vehículos por solicitud

## Historia de usuario

1. **Bioger con varios vehículos**: como comercial, al programar la recolección de una solicitud quiero asignar varios vehículos (cada uno con su conductor, fecha y hora) porque la cantidad no cabe en uno solo o el cliente necesita varias salidas.
2. **Cliente con varios vehículos**: como cliente con flota propia, al proponer la entrega de una solicitud quiero enviar varios vehículos, indicando qué residuos lleva cada uno, para que Bioger apruebe todos los vehículos de una vez.
3. **Seguimiento**: como comercial y como cliente quiero ver en el detalle de la solicitud todos sus vehículos con su estado, y que la solicitud se cierre sola cuando todos se hayan pesado.

## Alcance

- Una solicitud puede tener **N servicios** (`ScheduledService`) ligados por `externalRequestId`, tanto de flota Bioger (recolección) como de flota del cliente (entrega en planta).
- **Término**: en pantallas y documentos se dice **vehículo**. Cada vehículo añadido es un `ScheduledService` propio (por eso, si el mismo camión va dos veces, son dos filas). El modelo de propuesta existente conserva sus nombres técnicos (`trips`, `WasteRequestDeliveryProposalTrip`), y `tripsCount` sigue siendo el número cotizado.
- Sin seguimiento de kg: no hay `requestedKg`/`deliveredKg`, ni reparto del neto, ni cierre por faltante (Etapa 2).

## Decisiones confirmadas (2026-10-25)

| Tema | Decisión |
|---|---|
| Flujos | **Ambos**: programación Bioger (`confirmScheduling`) y propuesta del cliente con su flota |
| Forma de cada vehículo | **Fila independiente**: vehículo + conductor + fecha + hora propias. Validación de conflicto horario por fila. Se reprograma o cancela cada vehículo por separado. Se pueden agregar vehículos mientras la solicitud esté `PROGRAMADA` |
| Residuos en propuesta del cliente | **Por vehículo**: cada vehículo elige qué residuos de la solicitud lleva (cantidad opcional), usando `WasteRequestDeliveryProposalTripWaste` existente |
| Cierre automático | Cuando **todos** los servicios no cancelados de la solicitud quedan con su viaje de báscula `FINALIZADO`. El cierre manual sigue igual |
| Columnas `WasteRequest.scheduled*` | **Se eliminan** (datos desechables, sin transición). Los vehículos se leen de los servicios por `externalRequestId` |

## Decisiones adicionales (a validar si no convienen)

- **Máximo de vehículos**: 20 por programación Bioger y por propuesta del cliente (`WASTE_REQUEST_MAX_VEHICLES`, `DELIVERY_PROPOSAL_MAX_TRIPS` = 20). Las propuestas `ENTREGA_RECURRENTE` y los reemplazos (`replacesScheduledServiceId`) siguen con **1 vehículo** (la recurrente es plantilla de ruta; el reemplazo cambia un servicio).
- **Residuos en vehículos Bioger**: cada servicio de recolección lleva todos los residuos de la solicitud (se recoge en sitio, no se elige por vehículo).
- **Precarga del diálogo Bioger**: abre con `max(1, tripsCount)` filas vacías como sugerencia. `tripsCount` no se modifica (es el valor cotizado).
- **Carga estimada por vehículo** (`estimatedLoad`, usada por disponibilidad/capacidad): kg de la solicitud repartidos proporcionalmente al `pesoMaximoKg` del vehículo de cada fila; si algún vehículo no tiene capacidad conocida, partes iguales.
- **Mismo vehículo en varias filas**: permitido (el mismo camión va varias veces, p. ej. mañana y tarde) siempre que no choque en horario. El chequeo de conflicto excluye solo el propio servicio (por `id`), ya no toda la solicitud.
- **Número dentro de la solicitud**: `ScheduledService.requestSequence` (1..n por `externalRequestId`, `max + 1` dentro de la transacción, no se reutiliza al cancelar). La etiqueta del servicio es el folio; la UI muestra "Vehículo <k>" a partir de `requestSequence`.
- **`pendienteDeProgramacion`**: `true` mientras la solicitud esté `PROGRAMADA` y no tenga ningún servicio no cancelado (incluye cancelar el último vehículo). Se pone en `false` al crear el primer servicio.
- **Cancelar un vehículo**: solo si el servicio no está ejecutado ni en un viaje de báscula; motivo obligatorio. Si tras cancelar todos los restantes ya están finalizados, la solicitud se cierra automáticamente.
- **Cartera**: `confirmScheduling` y "Agregar vehículo" revalidan cartera una vez por llamada (como hoy).
- **Aprobación de propuesta**: completa, todo o nada en una transacción; el comercial ajusta vehículo/conductor/fecha/hora de cada vehículo antes de aprobar; si un vehículo tiene conflicto, no se aprueba ninguno (409 indicando el vehículo).
- **Avisos**: un solo correo por acción con la lista de vehículos (programación confirmada, propuesta enviada/aprobada/rechazada). El aviso de recolección del portal sigue por servicio.

## Contexto técnico (bloqueos actuales)

- `ScheduledService.externalRequestId` es `@unique`; `upsertAdHoc` actualiza el servicio existente en vez de crear otro; `findByExternalRequestId` devuelve uno solo. ~28 archivos lo usan (driver portal, ruta planeada, búsqueda por placa, dirección del servicio, detalle de residuos, entregas del cliente, evidencias, disponibilidad).
- `VehicleAvailabilityService` excluye por `externalRequestId` (`excludeRequestId`): con varios servicios de la misma solicitud no detectaría choques entre ellos.
- `WasteRequest.scheduledServiceId/VehicleId/DriverName/PickupDate/PickupTime/DurationMinutes` describen un único servicio (~60 archivos api/web).
- `closeForCompletedServices` busca solicitudes por `scheduledServiceId` y cierra en el primer vehículo finalizado.
- Propuestas: `DELIVERY_PROPOSAL_MAX_TRIPS = 1` y `trips[0]` en servicio de propuestas, notificador, revisión, portal y tabla de propuestas. El modelo de datos (`position`, `@@unique([proposalId, position])`) ya admite N vehículos.
- `ClientDeliveriesService` busca un servicio por `externalRequestId` al crear/cancelar la entrega de la solicitud.

## Diseño de base de datos

```prisma
model ScheduledService {
  // ...
  externalRequestId String? @map("external_request_id")   // deja de ser @unique
  requestSequence      Int?    @map("request_sequence")

  // se elimina: wasteRequests WasteRequest[]

  @@unique([externalRequestId, requestSequence])
  @@index([externalRequestId])
}

model WasteRequest {
  // se eliminan:
  // scheduledVehicleId, scheduledVehicle, scheduledDriverName, scheduledPickupDate,
  // scheduledPickupTime, scheduledDurationMinutes, scheduledServiceId, scheduledService
  // y los índices @@index([scheduledVehicleId]) y @@index([scheduledServiceId])
}
```

- Migración: `requestSequence = 1` en los servicios existentes con `externalRequestId` no nulo; borrado de columnas `scheduled_*` de `waste_requests`. Sin backfill hacia otro lado (datos desechables).
- Propuestas: sin cambios de esquema.

## Contratos (`@repo/shared`)

- `scheduleWasteRequestSchema` → `{ vehicles: ScheduleVehicle[] (1..20), notificationEmail? }`, `ScheduleVehicle = { vehicleId, driverId?, driverName, pickupDate, pickupTime }`. Validación: sin dos filas del mismo vehículo a la misma fecha y hora.
- `addWasteRequestVehicleSchema` = `ScheduleVehicle` (+ `notificationEmail?`); `updateWasteRequestVehicleSchema` = `ScheduleVehicle`; `cancelWasteRequestVehicleSchema = { reason }`.
- `WasteRequest` (lista y detalle) expone `services: WasteRequestService[]` en lugar de los campos `scheduled*` y de `serviceProgress`: `{ id, serviceNumber, requestSequence, status, isClientDelivery, vehicleId, vehiclePlate, driverId, driverName, serviceDate, pickupTime, durationMinutes, confirmedAt, startedAt, arrivedAt, completedAt, weighedAt, disposalTripId, disposalTripStatus, ticketNumber }`, ordenados por `requestSequence`, y `nextService` (próximo vehículo pendiente, helper `nextWasteRequestService`). El atraso (`overdue`) es verdadero si algún vehículo pendiente está atrasado (`isWasteRequestOverdue` recibe `services`).
- Entregas del cliente (`client-fleet.ts`): `clientDeliveryPlanSchema = { vehicles: ClientDeliveryVehicle[] (1..20) }`, cada vehículo `{ vehicleId, driverId, date, time, wastes[] }` (residuos con cantidad opcional), sin filas repetidas vehículo+fecha+hora. Lo usan la aceptación de la cotización (`clientRespondWasteRequestSchema.delivery`) y "Proponer entrega" (`proposeRequestDeliverySchema = { vehicles, observations }`). La entrega adicional (`createClientDeliverySchema`) pasa a `{ referenceWasteRequestId, vehicles[] }` (residuos con cantidad y unidad obligatorias). `rescheduleClientDeliverySchema` agrega `scheduledServiceId` (reprograma un vehículo).
- `createDeliveryProposalSchema`: `trips` 1..20; `ENTREGA_RECURRENTE` y reemplazos con exactamente 1; cada vehículo con al menos un residuo; aprobación con ajustes por vehículo (`approveDeliveryProposalSchema.trips: [{ position, vehicleId?, driverId?, date?, time? }]`, reemplaza los campos sueltos `vehicleId/driverId/date/time`).

## API

- `PATCH /api/waste-requests/:id/confirm-scheduling` (`confirmScheduling`): crea un servicio por fila (requiere `PROGRAMADA` + `pendienteDeProgramacion`).
- `POST /api/waste-requests/:id/vehicles`: agrega un vehículo Bioger (solicitud `PROGRAMADA`, con transporte, ya programada o pendiente).
- `PATCH /api/waste-requests/:id/vehicles/:serviceId`: reprograma un vehículo (409 si ya está ejecutado o en báscula).
- `POST /api/waste-requests/:id/vehicles/:serviceId/cancel`: cancela un vehículo con motivo.
- Permiso `wasteRequest:update` (igual que la programación actual). Auditados.
- Propuestas: creación, aprobación (crea un servicio de entrega por vehículo con `requestSequence`), rechazo y cancelación manejan N vehículos.

## UI

**Interno**
- Diálogo de programación (`WasteRequestScheduleForm`): tabla de filas (vehículo, conductor, fecha, hora, disponibilidad/conflicto por fila), "Agregar vehículo", quitar fila; precarga `max(1, tripsCount)` filas.
- Detalle de la solicitud: bloque **Vehículos** (n.º, vehículo, conductor, fecha/hora, estado del servicio, estado de pesaje/tiquete) con acciones Reprogramar / Cancelar por fila y botón "Agregar vehículo".
- Lista de solicitudes: columna de programación con el próximo vehículo y "+N vehículos".
- Revisión de propuesta (`DeliveryProposalReviewForm`): lista de vehículos con Actual/Propuesto y ajustes por vehículo.
- Tabla de propuestas: fecha más próxima y "N vehículos".

**Portal**
- Diálogo de aceptación / "Proponer entrega" (`PortalAcceptDeliveryDialog`): varias filas, cada una con vehículo, conductor, fecha, hora y residuos (cantidad opcional); "Agregar vehículo".
- Detalle de la solicitud y "Programaciones enviadas": lista de vehículos con estado; línea de tiempo con el resumen ("3 vehículos programados").

**Báscula / conductor / vista semanal**: sin cambios funcionales; cada servicio sigue siendo independiente.

## Criterios de aceptación

1. El comercial programa una solicitud con 3 filas (2 vehículos distintos y uno repetido en otra hora) y se crean 3 servicios con `requestSequence` 1..3; la solicitud deja de estar pendiente de programación.
2. Dos filas con el mismo vehículo, fecha y hora (o chocando con otro servicio) se rechazan indicando la fila.
3. El comercial agrega un 4.º vehículo, reprograma el 2.º y cancela el 3.º con motivo; el detalle refleja los cambios.
4. Cancelar todos los vehículos deja la solicitud `PROGRAMADA` + pendiente de programación.
5. Con 3 vehículos, finalizar el pesaje del 1.º no cierra la solicitud; finalizar el último sí (con tiquete en el motivo).
6. El cliente propone una entrega con 2 vehículos y residuos distintos por vehículo; el comercial ajusta la hora del 2.º y aprueba; se crean 2 servicios de entrega con sus residuos.
7. Si un vehículo de la propuesta tiene conflicto, la aprobación falla y no se crea ningún servicio.
8. Recurrente y reemplazo siguen limitados a 1 vehículo.
9. Portal y detalle interno muestran todos los vehículos; báscula, portal del conductor y vista semanal siguen funcionando con servicios de solicitudes con varios vehículos.
10. No quedan referencias a `WasteRequest.scheduled*`; `check-types`, lint y pruebas existentes en verde.

## Fuera de alcance (Etapa 1)

- Avance en kg, reparto del neto, cierre por faltante, estado `EN_EJECUCION`, vigencia de contrato (Etapa 2).
- Varios vehículos en entregas recurrentes o en una sola solicitud de reemplazo.
- Cambios en cotización/tarifa por número real de vehículos.

---

# Etapa 2 (en pausa) — Diseño original de referencia

> Las decisiones de la Etapa 1 prevalecen donde choquen con este borrador (p. ej. `exclusiveTrip` se descartó el 2026-10-24 y las columnas `scheduled*` ya se eliminan en la Etapa 1).

## Historia de usuario

1. **Cantidades exorbitantes**: un cliente pide recoger más residuo del que cabe en cualquier vehículo. Hoy la solicitud genera un solo servicio y se cierra en el primer pesaje. Se necesita programar varios viajes o varios vehiculos para la misma solicitud, saber cuánto se ha llevado (kg pesados en báscula) y cuánto falta, y cerrarla cuando se complete.
2. **Varios vehículos del cliente**: un cliente con flota propia debe poder enviar varios vehículos (y varios viajes) para la misma solicitud, no solo un vehículo principal.
3. **Aprobación**: toda programación que propone el cliente con sus vehículos debe ser aprobada por Bioger antes de existir como servicio.

## Contexto técnico (estado actual)

- `ScheduledService.externalRequestId` es `@unique`: **una solicitud = un servicio**. `WasteRequest.scheduledServiceId`, `scheduledVehicleId`, `scheduledDriverName`, `scheduledPickupDate/Time`, `scheduledDurationMinutes` describen ese único servicio.
- `WasteRequest.tripsCount` (`ceil(totalKg / pesoMaximoKg)`) solo se usa para cotizar; no genera viajes.
- Flota del cliente (spec `flota_cliente`): `deliveryVehicleIds` + `deliveryPrincipalVehicleId` + `deliveryDriverId` + `deliveryDate/Time` en `WasteRequest`; al aceptar se programa solo (sin aprobación). Entregas adicionales (`isClientDelivery`, `referenceWasteRequestId`) y rutas fijas del cliente (`FixedRoute.clientId`) tampoco piden aprobación.
- Báscula: el peso neto vive en `DisposalTrip.netWeight` (viaje completo). Un viaje puede tener varias `DisposalTripEntry` (servicio × residuo) de varias solicitudes. No hay peso por entrada.
- Cierre automático (spec `cierre_automatico_solicitud`): la solicitud pasa a `CERRADA` cuando el viaje que contiene su servicio queda `FINALIZADO`.
- Conversión de unidades a kg: ya existe (`sumInUnit`, atributos del parámetro de unidad de medida, unidad `KG`).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Aprobación | **Tabla de propuesta**. El cliente crea una propuesta con sus viajes; al aprobarla se crean los `ScheduledService`. Báscula, vista semanal, atrasos y portal del conductor no cambian: solo ven servicios aprobados |
| Reparto del peso | **Viaje exclusivo**: los servicios de una solicitud de varios viajes no comparten viaje de báscula con otras solicitudes; el neto va completo a esa solicitud. Si el viaje lleva varios residuos, se reparte proporcional a lo declarado (kg) |
| Cierre | Automático cuando lo pesado ≥ lo solicitado (faltante ≤ 0). Si queda faltante, el comercial cierra a mano con motivo |
| Programación de viajes | **Incremental**: se programan uno o varios viajes; tras cada pesaje se ve el faltante y se programan más. `tripsCount` queda como estimado |

## Decisiones adicionales (a validar si no convienen)

- **Dónde vive la propuesta**: en `bioger-360` (ligada a `WasteRequest`, como `confirmScheduling`). Al aprobar, `bioger-360` llama a `route-scheduling` (dirección permitida). `route-scheduling` no conoce las propuestas.
- **Alcance de la aprobación**: aplica a los tres usos de la flota del cliente — entrega de la solicitud (al aceptar la cotización), entrega adicional y entregas recurrentes. Los viajes con vehículos de Bioger los programa el comercial directamente, sin propuesta.
- **Aprobación de la propuesta completa**: se aprueba o rechaza entera. Antes de aprobar, el comercial puede ajustar fecha, hora, vehículo o conductor de cada viaje (siempre de la flota de ese cliente). Rechazo con motivo obligatorio. El cliente puede cancelar una propuesta pendiente.
- **Sin vehículo principal**: se elimina el concepto. Los vehículos del contrato pasan a una tabla propia; cada viaje propuesto elige su vehículo.
- **Viaje exclusivo**: se marca en el servicio (`exclusiveTrip`). La báscula abre un viaje propio para ese servicio aunque el vehículo tenga otros pendientes. Se marca en todo servicio de solicitud (`externalRequestId`) de Bioger con más de un viaje estimado y en toda entrega del cliente.
- **Peso solicitado**: cada ítem guarda su cantidad convertida a kg (`requestedKg`) al crear/editar la solicitud. Si la unidad no es convertible a kg, queda `null` y esa solicitud solo se cierra a mano.
- **Avance en caché**: `deliveredKg` en ítem y solicitud se **recalcula** (suma, no incremento) cada vez que un viaje con entradas de la solicitud queda `FINALIZADO` o se corrige un peso. La fuente de verdad es `DisposalTripEntry.allocatedNetWeight`.
- **Excedente**: si lo pesado supera lo solicitado, se muestra como excedente; no cambia el cobro en este spec.
- **Columnas `scheduled*` de `WasteRequest`**: quedan obsoletas (los viajes se leen de los servicios por `externalRequestId`). Se mantienen solo durante la transición y se eliminan al final del plan. `pendienteDeProgramacion` pasa a significar "falta peso y no hay viajes pendientes por ejecutar".

## Diseño de base de datos

### 1. `ScheduledService` — varios servicios por solicitud

```prisma
model ScheduledService {
  // ...
  externalRequestId String? @map("external_request_id")        // deja de ser @unique
  tripSequence      Int?    @map("trip_sequence")              // viaje N.º k de la solicitud
  exclusiveTrip     Boolean @default(false) @map("exclusive_trip")

  @@unique([externalRequestId, tripSequence])
  @@index([externalRequestId])
  @@index([referenceWasteRequestId])
}
```

- `tripSequence` se asigna con `max + 1` por `externalRequestId` (o por `referenceWasteRequestId` en entregas adicionales) dentro de la transacción. Un servicio cancelado conserva su número; no se reutiliza.
- Migración: datos existentes quedan con `tripSequence = 1` donde `externalRequestId` no es nulo.

### 2. `DisposalTripEntry` — peso asignado por entrada

```prisma
enum WeightAllocationMethod {
  COMPLETO        // viaje exclusivo con un solo residuo
  PROPORCIONAL    // reparto por cantidad declarada en kg
}

model DisposalTripEntry {
  // ...
  declaredKg         Decimal?                @map("declared_kg") @db.Decimal(12, 2)
  allocatedNetWeight Decimal?                @map("allocated_net_weight") @db.Decimal(12, 2)
  allocationMethod   WeightAllocationMethod? @map("allocation_method")
}
```

- Se llena al quedar el viaje `FINALIZADO` (salida o descarga con tara). `declaredKg` = cantidad declarada del residuo del servicio convertida a kg.
- Si ninguna entrada tiene `declaredKg`, el neto se reparte en partes iguales (`PROPORCIONAL`).
- Viajes antiguos: `null` (no se recalculan).

### 3. `WasteRequest` / `WasteRequestItem` — solicitado vs. llevado

```prisma
model WasteRequestItem {
  // ...
  requestedKg Decimal? @map("requested_kg") @db.Decimal(12, 2)
  deliveredKg Decimal  @default(0) @map("delivered_kg") @db.Decimal(12, 2)
}

model WasteRequest {
  // ...
  requestedKg        Decimal?  @map("requested_kg") @db.Decimal(12, 2)   // suma de ítems; null si algún ítem no convierte
  deliveredKg        Decimal   @default(0) @map("delivered_kg") @db.Decimal(12, 2)
  progressUpdatedAt  DateTime? @map("progress_updated_at")

  deliveryVehicles   WasteRequestDeliveryVehicle[]
  deliveryProposals  WasteRequestDeliveryProposal[]
}
```

- Faltante = `requestedKg − deliveredKg` (calculado, no se guarda).
- Se eliminan (al final del plan): `deliveryVehicleIds`, `deliveryPrincipalVehicleId`, `deliveryDriverId`, `deliveryDate`, `deliveryTime` y las columnas `scheduled*`.

### 4. Vehículos del contrato (reemplaza `deliveryVehicleIds` + principal)

```prisma
model WasteRequestDeliveryVehicle {
  id             String       @id @default(dbgenerated("uuidv7()")) @db.Uuid
  wasteRequestId String       @map("waste_request_id") @db.Uuid
  wasteRequest   WasteRequest @relation(fields: [wasteRequestId], references: [id], onDelete: Cascade)
  vehicleId      String       @map("vehicle_id") @db.Uuid
  vehicle        Vehicle      @relation(fields: [vehicleId], references: [id], onDelete: Restrict)
  createdAt      DateTime     @default(now()) @map("created_at")

  @@unique([wasteRequestId, vehicleId])
  @@index([vehicleId])
  @@map("waste_request_delivery_vehicles")
}
```

### 5. Propuesta de programación del cliente

```prisma
enum DeliveryProposalKind {
  ENTREGA_SOLICITUD    // al aceptar la cotización
  ENTREGA_ADICIONAL
  ENTREGA_RECURRENTE
}

enum DeliveryProposalStatus {
  PENDIENTE
  APROBADA
  RECHAZADA
  CANCELADA
}

model WasteRequestDeliveryProposal {
  id             String                 @id @default(dbgenerated("uuidv7()")) @db.Uuid
  organizationId String                 @map("organization_id")
  folio          String                                         // p. ej. PRG-000123
  wasteRequestId String                 @map("waste_request_id") @db.Uuid
  wasteRequest   WasteRequest           @relation(fields: [wasteRequestId], references: [id], onDelete: Restrict)
  clientId       String                 @map("client_id") @db.Uuid
  client         Client                 @relation(fields: [clientId], references: [id], onDelete: Restrict)
  kind           DeliveryProposalKind
  status         DeliveryProposalStatus @default(PENDIENTE)

  recurringWeekdays String[]  @default([]) @map("recurring_weekdays")
  recurringFrom     DateTime? @map("recurring_from") @db.Date
  recurringTo       DateTime? @map("recurring_to") @db.Date
  fixedRouteId      String?   @map("fixed_route_id") @db.Uuid     // ruta creada al aprobar (recurrente)

  observations      String?   @db.Text
  proposedByUserId  String    @map("proposed_by_user_id")
  proposedAt        DateTime  @default(now()) @map("proposed_at")
  reviewedByMemberId String?  @map("reviewed_by_member_id") @db.Uuid
  reviewedAt        DateTime? @map("reviewed_at")
  rejectionReason   String?   @map("rejection_reason") @db.Text
  cancelledAt       DateTime? @map("cancelled_at")

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  trips WasteRequestDeliveryProposalTrip[]

  @@unique([organizationId, folio])
  @@index([organizationId, status])
  @@index([wasteRequestId])
  @@index([clientId])
  @@map("waste_request_delivery_proposals")
}

model WasteRequestDeliveryProposalTrip {
  id                 String                       @id @default(dbgenerated("uuidv7()")) @db.Uuid
  proposalId         String                       @map("proposal_id") @db.Uuid
  proposal           WasteRequestDeliveryProposal @relation(fields: [proposalId], references: [id], onDelete: Cascade)
  position           Int
  vehicleId          String                       @map("vehicle_id") @db.Uuid
  vehicle            Vehicle                      @relation(fields: [vehicleId], references: [id], onDelete: Restrict)
  driverId           String?                      @map("driver_id") @db.Uuid
  driver             Drivers?                     @relation(fields: [driverId], references: [id], onDelete: Restrict)
  serviceDate        DateTime?                    @map("service_date") @db.Date   // null en recurrente
  serviceTime        String?                      @map("service_time")
  scheduledServiceId String?                      @unique @map("scheduled_service_id") @db.Uuid
  scheduledService   ScheduledService?            @relation(fields: [scheduledServiceId], references: [id], onDelete: SetNull)

  wasteLines WasteRequestDeliveryProposalTripWaste[]

  @@unique([proposalId, position])
  @@index([vehicleId])
  @@index([driverId])
  @@map("waste_request_delivery_proposal_trips")
}

model WasteRequestDeliveryProposalTripWaste {
  id                 String                           @id @default(dbgenerated("uuidv7()")) @db.Uuid
  tripId             String                           @map("trip_id") @db.Uuid
  trip               WasteRequestDeliveryProposalTrip @relation(fields: [tripId], references: [id], onDelete: Cascade)
  wasteRequestItemId String                           @map("waste_request_item_id") @db.Uuid
  wasteRequestItem   WasteRequestItem                 @relation(fields: [wasteRequestItemId], references: [id], onDelete: Restrict)
  declaredQuantity   Decimal                          @map("declared_quantity") @db.Decimal(10, 2)
  measurementUnitId  String                           @map("measurement_unit_id")

  @@unique([tripId, wasteRequestItemId])
  @@map("waste_request_delivery_proposal_trip_wastes")
}
```

- Cada viaje propuesto = un vehículo + conductor + fecha/hora + residuos (ítems de la solicitud, para que la tarifa sea la de esa solicitud). Varios viajes pueden usar el mismo o distintos vehículos.
- Al aprobar: por cada viaje se crea un `ScheduledService` (`isClientDelivery`, `exclusiveTrip = true`, `tripSequence` siguiente, residuos en `ScheduledServiceWasteType`) y se guarda `scheduledServiceId`. En `ENTREGA_RECURRENTE` se crea la `FixedRoute` del cliente con el único viaje como plantilla y se guarda `fixedRouteId`.
- Folio con contador propio (`DeliveryProposalCounter`, mismo patrón que `FolioCounter`).

### Diagrama de relaciones

```
WasteRequest 1─* WasteRequestItem ─────────────┐ requestedKg / deliveredKg
     │ 1─* WasteRequestDeliveryVehicle ─* Vehicle (flota cliente)
     │ 1─* WasteRequestDeliveryProposal 1─* ProposalTrip 1─* ProposalTripWaste ─* WasteRequestItem
     │                                        │ 0..1
     │ externalRequestId / referenceWasteRequestId (string, sin FK)
     └──────────────* ScheduledService (tripSequence, exclusiveTrip)
                           │ 1─*
                     DisposalTripEntry (declaredKg, allocatedNetWeight) *─1 DisposalTrip (netWeight)
```

## Fuera de alcance (de este diseño)

- Cobro por excedente o por viaje real (la cotización sigue igual).
- Aprobación parcial de una propuesta (por viaje).
- Viajes exclusivos para rutas fijas de Bioger.
- Recalcular viajes antiguos ya finalizados.

## Pendiente para la siguiente etapa

- Flujos: aceptación en el portal → propuesta; bandeja de aprobación del comercial; programar viaje adicional de Bioger desde el detalle; panel de avance (solicitado / llevado / faltante / viajes) en interno y portal; cierre automático por faltante; reparto del neto en báscula.
- `plan.md` y `tasks.md` (EARS).
