# Confirmación de descarga opcional por celda de disposición

## Historia de usuario

Hoy todo vehículo que entra a báscula debe tener la descarga confirmada (por el conductor o por el operador de báscula) antes de terminar el viaje: sin esa confirmación no se puede registrar el pesaje vacío, y en los vehículos con tara la confirmación es la que cierra el viaje.

En algunas celdas de disposición esa confirmación no aporta control y solo frena la operación. El administrador necesita marcar, por celda, si exige confirmar la descarga. Cuando ninguna celda del viaje la exige, el vehículo sigue en báscula sin esperarla.

## Contexto técnico (estado actual)

- `DisposalTrip` guarda la descarga a nivel de viaje: `unloadedAt`, `unloadedSource` (`CONDUCTOR | BASCULA`), `unloadedByDriverId`, `unloadedByMemberId` (`apps/api/prisma/schema.prisma`, modelo `DisposalTrip`). No hay confirmación por entry ni por celda.
- Un viaje tiene `DisposalTripEntry[]` (una por servicio × residuo), cada una con `wasteTypeId`, `treatmentId` y `disposalSiteId` (opcional), que sale del par residuo + tratamiento.
- `DisposalSite` (`disposal_sites`) no tiene hoy ningún campo sobre la descarga.
- Dos formas de calcular el neto, según el vehículo (`registerEntry` en `disposal-trips.service.ts`):
  - `ENTRADA_SALIDA`: ingreso → `EN_PLANTA` → confirmar descarga → `registerExit`. `registerExit` rechaza con `DISPOSAL_UNLOAD_PENDING_MESSAGE` si `unloadedAt` es nulo.
  - `ENTRADA_TARA`: ingreso (neto = entrada − tara) → `EN_PLANTA` → `confirmUnload` con `finalize: true` cierra el viaje (`FINALIZADO`, `exitAt = unloadedAt`), reparte el neto (`allocateTripNetWeightInTx`), notifica `SERVICE_COMPLETION_PORT` con `DESCARGA_SIN_PESAJE_SALIDA` y llama `ensureOpenTripSafely`.
- Quién confirma: el conductor desde su portal (`POST /api/driver-portal/disposal/:tripId/unload`, `source: CONDUCTOR`) y el operador con `weighing:registerExit` (`POST /api/weighing/trips/:id/unload`, `source: BASCULA`).
- Quién lee la descarga:
  - Tiquete PDF (`disposal-trip-ticket.service.ts`): en viajes con tara la segunda fecha es `unloadedAt` ("Fecha descarga").
  - Consulta por placa (`plate-lookup.service.ts`) y resumen del cliente (`client-trip-summary.service.ts`).
  - Web: `UnloadPendingBadge` ("Esperando descarga"), `WeighingTab.tsx` (`showExit` exige `unloadedAt`, `showUnload` si falta), `PlateLookupPanel.tsx` ("Confirmar descarga" / "Registrar pesaje vacío"), `WeighingUnloadConfirmDialog.tsx`, `DriverDisposalBanner.tsx` ("Confirmar descarga en celda").

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Dónde vive la regla | En la celda de disposición (`DisposalSite`), no en el cliente |
| Viaje con varias celdas | Se exige la confirmación si **al menos una** celda del viaje la requiere |
| Entries sin celda | Cuentan como que **sí** requieren confirmación |
| Viaje con tara y ninguna celda la exige | El viaje se cierra solo al registrar el ingreso (neto = entrada − tara) |
| Fecha de descarga cuando no se confirma | Se marca automáticamente con un origen nuevo `SISTEMA` |

## Decisiones adicionales (a validar si no convienen)

