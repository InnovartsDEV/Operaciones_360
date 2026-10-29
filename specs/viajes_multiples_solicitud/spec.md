# Viajes múltiples por solicitud

> Estado: **Etapa 1 (varios vehículos) implementada**, pendiente revisión manual (T6.2). **Etapa 2** (avance en kg, reparto del neto, `EN_EJECUCION`, cierre manual con avisos, vigencia de contrato) **diseñada para construir** — ver más abajo, [plan.md](./plan.md) fases 7–13 y [tasks.md](./tasks.md). La aprobación de propuestas vive en [`aprobacion_programacion_cliente`](../aprobacion_programacion_cliente/spec.md), fuente de verdad del modelo de propuesta.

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

# Etapa 2 — Avance en kg, reparto del neto, `EN_EJECUCION` y vigencia

> Estado: **spec aprobada para construir (2026-10-27)**. Plan en [plan.md](./plan.md) (fases 7–13), requisitos en [tasks.md](./tasks.md), escenarios de prueba en [pruebas-etapa2.md](./pruebas-etapa2.md). Reemplaza el borrador original (viaje exclusivo, cierre automático por faltante, tabla de vehículos del contrato), descartado el 2026-10-24.

## Modelo operativo (punto de partida)

- Una **solicitud** es única y pertenece a un solo cliente. Puede atenderse con varios vehículos (Etapa 1), en uno o varios días.
- Un **vehículo/conductor** atiende en el mismo día varias solicitudes, servicios adicionales del cliente y paradas de ruta fija, según la capacidad del vehículo.
- El vehículo **entra y sale de báscula varias veces al día**. Cada entrada es un `DisposalTrip` (`tripNumber` 1..n por vehículo y día). Al registrar la entrada, el viaje toma todos los servicios del vehículo en `PENDIENTE_INGRESO`. Por eso un viaje puede mezclar solicitudes de distintos clientes, servicios adicionales y rutas fijas.
- Todo esto ya funciona hoy. La Etapa 2 no cambia cómo se forman los viajes: agrega **cuántos kg le tocan a cada uno** y qué pasa con la solicitud según eso.

## Historias de usuario

1. **Avance**: como comercial y como cliente quiero ver cuántos kg se pidieron, cuántos se han llevado (pesados en báscula), cuántos faltan o sobran, por residuo y por vehículo/tiquete.
2. **Reparto justo**: como operador de báscula, cuando un viaje lleva residuos de varias solicitudes, quiero que el neto se reparta según lo declarado de cada una, y poder digitar los kg cuando no hay una cantidad convertible.
3. **Cierre controlado**: como comercial quiero que la solicitud no se cierre sola. Quiero un aviso cuando ya se llevó lo pedido (con tolerancia), cuando hay excedente o cuando se acabaron los vehículos y falta peso. Y quiero cerrarla a mano con motivo.
4. **Vigencia**: como comercial no quiero programar servicios de un cliente fuera de la vigencia de su contrato.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Viajes compartidos | Permitidos (sin `exclusiveTrip`). El neto del viaje se reparte entre **todas** sus entradas (servicio × residuo) en proporción a los kg declarados |
| Entrada sin kg declarados | **El operador de báscula digita los kg** de esa entrada al registrar el ingreso. No se reparte en partes iguales |
| Servicios adicionales | **Van aparte**: lo pesado de una entrega adicional (`referenceWasteRequestId`) no suma al avance de la solicitud de referencia |
| Rutas fijas | Sus entradas reciben su parte del neto (reparto correcto del viaje), pero no suman a ninguna solicitud |
| Cierre | **Nunca automático.** Cierre manual con motivo. Al cerrar se cancelan los vehículos no ejecutados y las propuestas pendientes |
| Tolerancia | **Un % global por organización** en la configuración de solicitudes (`/waste-requests/settings`). Por defecto 5 % |
| Sugerencia de cierre | Cuando `llevado ≥ solicitado × (1 − tolerancia)`, se avisa una vez al comercial |
| Excedente | Se muestra en el avance **y se avisa** una vez al comercial. No cambia el cobro |
| Faltante sin vehículos | Si todos los vehículos no cancelados ya se pesaron y el llevado no alcanza el umbral, la solicitud vuelve a `pendienteDeProgramacion` y se avisa al comercial |
| Nuevo estado | `EN_EJECUCION` tras el primer viaje `FINALIZADO` con entradas de la solicitud |
| Vigencia del contrato | Entra en esta etapa. Bloquea programar fuera de vigencia todo servicio del cliente. Si el cliente no tiene fechas de contrato, se programa libremente |
| `tripsCount` | No se modifica (es lo cotizado). La sugerencia de vehículos se calcula con el faltante real |
| Pruebas | Pruebas automáticas (Jest) del reparto, el avance y las decisiones de estado y avisos (excepción acordada a la regla de no escribir pruebas nuevas), matriz de escenarios manual y script de datos de prueba |

