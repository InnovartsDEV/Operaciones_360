# Salida del vehículo (lista de verificación diaria)

## Historia de usuario

Como conductor, antes de salir a mi primer servicio del día quiero confirmar en la pestaña **Vehículo** que el vehículo cumple las precondiciones (documentos, mantenimiento, combustible y kit de seguridad), para quedar habilitado a ejecutar los servicios del día.

Como coordinación, quiero que ningún servicio (puntual, solicitud o ruta fija) pase a "En ruta" sin que el vehículo haya registrado su salida del día.

Origen: CU-04 · "Verificar precondiciones del vehículo y confirmar salida a ruta".

## Contexto técnico (estado actual)

**Ya existe:**
- Lista de 4 ítems (`DEPARTURE_CHECKLIST_KEYS`: `documents`, `maintenance`, `fuel`, `safetyKit`, con `DEPARTURE_CHECKLIST_LABELS`) **solo** en el diálogo "Iniciar ruta fija" (`StartRouteDialog.tsx`), junto con la confirmación de tripulación. `startRouteSchema` exige `crewConfirmed: true` y los 4 ítems en `true`.
- `RouteDeparture` (`route_departures`): una por ruta fija y fecha (`@@unique([fixedRouteId, serviceDate])`), guarda `vehicleId`, `driverId`, `checklist` (JSON), `crew`, `lat`/`lng`. Al crearla, los servicios `PROGRAMADO` de esa ruta pasan a `CONFIRMADO` (`servicesToConfirmOnDeparture`).
- `advanceService` (`driver-portal.service.ts`): `PROGRAMADO → CONFIRMADO → EN_RUTA → RECOLECTANDO`. Para ruta fija, `PROGRAMADO → CONFIRMADO` exige la salida de la ruta (`assertRouteDeparted`). Los puntuales y solicitudes no exigen ninguna lista.
- Pestaña **Vehículo** (`routes/conductor/vehiculo.tsx`): solo documentos del vehículo (SOAT, tecnomecánica, póliza ambiental) con estado y días restantes (`VehicleDocumentsList`, `summarizeVehicleDocuments`); informativos, no bloquean. El vehículo se resuelve por la ruta fija del conductor (`resolveDriverVehicleRoute`).
- El alcance del conductor (`scope.vehicleIds`) une vehículos asignados (`vehicleAssigned`) y vehículos de sus rutas fijas.
- Detalle de servicio (`routes/conductor/servicios/$id.tsx`): botón principal según `NEXT_ACTION` (`CONFIRMADO` → "Iniciar ruta").

**No existe:**
- Salida del vehículo independiente de una ruta fija.
- Bloqueo de "Iniciar ruta" para puntuales y solicitudes.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Bloqueo | Puntuales, solicitudes **y** rutas fijas del día no pasan a "En ruta" sin la salida del vehículo |
| Ruta fija | La lista hecha al iniciar una ruta fija **cuenta** como salida del vehículo (una sola lista por vehículo y día) |
| Inicio de ruta fija con salida previa | Si ya se hizo la salida en Vehículo, "Iniciar ruta fija" muestra la lista ya marcada y **solo pide tripulación** |
| Sin salida | En el detalle del servicio aparece el aviso "Confirma la salida del vehículo" con botón a la pestaña Vehículo, en lugar de "Iniciar ruta" |

## Decisiones adicionales (a validar si no convienen)

### Datos
- Modelo nuevo **`VehicleDeparture`** (`vehicle_departures`): `id`, `organizationId`, `vehicleId` (FK `Vehicle`), `driverId` (FK `Drivers`), `serviceDate` (`@db.Date`), `departedAt`, `lat?`, `lng?`, `checklist` (JSON), `source` (enum nuevo `VehicleDepartureSource { VEHICULO, RUTA_FIJA }`), `createdAt`. Único `[vehicleId, serviceDate]`. Es la **única** fuente para saber si un vehículo salió hoy.
- `RouteDeparture` no cambia de estructura.
- **Migración con backfill**: por cada `(vehicle_id, service_date)` de `route_departures` se crea una `vehicle_departure` (`source = RUTA_FIJA`, la más temprana), para que las rutas ya iniciadas no queden bloqueadas.

### API
- `GET /api/driver-portal/vehicle/departures` → vehículos del conductor con servicios hoy (no cancelados) más el vehículo de su ruta del día, cada uno con `{ vehicleId, plate, name, departure: { departedAt, source, checklist } | null }`. Ordenados por placa.
- `POST /api/driver-portal/vehicle/:vehicleId/departure` (cuerpo `{ checklist, lat?, lng? }`, los 4 ítems en `true`):
  - El vehículo debe estar en `scope.vehicleIds` → si no, 404 "Vehículo no encontrado.".
  - Si ya hay salida hoy → 409 "La salida de este vehículo ya fue registrada hoy.".
  - Crea `VehicleDeparture` con `source = VEHICULO`.
