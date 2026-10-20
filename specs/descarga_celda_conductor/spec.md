# Confirmación de descarga en celda (conductor → báscula de salida)

## Historia de usuario

Como conductor, cuando termino de dejar el residuo en la(s) celda(s) de disposición, quiero confirmar "Descargado en celda" desde el portal, para que la báscula pueda registrar mi pesaje de salida.

Como operador de báscula, quiero ver si el conductor ya confirmó la descarga y, si el conductor no puede hacerlo, confirmarla yo, para no dejar el viaje bloqueado.

Origen: CU-02 · "al dejar el residuo en Celda de disposición, el conductor chequea descargado en celda, para que se active la salida del parque".

## Contexto técnico (estado actual)

**Ya existe:**
- Viaje `DisposalTrip` con estados `PENDIENTE_INGRESO → EN_PLANTA → FINALIZADO` (`DisposalTripStatus`). El enum se usa en el índice parcial `disposal_trips_open_vehicle_key`, la exportación Excel, el tiquete, los badges y la consulta por placa.
- `DisposalTripsService.registerExit` (`disposal-trips.service.ts`) solo exige `status === 'EN_PLANTA'` y `entryWeight` no nulo; el repositorio actualiza con `where: { id, organizationId, status: 'EN_PLANTA' }`.
- Báscula (web): acción "Registrar pesaje vacío" por fila en `WeighingTab.tsx` (`showExit = EN_PLANTA && can('weighing','registerExit')`) y en el modal `PlateLookupPanel.tsx`; diálogo `WeighingExitForm.tsx`. La tabla refresca cada 60 s (`lib/weighing.ts`).
- Portal del conductor: `GET /api/driver-portal/disposal` devuelve el viaje (`DriverDisposalTrip`) y, en `EN_PLANTA`, las celdas con sus residuos (spec `ruta_celda_disposicion`). `DriverDisposalBanner` muestra "Ingreso a báscula registrado… Descarga y pasa por la báscula de salida." Refresca cada 60 s.
- Auditoría: `AuditLogService.record` (usado en `registerEntry`/`registerExit`) y decorador `@Audited`.
- Permisos de báscula: `weighing: ['read', 'registerEntry', 'registerExit']`.

**No existe:**
- Registro de que el residuo ya se descargó.
- Bloqueo de la salida hasta la descarga.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Bloqueo | **Sí**: la báscula no puede registrar el pesaje de salida hasta que la descarga esté confirmada |
| Respaldo | Si el conductor no puede confirmar, el **operador de báscula** confirma en su nombre; queda en auditoría quién lo hizo |
| Alcance | **Una** confirmación por viaje (cubre todas las celdas del viaje) |
| Evidencia | **Sin evidencia**: solo la confirmación, con hora y ubicación si el celular la da |

## Decisiones adicionales (a validar si no convienen)

### Datos
- **Sin nuevo estado** en `DisposalTripStatus` (evita tocar índice parcial, exportación, tiquete y badges). Se agregan columnas opcionales a `DisposalTrip`:
  - `unloadedAt DateTime?`
  - `unloadedSource` enum nuevo `DisposalUnloadSource { CONDUCTOR, BASCULA }`, opcional
  - `unloadedByDriverId String? @db.Uuid` (FK `Drivers`, `onDelete: SetNull`) — cuando confirma el conductor
  - `unloadedByMemberId String?` — cuando confirma la báscula (igual que `entryByMemberId`)
  - `unloadLat Float?`, `unloadLng Float?`
- **Migración con backfill**: los viajes que ya estén en `EN_PLANTA` al desplegar quedan con `unloaded_at = entry_at` (o `now()` si es nulo) y `unloaded_source = 'BASCULA'`, para que la báscula no quede bloqueada con viajes en curso. Los `FINALIZADO` quedan en nulo (no se usan).

### API
- **Conductor** — `POST /api/driver-portal/disposal/:tripId/unload` (rol `driver`), cuerpo opcional `{ lat?, lng? }`:
  - El viaje debe pertenecer a un vehículo del alcance del conductor (`scope.vehicleIds`) y a su organización; si no → 404 "Viaje no encontrado.".
  - Debe estar en `EN_PLANTA`; si no → 409 "Solo puedes confirmar la descarga de un viaje en planta.".
  - Si ya tiene `unloadedAt` → 409 "La descarga de este viaje ya fue confirmada.".
  - Guarda `unloadedAt = now`, `unloadedSource = CONDUCTOR`, `unloadedByDriverId`, `unloadLat/Lng`. Actualización condicionada (`where status = EN_PLANTA and unloadedAt is null`) para evitar carreras.
  - Registra auditoría `disposalTrip.unloadConfirmed` con `source: 'CONDUCTOR'`.
- **Báscula** — `POST /api/weighing/trips/:id/unload` (permiso `weighing:registerExit`), sin cuerpo:
  - Mismas validaciones de estado y de doble confirmación.
  - Guarda `unloadedSource = BASCULA`, `unloadedByMemberId` (miembro del actor, como en `registerEntry`).
  - Auditoría `disposalTrip.unloadConfirmed` con `source: 'BASCULA'`.