## Decisiones adicionales (a validar si no convienen)

- **Kg declarados por entrada**: se toman en este orden:
  1. Descargas del conductor de ese servicio y residuo, convertidas a kg (`CONDUCTOR`).
  2. Si no hay, la cantidad declarada en `ScheduledServiceWasteType` (entregas del cliente o rutas fijas) (`CLIENTE`).
  3. Si ninguna convierte a kg, el operador **debe** digitarlos (`BASCULA`).

  El formulario de ingreso muestra todos prellenados y editables. Si el operador cambia un valor, la fuente pasa a `BASCULA` y queda auditado.
- **Momento del reparto**: cuando el viaje pasa a `FINALIZADO` (salida registrada, o descarga confirmada en vehículos con tara). Antes no hay `allocatedNetWeight`.
- **Redondeo**: 2 decimales. La diferencia de redondeo se suma a la entrada con más kg declarados, para que la suma sea exactamente el neto. Neto 0 → todas las entradas en 0.
- **Avance por residuo**: una entrada suma al ítem de la solicitud con su mismo `wasteTypeId`. Si el residuo no está en la solicitud, suma solo al total y se muestra como "Otros residuos".
- **Solicitado sin kg**: si algún ítem no convierte a kg, `WasteRequest.requestedKg = null`. Sin solicitado no hay % de avance, ni sugerencia de cierre, ni excedente. Cuando todos los vehículos se pesan, se avisa "Todos los vehículos fueron pesados, revisa y cierra". El avance por ítem sí se muestra en los ítems que convierten.
- **Recálculo**: `deliveredKg` (ítem y solicitud) se **recalcula sumando** desde `DisposalTripEntry.allocatedNetWeight` cada vez que finaliza un viaje con entradas de la solicitud. No se incrementa. Hoy no existe corrección de pesos; si se agrega después, debe llamar al mismo recálculo.
- **`EN_EJECUCION`**: estado del sistema (no se elige a mano). Transiciones: `PROGRAMADA → EN_EJECUCION` (sistema), `EN_EJECUCION → CERRADA` (manual). En `EN_EJECUCION` se pueden agregar, reprogramar y cancelar vehículos, proponer y aprobar entregas del cliente, y la solicitud sirve de referencia para entregas adicionales y recurrentes, igual que en `PROGRAMADA`.
- **`pendienteDeProgramacion`**: `true` cuando la solicitud (`PROGRAMADA` o `EN_EJECUCION`) no tiene vehículos no cancelados por ejecutar o pesar **y** (no tiene ninguno, o el llevado no alcanza el umbral con `requestedKg` conocido). Agregar un vehículo lo pone en `false`.
- **Avisos** (un correo a `commercialEmails`, una sola vez cada uno, marcados con fecha en la solicitud): sugerencia de cierre (`closeSuggestedAt`), excedente (`overageNotifiedAt`), faltante sin vehículos o "todos pesados" (`shortfallNotifiedAt`, se limpia al agregar un vehículo para que pueda volver a avisar).
- **Cierre manual**: desde `PROGRAMADA` o `EN_EJECUCION`, con motivo obligatorio y permiso `wasteRequest:update`. Se rechaza (409) si algún vehículo está `EN_RUTA`, `RECOLECTANDO`, `PENDIENTE_INGRESO` o en un viaje de báscula sin finalizar. Los vehículos `PROGRAMADO`/`CONFIRMADO` se cancelan y las propuestas pendientes se cancelan.
- **Vigencia en solicitudes**: si la solicitud tiene `contractStartDate`/`contractEndDate`, toda fecha de servicio debe caer dentro, y si no, 400 "La fecha debe estar dentro de la vigencia del contrato (dd/mm/aaaa – dd/mm/aaaa)". Aplica a:
  - `confirmScheduling` (por fila);
  - agregar y reprogramar vehículo;
  - aprobación de propuestas con ajustes;
  - reprogramar entrega del cliente.

  La aceptación del cliente y las entregas adicionales/recurrentes ya lo validan hoy.
