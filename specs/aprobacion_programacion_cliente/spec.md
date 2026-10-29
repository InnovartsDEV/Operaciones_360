# Aprobación de la programación de entregas del cliente

> Estado: **aprobado**. Plan: [`plan.md`](./plan.md) · Requisitos: [`tasks.md`](./tasks.md).
> Relacionado: [`viajes_multiples_solicitud`](../viajes_multiples_solicitud/spec.md) (en pausa). Este spec deja lista la tabla de viajes para que ese spec solo quite el límite de 1 viaje.

## Historia de usuario

Un cliente con flota propia programa sus entregas en planta desde el portal (al aceptar la cotización, como entrega adicional o como entregas recurrentes). Hoy esa programación se crea sola, sin que Bioger la revise. Se necesita que toda programación que propone el cliente con sus vehículos quede **pendiente de aprobación** y solo se convierta en servicio cuando Bioger la apruebe.

## Contexto técnico (estado actual)

Spec `flota_cliente`, tres caminos que hoy programan sin aprobación:

| Uso | Entrada | Qué crea hoy |
|---|---|---|
| Entrega de la solicitud | Aceptación de la cotización en el portal (`applyClientDecision` con `delivery`) | `ClientDeliveriesService.scheduleForRequest` → `ScheduledService` (`isClientDelivery`, `externalRequestId`); guarda `WasteRequest.deliveryDriverId/Date/Time`. Cliente nuevo: queda `BLOQUEADA` y se programa sola con esos datos al revalidar |
| Entrega adicional | `ClientPortalDeliveriesService.scheduleAdditional` | `ScheduledService` con `referenceWasteRequestId`; correo al comercial, sin aprobación |
| Entregas recurrentes | `ClientRecurringDeliveriesService.create` | `FixedRoute` del cliente (`clientId`) con una parada |

- El comercial ya puede reprogramar una entrega del cliente desde el detalle interno (`PATCH /api/waste-requests/:id/delivery`). Eso sigue sin aprobación: lo hace Bioger.
- `ScheduledService.externalRequestId` es único (un servicio por solicitud). No cambia en este spec.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Modelo | **Tabla de propuesta** + tabla de viajes + residuos por viaje. Al aprobar se crean los `ScheduledService` (o la `FixedRoute`). Báscula, vista semanal, atrasos y portal del conductor no cambian |
| Viajes por propuesta | La tabla de viajes existe desde ya, pero se valida **máximo 1 viaje** por propuesta. Viajes múltiples solo quitará ese límite |
| Estado de la solicitud | Al aceptar con entrega, la solicitud queda `PROGRAMADA` con `pendienteDeProgramacion = true` hasta aprobar. Sin estado nuevo en `WasteRequestStatus` |
| Quién aprueba | Permiso nuevo `deliveryProposal` (`read`, `approve`), otorgado a `admin` y `comercial` |
| Cambios del cliente sobre algo aprobado | **Nueva propuesta de reemplazo**. Lo aprobado sigue vigente hasta que Bioger apruebe el reemplazo; si lo rechaza, queda el original |

## Decisiones adicionales (a validar si no convienen)

- **Dónde vive**: en `bioger-360` (ligada a `WasteRequest`). Al aprobar, `bioger-360` llama a `ClientDeliveriesService` / `ClientRecurringDeliveriesService` de `route-scheduling` (dirección permitida). `route-scheduling` no conoce las propuestas.
- **Solo flota del cliente**: lo que programa Bioger (recogidas con vehículos de Bioger, reprogramación del comercial) no pasa por propuesta.
- **Aprobación completa**: se aprueba o rechaza entera. Antes de aprobar, el comercial puede ajustar fecha, hora, vehículo o conductor (siempre de la flota de ese cliente). Rechazo con motivo obligatorio.
- **Cancelación por el cliente**: puede cancelar una propuesta `PENDIENTE`.
- **Cliente nuevo** (`siesaVerified = false`): la propuesta se crea al aceptar, pero solo se puede aprobar cuando la solicitud llega a `PROGRAMADA` (tras revalidación). Ya no se programa sola al revalidar.
- **Fecha vencida**: una propuesta pendiente cuya fecha ya pasó no se aprueba tal cual; el comercial ajusta la fecha o la rechaza. Mismas reglas de vigencia de contrato que hoy.
- **Solicitud rechazada o cerrada**: sus propuestas `PENDIENTE` pasan a `CANCELADA` automáticamente.
- **Rechazo de la entrega de la solicitud**: la solicitud sigue `PROGRAMADA` + `pendienteDeProgramacion`; el cliente propone de nuevo desde el portal.
- **Avisos**: propuesta nueva → correo al comercial asignado (o al equipo comercial, como hoy la entrega adicional). Aprobación o rechazo → campana + correo al cliente (`ClientPortalNotification`).
- **Una pendiente a la vez** por objetivo: no puede haber dos propuestas `PENDIENTE` de entrega de la misma solicitud, ni dos de reemplazo del mismo servicio o ruta.