- **Campo**: `DisposalSite.requiresUnloadConfirmation Boolean @default(true)`. Las celdas existentes quedan exigiendo la confirmación; nada cambia hasta que alguien la desmarque.
- **Quién lo cambia**: quien ya puede crear o editar celdas (`disposalSite:create` / `disposalSite:update`). Sin permiso nuevo.
- **Momento de evaluación**: la regla se calcula con el valor actual de las celdas en el momento de la acción (ingreso para viajes con tara, salida para los demás). Si alguien cambia la celda con un viaje en planta, aplica el valor nuevo.
- **Celdas inactivas o eliminadas**: se usa su valor igual; no se consideran "sin celda".
- **La confirmación sigue disponible**: si el viaje no la exige, el conductor y el operador todavía pueden confirmar la descarga mientras el viaje esté en planta; en ese caso queda con su origen real (`CONDUCTOR` / `BASCULA`).
- **Salida sin confirmación** (`ENTRADA_SALIDA`, ninguna celda la exige, `unloadedAt` nulo): en la misma transacción de la salida se guarda `unloadedAt = exitAt`, `unloadedSource = SISTEMA`, sin conductor ni miembro.
- **Ingreso con tara que se cierra solo**: en la misma transacción del ingreso se guarda `status = FINALIZADO`, `exitAt = entryAt`, `unloadedAt = entryAt`, `unloadedSource = SISTEMA`, y se reparte el neto. Después se notifica `SERVICE_COMPLETION_PORT` con el motivo nuevo `INGRESO_TARA_SIN_DESCARGA` y se llama `ensureOpenTripSafely`.
- **Auditoría**: la salida y el ingreso agregan `unloadConfirmationRequired` al cuerpo; el cierre automático registra además `disposalTrip.finalizedOnEntry` con placa, entrada, tara, neto y método.
- **Vista del viaje**: `DisposalTripView` y el viaje del portal del conductor exponen `unloadConfirmationRequired: boolean`, calculado con la regla, para que la web no repita la lógica.
- **Tiquete**: en un viaje con tara cerrado al ingreso, "Fecha descarga" muestra la hora del ingreso. Sin cambios en el PDF.
- **Etiqueta del origen**: `SISTEMA` se muestra como "Automática (no requerida)" en el detalle del viaje.

## Alcance funcional

### Base de datos (migración generada con Prisma)
- Columna `requires_unload_confirmation boolean not null default true` en `disposal_sites`.
- Valor `SISTEMA` en el enum `DisposalUnloadSource`.

### Shared (`packages/shared`)
- `requiresUnloadConfirmation` en la entidad y en los schemas de crear/editar celda (`entities/disposal-site.ts`, `schemas/disposal-site.ts`).
- `SISTEMA` en `DISPOSAL_UNLOAD_SOURCES` (`entities/disposal-trip.ts`).
- `unloadConfirmationRequired` en el tipo de vista del viaje y en el viaje del portal del conductor.
- Función pura `tripRequiresUnloadConfirmation(siteFlags)` con la regla: recibe por entry el `requiresUnloadConfirmation` de su celda (o `null` si no tiene) y devuelve `true` si alguna la exige o no tiene celda.

### Backend
- Celdas (`apps/api/src/modules/parameters/disposal-sites`): leer y guardar `requiresUnloadConfirmation`; auditar el cambio como cualquier otro campo.
- Viajes (`apps/api/src/modules/route-scheduling/disposal-trips`):
  - Repositorio: traer `requiresUnloadConfirmation` de la celda de cada entry; `registerEntry` acepta cerrar el viaje (estado, fechas, origen `SISTEMA`, reparto); `registerExit` acepta marcar la descarga automática.
  - Servicio: `registerEntry` cierra el viaje con tara cuando no se exige; `registerExit` solo exige `unloadedAt` cuando la regla lo pide; vistas con `unloadConfirmationRequired`.
- Motivo `INGRESO_TARA_SIN_DESCARGA` en `ServiceCompletionReason`.
- Portal del conductor (`driver-portal`): `unloadConfirmationRequired` en el viaje.

### Frontend (`apps/web`)
- Casilla "Exige confirmar la descarga" en `DisposalSiteForm.tsx` y columna o insignia en la lista de celdas.
- Pesaje (`WeighingTab.tsx`, `PlateLookupPanel.tsx`, `UnloadPendingBadge`): si el viaje no exige la confirmación, permitir el pesaje vacío sin ella, no mostrar "Esperando descarga" y dejar "Confirmar descarga" como acción secundaria.
- Portal del conductor (`DriverDisposalBanner.tsx`): si no se exige, indicar que puede pasar a báscula sin confirmar y dejar el botón como opcional.
- Etiqueta del origen `SISTEMA` en el detalle del viaje y nombre legible de la acción `disposalTrip.finalizedOnEntry` en `audit-log.ts`.