- **Vigencia en rutas fijas de Bioger**: la parada de un cliente se cubre en una fecha si alguna solicitud del cliente en `PROGRAMADA`, `EN_EJECUCION` o `CERRADA` tiene contrato con esa fecha dentro de su vigencia. Un cliente sin ninguna solicitud con fechas de contrato no tiene restricción.
  - Al generar los servicios del día, una parada no cubierta **no genera servicio**, queda registrada en el log y la vista semanal la marca "Fuera de vigencia".
  - Al crear o editar la ruta, se muestra una advertencia (no bloquea) por cada cliente sin vigencia en el rango de la ruta.
  - `route-scheduling` lo consulta por un puerto nuevo (`CLIENT_CONTRACT_COVERAGE_PORT`) que implementa `scheduling-integration`.
- **Sugerencia en el diálogo de programación**: antes del primer pesaje sigue precargando `max(1, tripsCount)` filas. Después muestra "Faltan X kg" y la capacidad sumada de las filas (`Σ pesoMaximoKg`), con aviso no bloqueante si la capacidad no cubre el faltante. No crea filas sola.

## Contexto técnico (estado actual)

- `DisposalTripEntry` es por servicio × residuo (`@@unique([scheduledServiceId, wasteTypeId])`), sin peso propio. El neto vive en `DisposalTrip.netWeight`.
- Los kg declarados ya se calculan para el viaje completo (`declaredWeightOf` con `sumToKg`, solo descargas del conductor), pero no por entrada.
- La finalización del viaje avisa a bioger por `SERVICE_COMPLETION` → `WasteRequestCompletionAdapter` → `closeForCompletedServices` → `closeIfFullyWeighed` (cierre automático actual, que se elimina).
- `syncAfterServiceChange` también cierra automáticamente al cancelar vehículos. Se elimina.
- Las entregas adicionales tienen `externalRequestId` propio y `referenceWasteRequestId` hacia la solicitud. El avance solo cuenta servicios con `externalRequestId = WasteRequest.id`.
- `WasteRequestNotificationSettings` (por organización) guarda los correos comerciales/contables y es lo que edita `/waste-requests/settings`.
- La vigencia ya se valida en la aceptación del cliente (`waste-requests.service.ts` ~L285) y en entregas adicionales/recurrentes (`DeliveryEligibilityService.requireEligible`).
- Muchos puntos comparan `status === 'PROGRAMADA'`: vehículos, propuestas, atraso, línea de tiempo del portal, filtros, IA, exportaciones, `ELIGIBLE_REFERENCE_STATUSES`. Todos deben aceptar también `EN_EJECUCION`.

## Diseño de base de datos

```prisma
enum WasteRequestStatus {
  // ...
  EN_EJECUCION
}

enum DeclaredKgSource {
  CONDUCTOR
  CLIENTE
  BASCULA
}

model DisposalTripEntry {
  // ...
  declaredKg         Decimal?          @map("declared_kg") @db.Decimal(12, 2)
  declaredKgSource   DeclaredKgSource? @map("declared_kg_source")
  allocatedNetWeight Decimal?          @map("allocated_net_weight") @db.Decimal(12, 2)
}

model WasteRequestItem {
  // ...
  requestedKg Decimal? @map("requested_kg") @db.Decimal(12, 2)
  deliveredKg Decimal  @default(0) @map("delivered_kg") @db.Decimal(12, 2)
}

model WasteRequest {
  // ...
  requestedKg         Decimal?  @map("requested_kg") @db.Decimal(12, 2)
  deliveredKg         Decimal   @default(0) @map("delivered_kg") @db.Decimal(12, 2)
  progressUpdatedAt   DateTime? @map("progress_updated_at")
  closeSuggestedAt    DateTime? @map("close_suggested_at")
  overageNotifiedAt   DateTime? @map("overage_notified_at")
  shortfallNotifiedAt DateTime? @map("shortfall_notified_at")
}

model WasteRequestNotificationSettings {
  // ...
  closeTolerancePercent Decimal @default(5) @map("close_tolerance_percent") @db.Decimal(5, 2)
}
```

