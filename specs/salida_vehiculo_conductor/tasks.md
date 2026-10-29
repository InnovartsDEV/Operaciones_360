# Requisitos EARS por tarea — Salida del vehículo

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos

### T1.1 Prisma y migración

- **T1.1-R1** (Ubicuo) El esquema deberá declarar el enum `VehicleDepartureSource` con `VEHICULO` y `RUTA_FIJA`.
- **T1.1-R2** (Ubicuo) El esquema deberá declarar `VehicleDeparture` (`vehicle_departures`) con `organizationId`, `vehicleId` (FK `vehicles`), `driverId` (FK `drivers`), `serviceDate` (fecha), `departedAt`, `lat`, `lng`, `checklist` (JSON), `source` y `createdAt`.
- **T1.1-R3** (Ubicuo) La base de datos deberá tener un índice único `(vehicle_id, service_date)` en `vehicle_departures` y un índice por `organization_id`.
- **T1.1-R4** (Evento) Cuando se aplique la migración, el sistema deberá crear una `vehicle_departure` con `source = 'RUTA_FIJA'` por cada par `(vehicle_id, service_date)` de `route_departures`, tomando la salida más temprana.
- **T1.1-R5** (Ubicuo) `RouteDeparture` no deberá cambiar de estructura.
- **T1.1-R6** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración.

### T1.2 Contratos compartidos

- **T1.2-R1** (Ubicuo) `@repo/shared` deberá exportar `vehicleDepartureSchema` con `checklist` (4 ítems en `true`) y `lat`/`lng` opcionales.
- **T1.2-R2** (Ubicuo) `startRouteSchema.checklist` deberá ser opcional, manteniendo los 4 ítems en `true` cuando se envía.
- **T1.2-R3** (Ubicuo) `@repo/shared` deberá exportar `DriverVehicleDepartureStatus` (`vehicleId`, `plate`, `name`, `departure | null`) y `DriverVehicleDeparture` (`departedAt`, `source`, `checklist`).
- **T1.2-R4** (Ubicuo) `DriverServiceDetail` deberá incluir `vehicleDeparted: boolean` y `DriverRouteDetail` deberá incluir `vehicleDeparture: { departedAt: string; source: 'VEHICULO' | 'RUTA_FIJA' } | null`.
- **T1.2-R5** (Ubicuo) `@repo/shared` deberá exportar `VEHICLE_DEPARTURE_REQUIRED_MESSAGE` = "Confirma la salida del vehículo en la pestaña Vehículo antes de iniciar ruta.".
- **T1.2-R6** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2.1 Repositorio de salidas

- **T2.1-R1** (Ubicuo) El sistema deberá exponer un puerto `VEHICLE_DEPARTURE_REPOSITORY` con `findForVehiclesOnDate(vehicleIds, date)` y `create(input)`.
- **T2.1-R2** (No deseado) Si `create` viola el único `(vehicleId, serviceDate)`, entonces el repositorio deberá lanzar `VehicleDepartureAlreadyExistsError`.
- **T2.1-R3** (Opcional) Donde `startRoute` del repositorio de rutas reciba `vehicleDeparture`, el sistema deberá crearla en la misma transacción que la `RouteDeparture`.

### T2.2 Endpoints de la pestaña Vehículo

- **T2.2-R1** (Evento) Cuando el conductor llame `GET /api/driver-portal/vehicle/departures`, el sistema deberá devolver los vehículos de su alcance con servicios no cancelados hoy, más el vehículo de su ruta del día, cada uno con su salida de hoy o `null`, ordenados por placa.
- **T2.2-R2** (Evento) Cuando el conductor llame `POST /api/driver-portal/vehicle/:vehicleId/departure` con la lista completa, el sistema deberá crear la salida de hoy con `source = VEHICULO`, su `driverId` y la ubicación si llegó.
- **T2.2-R3** (No deseado) Si el vehículo no está en `scope.vehicleIds`, entonces el sistema deberá responder 404 "Vehículo no encontrado.".
- **T2.2-R4** (No deseado) Si el vehículo ya tiene salida hoy, entonces el sistema deberá responder 409 "La salida de este vehículo ya fue registrada hoy.".
- **T2.2-R5** (No deseado) Si falta algún ítem de la lista o no está en `true`, entonces el sistema deberá responder 400.

### T2.3 Inicio de ruta fija, bloqueo y detalles