## Diseño de base de datos

### 1. Propuesta

```prisma
enum DeliveryProposalKind {
  ENTREGA_SOLICITUD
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
  folio          String
  wasteRequestId String                 @map("waste_request_id") @db.Uuid
  wasteRequest   WasteRequest           @relation(fields: [wasteRequestId], references: [id], onDelete: Restrict)
  clientId       String                 @map("client_id") @db.Uuid
  client         Client                 @relation(fields: [clientId], references: [id], onDelete: Restrict)
  kind           DeliveryProposalKind
  status         DeliveryProposalStatus @default(PENDIENTE)

  recurringWeekdays String[]  @default([]) @map("recurring_weekdays")
  recurringFrom     DateTime? @map("recurring_from") @db.Date
  recurringTo       DateTime? @map("recurring_to") @db.Date

  replacesScheduledServiceId String?           @map("replaces_scheduled_service_id") @db.Uuid
  replacesScheduledService   ScheduledService? @relation("ProposalReplacesService", fields: [replacesScheduledServiceId], references: [id], onDelete: SetNull)
  replacesFixedRouteId       String?           @map("replaces_fixed_route_id") @db.Uuid
  replacesFixedRoute         FixedRoute?       @relation("ProposalReplacesRoute", fields: [replacesFixedRouteId], references: [id], onDelete: SetNull)
  createdFixedRouteId        String?           @unique @map("created_fixed_route_id") @db.Uuid
  createdFixedRoute          FixedRoute?       @relation("ProposalCreatedRoute", fields: [createdFixedRouteId], references: [id], onDelete: SetNull)

  observations       String?   @db.Text
  proposedByUserId   String    @map("proposed_by_user_id")
  proposedAt         DateTime  @default(now()) @map("proposed_at")
  reviewedByMemberId String?   @map("reviewed_by_member_id") @db.Uuid
  reviewedAt         DateTime? @map("reviewed_at")
  reviewAdjusted     Boolean   @default(false) @map("review_adjusted")
  rejectionReason    String?   @map("rejection_reason") @db.Text
  cancelledAt        DateTime? @map("cancelled_at")
  cancelReason       String?   @map("cancel_reason") @db.Text

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  trips WasteRequestDeliveryProposalTrip[]

  @@unique([organizationId, folio])
  @@index([organizationId, status, proposedAt])
  @@index([wasteRequestId, status])
  @@index([clientId, status])
  @@index([replacesScheduledServiceId])
  @@map("waste_request_delivery_proposals")
}

model DeliveryProposalCounter {
  organizationId String   @id @map("organization_id")
  lastNumber     Int      @default(0) @map("last_number")
  updatedAt      DateTime @updatedAt @map("updated_at")

  @@map("delivery_proposal_counters")
}
```

- `folio`: `PRG-000123`, consecutivo por organización con `DeliveryProposalCounter` (mismo patrón que `FolioCounter`).
- `recurring*`: solo en `ENTREGA_RECURRENTE`.
- `replaces*`: llenos solo en propuestas de reemplazo. `replacesScheduledServiceId` para entrega de solicitud o adicional; `replacesFixedRouteId` para recurrente.
- `createdFixedRouteId`: ruta creada al aprobar una recurrente.
- `reviewAdjusted`: `true` si el comercial cambió algo antes de aprobar (para avisar al cliente "aprobada con cambios").
- "Una pendiente a la vez" se valida en el servicio dentro de la transacción (Prisma no soporta índice único parcial por expresión compuesta en el schema; si se quiere a nivel de BD, índice único parcial en SQL de la migración sobre `(waste_request_id) WHERE status = 'PENDIENTE' AND kind = 'ENTREGA_SOLICITUD' AND replaces_scheduled_service_id IS NULL`).

