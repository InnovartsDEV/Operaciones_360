# Viajes múltiples por solicitud y aprobación de entregas del cliente

> Estado: **en pausa**. La aprobación (sección 5) se movió y se detalla en [`aprobacion_programacion_cliente`](../aprobacion_programacion_cliente/spec.md); ese spec es la fuente de verdad del modelo de propuesta. Este spec retoma después: varios viajes, avance en kg y cierre por faltante.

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