- **`registerExit`**: si `unloadedAt` es nulo → 409 "El conductor aún no confirma la descarga en celda." El `where` del repositorio agrega `unloadedAt: { not: null }`.
- **Contratos** (`@repo/shared`): `DisposalTrip` gana `unloadedAt: string | null` y `unloadedSource: 'CONDUCTOR' | 'BASCULA' | null`; `PlateLookupOpenTrip` gana los mismos dos campos; `DriverDisposalTrip` gana `unloadedAt: string | null`.

### UI — Portal del conductor (`DriverDisposalBanner`, estado `EN_PLANTA`)
- Sin confirmar: debajo de la lista de celdas, botón principal **"Confirmar descarga en celda"** (alto ≥ 44 px). Al tocar abre un diálogo de confirmación: "¿Ya descargaste todo el residuo en las celdas indicadas? Después de confirmar, pasa por la báscula de salida." con "Cancelar" / "Sí, confirmar". Envía la ubicación si está disponible (`getCurrentPositionOnce`); si no, confirma igual.
- Confirmada: el botón se reemplaza por "Descarga confirmada a las {hora}. Pasa por la báscula de salida." y el detalle deja de decir "Descarga y…".
- Error 409 de estado: toast con el mensaje y se refresca `driverPortalKeys.all`.

### UI — Báscula (`WeighingTab`, `PlateLookupPanel`, detalle de viaje)
- Viaje `EN_PLANTA` sin descarga confirmada:
  - Indicador junto al estado: "Esperando descarga".
  - Acción "Registrar pesaje vacío" **no** se ofrece; en su lugar **"Confirmar descarga"** (permiso `weighing:registerExit`), que abre un diálogo de confirmación: "El conductor no ha confirmado la descarga. ¿Confirmas que el vehículo {placa} ya descargó en celda? Quedará registrado a tu nombre." Tras confirmar, la acción de pesaje vacío aparece.
- Viaje `EN_PLANTA` con descarga confirmada: acción "Registrar pesaje vacío" como hoy.
- Detalle del viaje: línea "Descarga confirmada {hora} · por el conductor" o "· por báscula".
- `WeighingExitForm` no cambia; si la API responde 409 por descarga, se muestra el mensaje.

## Alcance funcional
1. **Datos**: enum `DisposalUnloadSource`, columnas en `DisposalTrip`, migración con backfill.
2. **Contratos**: campos de descarga en `DisposalTrip`, `PlateLookupOpenTrip`, `DriverDisposalTrip`.
3. **API**: confirmación del conductor, confirmación de báscula, bloqueo en `registerExit`, mapeo en repositorio, consulta por placa y `getDisposal`.
4. **UI conductor**: botón y diálogo en el banner `EN_PLANTA`.
5. **UI báscula**: indicador, acción "Confirmar descarga", ocultar pesaje vacío hasta confirmar, línea en el detalle.

## Fuera de alcance
- Confirmación por celda.
- Foto o firma de la descarga.
- Deshacer una confirmación.
- Notificación push a la báscula cuando el conductor confirma (se ve al refrescar la tabla, cada 60 s).
- Cambios en tiquete PDF y exportación Excel.
- Vehículos que no requieren pesaje (`requiresWeighing = false`): no generan viaje, no aplica.

## Criterios de aceptación
1. Con el viaje en planta sin confirmar, la báscula no puede registrar el pesaje de salida (ni por UI ni por API: 409).
2. El conductor ve "Confirmar descarga en celda"; al confirmar, ve la hora de confirmación y la báscula, al refrescar, ve la acción "Registrar pesaje vacío".
3. El operador de báscula puede confirmar la descarga en nombre del conductor; queda auditado con su usuario y el detalle muestra "por báscula".
4. Una segunda confirmación (de cualquiera de los dos) responde 409 y no cambia los datos.
5. Un conductor no puede confirmar un viaje de un vehículo fuera de su alcance (404) ni un viaje que no está en planta (409).
6. Viajes que estaban en planta al desplegar no quedan bloqueados (backfill).
7. El pesaje de salida, el tiquete y la exportación funcionan igual que antes una vez confirmada la descarga.

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma` + migración nueva
- `packages/shared/src/entities/disposal-trip.ts`, `packages/shared/src/entities/driver-portal.ts`, esquema del cuerpo de confirmación del conductor
- `apps/api/src/modules/route-scheduling/disposal-trips/` (service, repositorio y puerto, `weighing.controller.ts`, consulta por placa)
- `apps/api/src/modules/route-scheduling/driver-portal/` (service, controller, DTO)
- `apps/web/src/components/driver-portal/DriverDisposalBanner.tsx`, `apps/web/src/lib/driver-portal.ts`
- `apps/web/src/components/WeighingTab.tsx`, `apps/web/src/components/PlateLookupPanel.tsx`, `apps/web/src/lib/weighing.ts`

## Pruebas
- Verificación final: `pnpm check-types`, lint web/api, `pnpm --filter api test` (suite existente; ajustar fixtures de `registerExit` y del repositorio para incluir `unloadedAt`, sin pruebas unitarias nuevas).
- Revisión manual del usuario.