### 2. Viajes de la propuesta

```prisma
model WasteRequestDeliveryProposalTrip {
  id                 String                       @id @default(dbgenerated("uuidv7()")) @db.Uuid
  proposalId         String                       @map("proposal_id") @db.Uuid
  proposal           WasteRequestDeliveryProposal @relation(fields: [proposalId], references: [id], onDelete: Cascade)
  position           Int                          @default(1)
  vehicleId          String                       @map("vehicle_id") @db.Uuid
  vehicle            Vehicle                      @relation(fields: [vehicleId], references: [id], onDelete: Restrict)
  driverId           String?                      @map("driver_id") @db.Uuid
  driver             Drivers?                     @relation(fields: [driverId], references: [id], onDelete: Restrict)
  serviceDate        DateTime?                    @map("service_date") @db.Date
  serviceTime        String?                      @map("service_time")

  proposedVehicleId  String                       @map("proposed_vehicle_id") @db.Uuid
  proposedDriverId   String?                      @map("proposed_driver_id") @db.Uuid
  proposedDate       DateTime?                    @map("proposed_date") @db.Date
  proposedTime       String?                      @map("proposed_time")

  scheduledServiceId String?                      @unique @map("scheduled_service_id") @db.Uuid
  scheduledService   ScheduledService?            @relation("ProposalTripService", fields: [scheduledServiceId], references: [id], onDelete: SetNull)

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  wastes WasteRequestDeliveryProposalTripWaste[]

  @@unique([proposalId, position])
  @@index([vehicleId])
  @@index([driverId])
  @@map("waste_request_delivery_proposal_trips")
}
```

- `vehicleId` / `driverId` / `serviceDate` / `serviceTime`: valores vigentes (los que se aprueban; el comercial los puede ajustar).
- `proposed*`: copia de lo que propuso el cliente, inmutable, para mostrar el antes/después cuando se aprueba con cambios.
- `serviceDate` es `null` en recurrente (la plantilla usa `recurringWeekdays`).
- `scheduledServiceId`: servicio creado al aprobar (entrega de solicitud o adicional).
- Límite de 1 viaje: validación en `@repo/shared` (`trips.max(1)`) y en el servicio, no en la BD.

### 3. Residuos por viaje

```prisma
model WasteRequestDeliveryProposalTripWaste {
  id                 String                           @id @default(dbgenerated("uuidv7()")) @db.Uuid
  tripId             String                           @map("trip_id") @db.Uuid
  trip               WasteRequestDeliveryProposalTrip @relation(fields: [tripId], references: [id], onDelete: Cascade)
  wasteTypeId        String                           @map("waste_type_id") @db.Uuid
  wasteType          TipoResiduo                      @relation(fields: [wasteTypeId], references: [id], onDelete: Restrict)
  declaredQuantity   Decimal?                         @map("declared_quantity") @db.Decimal(10, 2)
  measurementUnitId  String?                          @map("measurement_unit_id")

  @@unique([tripId, wasteTypeId])
  @@map("waste_request_delivery_proposal_trip_wastes")
}
```

- Mismo formato que `ScheduledServiceWasteType` (residuo + cantidad + unidad), que es lo que se copia al aprobar. Los residuos deben ser de la solicitud de referencia (validación actual de `assertWastes`).
- Cantidad opcional para `ENTREGA_SOLICITUD` (hoy toma las cantidades de los ítems de la solicitud); obligatoria en adicional y recurrente, como hoy.

### 4. Cambios en tablas existentes