- **Inicio de ruta fija** (`startRoute`):
  - `startRouteSchema.checklist` pasa a ser **opcional**.
  - Si el vehículo de la ruta ya tiene salida hoy: no exige lista; `RouteDeparture.checklist` copia la de la salida existente.
  - Si no la tiene: exige la lista completa (400 "Completa todos los puntos de la revisión antes de iniciar la ruta.") y, en la misma transacción, crea la `VehicleDeparture` con `source = RUTA_FIJA`.
- **`advanceService`**: al pasar `CONFIRMADO → EN_RUTA` (cualquier origen), si el vehículo del servicio no tiene salida hoy → 400 `VEHICLE_DEPARTURE_REQUIRED_MESSAGE` = "Confirma la salida del vehículo en la pestaña Vehículo antes de iniciar ruta.".
- `GET services/:id` (detalle) agrega `vehicleDeparted: boolean`. `GET routes/:id` agrega `vehicleDeparture: { departedAt, source } | null` del vehículo de la ruta.

### UI — Pestaña Vehículo
- Nueva sección **"Salida de hoy"** arriba de documentos, con una tarjeta por vehículo de `vehicle/departures`:
  - Sin salida: lista de 4 ítems (mismo estilo de `StartRouteDialog`: verde y tachado al marcar) y botón **"Confirmar y salir a ruta"**, deshabilitado (opacidad reducida) hasta marcar todos. Envía ubicación si está disponible.
  - Con salida: "Salida registrada a las {hora}" (y "desde ruta fija" si `source = RUTA_FIJA`), lista en solo lectura.
  - Sin vehículos con servicios hoy: "No tienes servicios hoy. La salida se registra el día que tengas servicios."
- Si algún documento está vencido o por vencer, la tarjeta muestra el aviso existente pero **no bloquea** la salida.
- La lista se extrae a un componente compartido `DepartureChecklist` (usado por la pestaña Vehículo y por `StartRouteDialog`).

### UI — Detalle de servicio
- Estado `CONFIRMADO` y `vehicleDeparted = false`: en lugar de "Iniciar ruta", aviso "Confirma la salida del vehículo antes de iniciar ruta." con botón **"Ir a Mi vehículo"**.
- Error 400 de salida pendiente: toast con el mensaje (lista blanca de `i18n-errors`).

### UI — Iniciar ruta fija
- Con `vehicleDeparture`: la sección de revisión muestra los ítems marcados y deshabilitados con la nota "Revisión hecha a las {hora} en Mi vehículo"; el botón se habilita solo con la tripulación confirmada y no se envía `checklist`.
- Sin `vehicleDeparture`: igual que hoy.

## Alcance funcional
1. **Datos**: `VehicleDeparture` + enum + migración con backfill.
2. **Contratos**: esquemas de salida, `startRouteSchema` con lista opcional, tipos de salida, `vehicleDeparted` y `vehicleDeparture`.
3. **API**: repositorio de salidas, endpoints de la pestaña Vehículo, inicio de ruta fija integrado, bloqueo en `advanceService`, campos en detalle de servicio y de ruta.
4. **UI**: sección "Salida de hoy", componente `DepartureChecklist`, aviso en detalle de servicio, diálogo de ruta fija.

## Fuera de alcance
- Bloqueo por documentos vencidos.
- Editar o anular una salida registrada.
- Salida para servicios de otros días.
- Reportes de salidas para coordinación.
- Cambios en `PROGRAMADO → CONFIRMADO` ("Confirmar tripulación") de puntuales.

## Criterios de aceptación
1. En Vehículo, "Confirmar y salir a ruta" no hace nada hasta marcar los 4 ítems; con todos marcados registra la salida y muestra la hora.
2. Un servicio puntual o solicitud `CONFIRMADO` sin salida del vehículo muestra el aviso y "Ir a Mi vehículo"; la API responde 400 si se intenta avanzar.
3. Tras registrar la salida, "Iniciar ruta" funciona en todos los servicios de ese vehículo del día.
4. Iniciar una ruta fija sin salida previa pide la lista completa y deja registrada la salida del vehículo; los puntuales del mismo vehículo ya no piden lista.
5. Con salida previa en Vehículo, "Iniciar ruta fija" solo pide tripulación.
6. Los documentos por vencer muestran su alerta con días restantes y no bloquean la salida.
7. Rutas ya iniciadas antes del despliegue no quedan bloqueadas (backfill).
8. Una segunda salida del mismo vehículo el mismo día responde 409.

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma` + migración
- `packages/shared/src/schemas/driver-portal.ts`, `packages/shared/src/entities/driver-portal.ts`
- `apps/api/src/modules/route-scheduling/driver-portal/` (service, domain, puerto y repositorio nuevos, controller, DTO)
- `apps/web/src/routes/conductor/vehiculo.tsx`, `routes/conductor/servicios/$id.tsx`, `components/driver-portal/StartRouteDialog.tsx`, nuevo `DepartureChecklist.tsx`, `lib/driver-portal.ts`, `lib/i18n-errors.ts`

## Pruebas
- Verificación final: `pnpm check-types`, lint web/api, `pnpm --filter api test` (suite existente; ajustar fixtures de `startRoute` y `advanceService`, sin pruebas unitarias nuevas).
- Revisión manual del usuario.