- **T2.3-R1** (Estado) Mientras el vehículo de la ruta tenga salida hoy, `startRoute` no deberá exigir `checklist` y deberá copiar la lista de esa salida en `RouteDeparture.checklist`.
- **T2.3-R2** (Estado) Mientras el vehículo de la ruta no tenga salida hoy, `startRoute` deberá exigir la lista completa y crear la `VehicleDeparture` con `source = RUTA_FIJA` en la misma transacción.
- **T2.3-R3** (No deseado) Si se inicia una ruta sin salida previa y sin lista completa, entonces el sistema deberá responder 400 "Completa todos los puntos de la revisión antes de iniciar la ruta.".
- **T2.3-R4** (No deseado) Si un servicio de cualquier origen intenta pasar de `CONFIRMADO` a `EN_RUTA` y su vehículo no tiene salida hoy, entonces el sistema deberá responder 400 con `VEHICLE_DEPARTURE_REQUIRED_MESSAGE` sin modificar el servicio.
- **T2.3-R5** (Ubicuo) `PROGRAMADO → CONFIRMADO` y `EN_RUTA → RECOLECTANDO` no deberán cambiar.
- **T2.3-R6** (Ubicuo) El detalle de servicio deberá incluir `vehicleDeparted` según la salida de hoy de su vehículo.
- **T2.3-R7** (Ubicuo) El detalle de ruta deberá incluir `vehicleDeparture` del vehículo de la ruta hoy.
- **T2.3-R8** (Ubicuo) La suite existente deberá pasar (ajustando solo fixtures/mocks).

---

## Fase 3 — Frontend

### T3.1 `DepartureChecklist` e inicio de ruta fija

- **T3.1-R1** (Ubicuo) El sistema deberá exponer `DepartureChecklist` (4 ítems, verde y tachado al marcar) reutilizado por la pestaña Vehículo y `StartRouteDialog`.
- **T3.1-R2** (Estado) Mientras la ruta tenga `vehicleDeparture`, `StartRouteDialog` deberá mostrar los ítems marcados y deshabilitados con la nota "Revisión hecha a las {hora} en Mi vehículo" y habilitar el inicio solo con la tripulación confirmada.
- **T3.1-R3** (Estado) Mientras la ruta tenga `vehicleDeparture`, el inicio no deberá enviar `checklist`.
- **T3.1-R4** (Estado) Mientras la ruta no tenga `vehicleDeparture`, `StartRouteDialog` deberá comportarse como antes.

### T3.2 Pestaña Vehículo

- **T3.2-R1** (Ubicuo) La pestaña deberá mostrar la sección "Salida de hoy" arriba de los documentos con una tarjeta por vehículo de `vehicle/departures`.
- **T3.2-R2** (Estado) Mientras un vehículo no tenga salida, su tarjeta deberá mostrar la lista y "Confirmar y salir a ruta" con opacidad reducida y sin acción hasta marcar los 4 ítems.
- **T3.2-R3** (Evento) Cuando el conductor confirme, el sistema deberá enviar la ubicación si está disponible, mostrar un toast y refrescar los datos del portal.
- **T3.2-R4** (Estado) Mientras un vehículo tenga salida, su tarjeta deberá mostrar "Salida registrada a las {hora}" (y "desde ruta fija" si aplica) con la lista en solo lectura.
- **T3.2-R5** (Estado) Mientras no haya vehículos en la respuesta, la sección deberá mostrar "No tienes servicios hoy. La salida se registra el día que tengas servicios.".
- **T3.2-R6** (Ubicuo) Los documentos vencidos o por vencer deberán seguir mostrando su alerta con días restantes sin bloquear la salida.

### T3.3 Detalle de servicio

- **T3.3-R1** (Estado) Mientras el servicio esté `CONFIRMADO` y `vehicleDeparted` sea `false`, el detalle deberá reemplazar "Iniciar ruta" por el aviso "Confirma la salida del vehículo antes de iniciar ruta." y el botón "Ir a Mi vehículo".
- **T3.3-R2** (Ubicuo) `VEHICLE_DEPARTURE_REQUIRED_MESSAGE` y los mensajes nuevos de salida deberán estar en la lista blanca de `i18n-errors` para mostrarse tal cual en toasts.

---

## Fase 4 — Verificación

### T4.1 Verificación automática

- **T4.1-R1** (Ubicuo) `pnpm check-types` no deberá presentar errores nuevos.
- **T4.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` no deberán presentar errores nuevos.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T4.2 Revisión manual

- **T4.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–8 del spec.