```prisma
model WasteRequest {
  // ...
  deliveryProposals WasteRequestDeliveryProposal[]
}

model ScheduledService {
  // ...
  proposalTrip        WasteRequestDeliveryProposalTrip? @relation("ProposalTripService")
  replacingProposals  WasteRequestDeliveryProposal[]    @relation("ProposalReplacesService")
}

model FixedRoute {
  // ...
  replacingProposals WasteRequestDeliveryProposal[] @relation("ProposalReplacesRoute")
  createdByProposal  WasteRequestDeliveryProposal?  @relation("ProposalCreatedRoute")
}
```

- Se eliminan de `WasteRequest`: `deliveryDriverId` y `deliveryTime` (la propuesta los guarda). **Se conserva `deliveryDate`**: también guarda la fecha estimada que el cliente indica al crear la solicitud en el asistente, y al aprobar se actualiza con la fecha confirmada. Se mantienen `deliveryVehicleIds` y `deliveryPrincipalVehicleId` (vehículos del contrato, los toca `viajes_multiples_solicitud`).
- Relaciones inversas también en `Client`, `Vehicle`, `Drivers` y `TipoResiduo`.
- Permiso nuevo en `packages/shared/src/access-control.ts`: `deliveryProposal: ['read', 'approve']` en `customStatement`, `adminPermissions` y `comercialPermissions`.

### Migración de datos

- Solicitudes `BLOQUEADA` de cliente nuevo con `deliveryDriverId/Date/Time` (esperando revalidación para programarse solas): se crea una propuesta `ENTREGA_SOLICITUD` `PENDIENTE` con un viaje (vehículo principal, conductor, fecha, hora) antes de borrar las columnas.
- Servicios, entregas adicionales y rutas recurrentes ya creados: quedan como están (aprobados de hecho). No se crean propuestas retroactivas.

### Diagrama

```
WasteRequest 1─* WasteRequestDeliveryProposal 1─* ProposalTrip (máx. 1 por ahora) 1─* ProposalTripWaste ─1 TipoResiduo
                         │ replacesScheduledServiceId        │ scheduledServiceId (0..1, al aprobar)
                         │ replaces/createdFixedRouteId      ├─1 Vehicle (flota cliente)
                         ▼                                    └─0..1 Drivers (flota cliente)
                  ScheduledService / FixedRoute
```

## Fuera de alcance

- Varios viajes o vehículos por propuesta (spec `viajes_multiples_solicitud`).
- Aprobación parcial (por viaje).
- Aprobación de lo que programa Bioger.
- Vencimiento automático de propuestas.

## Flujos

### Decisiones de flujo confirmadas

| Tema | Decisión |
|---|---|
| Bandeja interna | Página propia **"Programaciones por aprobar"** en el grupo COMERCIAL del menú, con contador de pendientes. También se ven en el detalle de cada solicitud |
| Recurrentes aprobadas | Pausar, reanudar y terminar **siguen directos** (sin aprobación) y avisan al comercial por correo. Cambiar días, hora, vigencia, vehículo o conductor pasa por propuesta de reemplazo |
| Portal | Tabla **"Programaciones enviadas"** dentro de "Entregas en planta" en Mis servicios, y estado de la entrega en el detalle de la solicitud |

### F1. Entrega de la solicitud (aceptación de la cotización)

1. El cliente acepta en `/portal/:id` y confirma fecha, hora, vehículo y conductor (`PortalAcceptDeliveryDialog`, mismos campos que hoy). El texto del diálogo dice: "Bioger revisará y confirmará tu entrega."
2. `applyClientDecision` con `delivery` ya no llama a `scheduleForRequest`: crea una propuesta `ENTREGA_SOLICITUD` `PENDIENTE` con un viaje y los residuos de los ítems de la solicitud (sin cantidad).
3. La solicitud queda:
   - cliente verificado → `PROGRAMADA` + `pendienteDeProgramacion = true`;
   - cliente nuevo → `BLOQUEADA` como hoy; al revalidar pasa a `PROGRAMADA` + `pendienteDeProgramacion = true` y **ya no se programa sola**.
4. Se avisa al comercial (F7).
5. Al aprobar (F5) se crea el servicio con `scheduleForRequest` y `pendienteDeProgramacion = false`.
6. Si se rechaza, la solicitud sigue `PROGRAMADA` + pendiente. En el detalle del portal aparece el motivo y el botón **"Proponer entrega"** (mismo diálogo, sin volver a aceptar la cotización), que crea otra propuesta `ENTREGA_SOLICITUD`.