- Migración: columnas nuevas y valor `EN_EJECUCION`. `requestedKg` de ítems y solicitudes existentes se llena con un script de recálculo. Como los datos son desechables, también vale reiniciar la base. Los viajes ya finalizados no se reparten.
- Faltante = `max(0, requestedKg − deliveredKg)` y excedente = `max(0, deliveredKg − requestedKg)`. Se calculan, no se guardan.

## Lógica de dominio (funciones puras, con pruebas Jest)

- `route-scheduling/disposal-trips/domain/net-weight-allocation.ts`
  - `resolveDeclaredKg(entry, discharges, serviceWasteTypes, units, operatorKg?) → { kg, source } | null`
  - `allocateNetWeight(netWeight, entries[{ id, declaredKg }]) → Map<id, allocated>`: proporcional, 2 decimales, residuo a la mayor.
- `bioger-360/waste-requests/domain/waste-request-progress.ts`
  - `computeProgress(items, entries) → { items[{ itemId, requestedKg, deliveredKg }], otherKg, requestedKg, deliveredKg, shortfallKg, overageKg, percent }`
  - `decideProgressActions({ status, progress, tolerancePercent, pendingServices, activeServices, flags }) → { nextStatus?, pendienteDeProgramacion, notify: ('CLOSE_SUGGESTED' | 'OVERAGE' | 'SHORTFALL' | 'ALL_WEIGHED')[] }`

## Contratos (`@repo/shared`)

- `WASTE_REQUEST_STATUSES` con `EN_EJECUCION`, etiqueta "En ejecución", badge, y transiciones `PROGRAMADA: [..., 'EN_EJECUCION']`, `EN_EJECUCION: ['CERRADA']`. `EN_EJECUCION` va en `WASTE_REQUEST_SYSTEM_ONLY_STATUSES`. Helper `isWasteRequestInProgress(status)` = `PROGRAMADA | EN_EJECUCION`.
- `disposalTripEntryInputSchema.declaredKg?: number > 0`.
- Vista del viaje: por entrada `declaredKg`, `declaredKgSource`, `allocatedNetWeight`, y en el ingreso las sugerencias `suggestedDeclaredKg`/`suggestedSource`.
- `WasteRequest` (detalle, lista y portal): `progress: { requestedKg, deliveredKg, shortfallKg, overageKg, percent, tolerancePercent, closeSuggested, items[], otherKg, trips[{ tripId, ticketNumber, plate, serviceDate, allocatedKg }] }`.
- `closeWasteRequestSchema = { reason: string (min 5) }`.
- Configuración: `closeTolerancePercent` (0–50) en el schema de la configuración de solicitudes.

## API

- Báscula `registerEntry`: acepta `declaredKg` por entrada, resuelve los kg declarados y rechaza (400, indicando generador y residuo) si alguna entrada queda sin kg. Guarda `declaredKg`/`declaredKgSource`.
- Finalización del viaje (`registerExit`, `confirmUnload` con tara): reparte el neto en la misma transacción y luego avisa por `SERVICE_COMPLETION`.
- `closeForCompletedServices` → `recomputeProgressForServices`: recalcula el avance, pasa a `EN_EJECUCION`, actualiza `pendienteDeProgramacion` y envía avisos. No cierra.
- `POST /api/waste-requests/:id/close` (`wasteRequest:update`, auditado): cierre manual. `changeStatus` a `CERRADA` usa el mismo camino.
- Vigencia: validación común `assertWithinContract(wasteRequest, dates[])` en todos los puntos de programación listados arriba. Puerto `CLIENT_CONTRACT_COVERAGE_PORT` para las rutas fijas.
- `GET`/`PATCH` de la configuración de solicitudes con `closeTolerancePercent`.
- Correo: nuevos métodos en `MailPort` (`sendWasteRequestProgressNotice` con tipo `CLOSE_SUGGESTED | OVERAGE | SHORTFALL | ALL_WEIGHED`) encolados como los demás.