## Fuera de alcance
- Regla por cliente, por residuo o por tratamiento.
- Confirmar la descarga por entry o por celda (sigue siendo una por viaje).
- Cambiar quién puede confirmar la descarga.
- Cambiar el formato del tiquete PDF.
- Mostrar la regla en la herramienta de celdas del asistente de IA.
- Escribir pruebas unitarias nuevas.

## Criterios de aceptación
1. Un usuario con permiso de editar celdas puede marcar y desmarcar "Exige confirmar la descarga"; las celdas existentes quedan marcadas.
2. Un viaje `ENTRADA_SALIDA` cuyas celdas no exigen confirmación permite registrar el pesaje vacío sin confirmar la descarga.
3. En ese caso el viaje queda con `unloadedAt` = hora de salida y `unloadedSource = SISTEMA`.
4. Si al menos una celda del viaje exige confirmación, la salida sin confirmar se sigue rechazando con el mensaje actual.
5. Si alguna entry del viaje no tiene celda, la salida sin confirmar se rechaza.
6. Un viaje `ENTRADA_TARA` cuyas celdas no exigen confirmación queda `FINALIZADO` al registrar el ingreso, con el neto repartido, `exitAt` y `unloadedAt` iguales al ingreso y origen `SISTEMA`.
7. Un viaje `ENTRADA_TARA` con al menos una celda que la exige sigue quedando `EN_PLANTA` hasta confirmar la descarga.
8. Al cerrarse un viaje con tara en el ingreso, el avance de las solicitudes del viaje se actualiza y el vehículo queda con su siguiente viaje abierto.
9. Si el viaje no exige la confirmación, el conductor y el operador pueden confirmarla igual mientras esté en planta, y queda con su origen real.
10. La web no muestra "Esperando descarga" ni bloquea el pesaje vacío en viajes que no la exigen; sí lo hace en los que la exigen.
11. El portal del conductor indica que no necesita confirmar en viajes que no la exigen.
12. El log de auditoría registra si la confirmación era exigida en el ingreso y en la salida, y el cierre automático al ingreso.
13. El tiquete de un viaje cerrado al ingreso se genera sin errores.

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/schema.prisma` (+ migración generada por Prisma)
- `packages/shared/src/entities/disposal-site.ts`, `packages/shared/src/schemas/disposal-site.ts`
- `packages/shared/src/entities/disposal-trip.ts` (y el tipo del portal del conductor donde esté definido)
- `apps/api/src/modules/parameters/disposal-sites/**` (entidad, repositorio, DTOs, servicio)
- `apps/api/src/modules/route-scheduling/domain/ports/service-completion.port.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/domain/ports/disposal-trip.repository.port.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/domain/entities/disposal-trip.entity.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/infrastructure/persistence/prisma-disposal-trip.repository.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/application/disposal-trips.service.ts`
- `apps/api/src/modules/route-scheduling/driver-portal/application/driver-portal.service.ts`
- `apps/web/src/components/forms/DisposalSiteForm.tsx`, `apps/web/src/routes/disposal-sites.tsx`
- `apps/web/src/components/WeighingTab.tsx`, `apps/web/src/components/PlateLookupPanel.tsx`, `apps/web/src/components/disposal-trip-status-badge.tsx`
- `apps/web/src/components/driver-portal/DriverDisposalBanner.tsx`
- `apps/web/src/lib/audit-log.ts`

## Pruebas esperadas
- `check-types` de api y web durante la implementación.
- Al final: suite existente de `apps/api` en verde (ajustando fixtures que construyan `DisposalTrip`/`DisposalSite` si el tipo cambia), lint que corre el usuario y las pruebas que el usuario defina.
- Revisión manual del usuario contra los criterios de aceptación 1–13.