### F2. Entrega adicional

1. "Programar entrega" en Mis servicios (`ClientDeliveryForm`, mismos campos y validaciones de hoy: contrato vigente, residuos de la solicitud de referencia, fecha ≥ hoy).
2. `POST .../deliveries` crea una propuesta `ENTREGA_ADICIONAL` en lugar del servicio. Toast: "Enviamos tu entrega a Bioger para aprobación."
3. Al aprobar se crea el servicio con `scheduleAdditional`. El correo actual "entrega programada" al comercial se reemplaza por el aviso de propuesta nueva (F7).

### F3. Entregas recurrentes

1. "Programar entregas recurrentes" (`ClientRecurringDeliveryForm`, mismas validaciones).
2. `POST .../deliveries/recurring` crea una propuesta `ENTREGA_RECURRENTE` (días en `recurringWeekdays`, vigencia en `recurringFrom/To`, vehículo/conductor/hora en el viaje, residuos en el viaje).
3. Al aprobar se crea la `FixedRoute` del cliente con `ClientRecurringDeliveriesService.create` y se guarda `createdFixedRouteId`.
4. Pausar / reanudar / terminar sobre la ruta aprobada: igual que hoy, sin propuesta, con correo al comercial.

### F4. Cambio de algo aprobado (propuesta de reemplazo)

1. En el portal, acción **"Solicitar cambio"**:
   - en servicios de entrega del cliente en `PROGRAMADO` o `CONFIRMADO` (entrega de la solicitud o adicional) → formulario prellenado con fecha, hora, vehículo y conductor;
   - en rutas recurrentes `ACTIVA` o `PAUSADA` → formulario recurrente prellenado.
2. Crea una propuesta del mismo tipo con `replacesScheduledServiceId` o `replacesFixedRouteId`. Lo aprobado sigue vigente.
3. Mientras haya un reemplazo `PENDIENTE`, la fila muestra la insignia **"Cambio en revisión"** y la acción queda deshabilitada.
4. Al aprobar:
   - servicio → se actualiza fecha, hora, vehículo y conductor con la lógica de la reprogramación del comercial (`PATCH /api/waste-requests/:id/delivery` para la entrega de la solicitud; equivalente para la adicional). El viaje del reemplazo no llena `scheduledServiceId` (es único y ya lo tiene el viaje original); el vínculo es `replacesScheduledServiceId`;
   - ruta → la ruta anterior termina el día antes de `recurringFrom` (o hoy si `recurringFrom` ya llegó) y se crea la nueva (`createdFixedRouteId`).
5. Si el servicio ya avanzó (`EN_RUTA` o posterior, o `CANCELADO`) o la ruta está `TERMINADA`, la aprobación falla con 409 "El servicio ya no se puede cambiar." y el comercial la rechaza.

### F5. Revisión interna (aprobar / ajustar / rechazar)

- **Página** `/delivery-proposals` ("Programaciones por aprobar"), grupo COMERCIAL, recurso `deliveryProposal` (`requirePermission(..., 'deliveryProposal', 'read')`). En el menú, contador de pendientes.
  - Pestañas **Pendientes** (más antiguas primero) e **Historial** (aprobadas, rechazadas y canceladas, más recientes primero).
  - Columnas: folio, tipo (Entrega de solicitud / Adicional / Recurrente, + "Cambio" si es reemplazo), cliente, solicitud, fecha y hora (o días y vigencia), vehículo, conductor, enviada el, estado.
  - Filtros: tipo, cliente, búsqueda por folio de propuesta o de solicitud.
- **Revisión** (diálogo con `components/forms/DeliveryProposalReviewForm.tsx`, patrón CRUD):
  - Datos de la propuesta, residuos y observaciones del cliente. Si es reemplazo, columnas **Actual / Propuesto**.
  - Campos editables: fecha, hora, vehículo y conductor (solo flota activa de ese cliente); en recurrente también días y vigencia. Editar marca `reviewAdjusted`.
  - **Aprobar** (`deliveryProposal:approve`): revalida todo (propiedad de la flota, vehículo y conductor activos, fecha ≥ hoy, contrato vigente, residuos de la solicitud, solicitud en `PROGRAMADA` + pendiente para `ENTREGA_SOLICITUD`). Error → 400/409 con el mensaje y la propuesta sigue pendiente.
  - **Rechazar**: motivo obligatorio.
  - Botones ocultos sin permiso `approve` (solo lectura).