## UI

**Interno**
- Detalle de la solicitud: bloque **Avance**:
  - barra solicitado/llevado con marca de tolerancia;
  - faltante o excedente;
  - tabla por residuo;
  - tabla por viaje/tiquete con kg asignados.

  Banner cuando hay sugerencia de cierre, excedente o faltante sin vehículos. Botón **Cerrar solicitud** (motivo obligatorio) para `PROGRAMADA`/`EN_EJECUCION`.
- Lista de solicitudes: estado `EN_EJECUCION` con su badge y % de avance. Filtro por estado incluye "En ejecución".
- Diálogo de programación: "Faltan X kg" y capacidad sumada de las filas con aviso no bloqueante. Error de vigencia por fila.
- Báscula (`WeighingEntryForm`): columna **Kg declarados** por entrada, prellenada con la fuente, editable, obligatoria si está vacía. El detalle del viaje finalizado muestra los kg asignados por entrada.
- Tiquete PDF: columna de kg asignados por línea.
- `/waste-requests/settings`: campo "Tolerancia para sugerir cierre (%)".
- Rutas fijas: advertencia de vigencia al crear o editar. La vista semanal marca las paradas "Fuera de vigencia".

**Portal**
- Detalle `/portal/:id`: barra de avance (solicitado/llevado/faltante), kg por residuo y por tiquete. Estado "En ejecución" en la lista y la línea de tiempo.

## Criterios de aceptación

1. Una solicitud de 10.000 kg con dos vehículos de 7.000 kg: el primer viaje (neto 6.800) la pasa a `EN_EJECUCION` con 68 %. El segundo (neto 3.000) deja 98 % y avisa sugerencia de cierre. No se cierra sola.
2. Un viaje con A (2.000 kg declarados) y B (3.000 kg) y neto 4.500 asigna A = 1.800 y B = 2.700. Cada solicitud suma solo lo suyo.
3. Un viaje con A + parada de ruta fija + entrega adicional de A reparte el neto entre las tres entradas. A suma solo su entrada.
4. Una entrada sin kg convertibles impide registrar el ingreso hasta que el operador digite los kg. La fuente queda `BASCULA`.
5. El mismo vehículo con tres entradas en el día reparte cada tiquete por separado.
6. Todos los vehículos pesados con 70 % → `pendienteDeProgramacion = true` y aviso de faltante. Agregar un vehículo lo limpia.
7. Pesar 11.000 de 10.000 avisa excedente y sugerencia de cierre una sola vez cada uno.
8. El vehículo con tara reparte al confirmar la descarga.
9. El redondeo suma exactamente el neto (1.000 entre tres iguales → 333,33 / 333,33 / 333,34).
10. El cierre manual con un vehículo en báscula se rechaza. Con vehículos `PROGRAMADO` los cancela y cierra con el motivo.
11. Con `requestedKg = null` no hay % ni sugerencia. Al pesar todo se avisa "todos pesados".
12. Programar, agregar, reprogramar o aprobar fuera de vigencia → 400. Un cliente sin contrato programa libre. Una parada de ruta fija fuera de vigencia no genera servicio y se marca en la vista semanal.
13. En `EN_EJECUCION` se pueden agregar, reprogramar y cancelar vehículos y aprobar propuestas.
14. El portal muestra el avance y el estado "En ejecución".
15. Cambiar la tolerancia a 0 % hace que la sugerencia solo aparezca al 100 %.
16. `check-types`, lint, la suite existente y las pruebas nuevas de reparto, avance y decisiones en verde.

## Fuera de alcance (Etapa 2)

- Cobro por excedente o por viaje real (la cotización sigue igual).
- Corrección de pesos de viajes finalizados.
- Repartir viajes finalizados antes de esta etapa.
- Avance de las entregas adicionales como solicitud propia.