- **Detalle de la solicitud** (interno): bloque **"Programaciones del cliente"** con las propuestas de esa solicitud (incluye adicionales y recurrentes con esa referencia) y enlace a la revisión.
- **Concurrencia**: aprobar y rechazar cambian el estado solo si sigue `PENDIENTE` (actualización condicionada en la transacción); si otro usuario ya decidió → 409 "Esta programación ya fue revisada."
- **Auditoría**: `@Audited('DeliveryProposal')` en aprobar, rechazar y cancelar.

### F6. Portal — seguimiento

- **Mis servicios → Entregas en planta**: tabla **"Programaciones enviadas"** con todas las `PENDIENTE` y las decididas de los últimos 90 días: folio, tipo, solicitud, fecha/hora (o días), vehículo, conductor, estado.
  - Estados: Pendiente · Aprobada · **Aprobada con cambios** (`reviewAdjusted`, muestra lo propuesto vs lo aprobado) · Rechazada (con motivo) · Cancelada.
  - Acción **"Cancelar"** en pendientes (diálogo de confirmación, motivo opcional).
- **Detalle de la solicitud** (`/portal/:id`): el bloque de entrega muestra los datos de la propuesta vigente y su estado. Línea de tiempo, paso "Programada":
  - propuesta pendiente → "Esperando aprobación de Bioger.";
  - rechazada → "Bioger no aprobó la entrega: <motivo>." + botón "Proponer entrega";
  - aprobada → como hoy (fecha y hora del servicio).
- Los servicios solo aparecen en la tabla de Mis servicios cuando están aprobados (porque solo entonces existen).

### F7. Avisos

| Evento | Destinatario | Canal |
|---|---|---|
| Propuesta nueva (incluye reemplazo) | Comercial asignado a la solicitud; si no hay, mismos destinatarios del aviso actual de entrega adicional | Correo con enlace a `/delivery-proposals` |
| Aprobada / aprobada con cambios | Cuentas del portal del cliente | Campana (`ClientPortalNotification`) + correo |
| Rechazada | Cuentas del portal del cliente | Campana + correo, con motivo |
| Cancelada por el cliente | Comercial (mismos destinatarios) | Correo |
| Pausa / reanudación / terminación de recurrente | Comercial | Correo |
| Cancelación automática (solicitud rechazada o cerrada) | — | Sin aviso |

Los correos van por la cola de `MailPort` (métodos nuevos en `mail.port.ts`).

### F8. Cancelación automática

Al pasar una solicitud a `RECHAZADA`, todas sus propuestas `PENDIENTE` (de entrega de solicitud, adicionales y recurrentes con esa referencia) pasan a `CANCELADA`. Al pasar a `CERRADA` solo se cancelan las de entrega de la solicitud, porque una solicitud cerrada sigue sirviendo de referencia para entregas adicionales y recurrentes. En ambos casos quedan con `cancelReason` = "Solicitud <estado>".

## API

### Portal (`@Roles(['client'])`, base `/api/client-portal/organizations/:organizationId`)

| Método | Ruta | Cambio |
|---|---|---|
| `POST` | `/requests/:id/respond` | Con `delivery` crea propuesta `ENTREGA_SOLICITUD` (ya no programa) |
| `POST` | `/requests/:id/delivery-proposal` | Nuevo: "Proponer entrega" tras un rechazo |
| `POST` | `/deliveries` | Crea propuesta `ENTREGA_ADICIONAL` |
| `POST` | `/deliveries/recurring` | Crea propuesta `ENTREGA_RECURRENTE` |
| `PATCH` | `/deliveries/recurring/:id` | Sin cambio (pausar/reanudar/terminar) + correo al comercial |
| `POST` | `/delivery-proposals/replacements` | Nuevo: reemplazo (`replacesScheduledServiceId` o `replacesFixedRouteId` + datos nuevos) |
| `GET` | `/delivery-proposals` | Nuevo: lista del cliente (`status`, últimos 90 días + pendientes) |
| `POST` | `/delivery-proposals/:id/cancel` | Nuevo |

### Interno (`@MemberHasPermission`, base `/api/delivery-proposals`)

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/` (filtros `status`, `kind`, `clientId`, `wasteRequestId`, `search`, paginación) | `deliveryProposal:read` |
| `GET` | `/pending-count` | `deliveryProposal:read` |
| `GET` | `/:id` (con "Actual" si es reemplazo) | `deliveryProposal:read` |
| `POST` | `/:id/approve` (ajustes opcionales) | `deliveryProposal:approve` |
| `POST` | `/:id/reject` (`reason`) | `deliveryProposal:approve` |

Esquemas Zod en `@repo/shared` (`schemas/delivery-proposal.ts`): propuesta, viaje (`trips.max(1)`), residuos, ajustes de aprobación, rechazo, cancelación, reemplazo y respuesta de lista.

## Fuera de alcance (flujos)

- Aprobación desde el correo (enlace directo de aprobar/rechazar).
- Asistente de IA: no gana herramientas de aprobación en este spec.
- Reprogramación por el comercial: sigue igual, sin propuesta.

## Criterios de aceptación

1. Al aceptar una cotización sin recogida con entrega, la solicitud queda `PROGRAMADA` y pendiente de programación, sin servicio, y la propuesta aparece en "Programaciones por aprobar" con el contador del menú actualizado.
2. El comercial aprueba la propuesta (con y sin ajustes): se crea el servicio, la solicitud deja de estar pendiente y el cliente recibe campana y correo ("Aprobada" o "Aprobada con cambios").
3. El comercial rechaza con motivo: el cliente ve el motivo en el detalle y en "Programaciones enviadas", y puede "Proponer entrega" de nuevo.
4. Una entrega adicional y unas entregas recurrentes solo aparecen como servicio/ruta después de aprobadas.
5. "Solicitar cambio" sobre un servicio o una ruta aprobados mantiene lo original hasta aprobar el reemplazo; al aprobarlo se aplica el cambio; al rechazarlo queda el original.
6. Pausar, reanudar y terminar una ruta recurrente funcionan sin aprobación y avisan al comercial.
7. Un cliente nuevo que acepta queda `BLOQUEADA`; tras revalidar pasa a `PROGRAMADA` pendiente y no se programa sola; la propuesta no se puede aprobar antes.
8. El cliente cancela una propuesta pendiente; una solicitud rechazada o cerrada cancela sus propuestas pendientes.
9. Un miembro sin `deliveryProposal:approve` ve la bandeja en solo lectura; uno sin `deliveryProposal:read` no ve la página en el menú ni puede abrirla.
10. Dos personas aprobando la misma propuesta: la segunda recibe "Esta programación ya fue revisada."
11. Báscula, vista semanal, atrasos y portal del conductor no muestran nada de las propuestas pendientes.

## Archivos impactados (referencia)

- `apps/api/prisma/schema.prisma` + migración
- `packages/shared` (`schemas/delivery-proposal.ts`, `access-control.ts`)
- `apps/api/src/modules/bioger-360/delivery-proposals/` (nuevo submódulo), `client-portal/` (aceptación, entregas, reemplazos), `waste-requests/` (`applyClientDecision`, revalidación, cancelación automática, detalle)
- `apps/api/src/modules/route-scheduling/` (`ClientDeliveriesService`, `ClientRecurringDeliveriesService`: actualizar servicio y terminar ruta por reemplazo)
- `apps/api/src/modules/mail/` (métodos nuevos de `MailPort` y plantillas)
- `apps/web/src/routes/delivery-proposals.tsx`, `components/forms/DeliveryProposalReviewForm.tsx`, `lib/nav-links.ts`, `components/AppLayout.tsx`, `routes/waste-requests.tsx`
- `apps/web/src/components/client-deliveries/*`, `components/portal/PortalAcceptDeliveryDialog.tsx`, `routes/portal/$id.tsx`, `lib/portal-timeline.ts`, `components/portal/PortalServicesTable.tsx`
