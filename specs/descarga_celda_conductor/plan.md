# Plan: confirmación de descarga en celda

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

> Prerrequisito cumplido: `specs/ruta_celda_disposicion/` (celdas visibles en el banner `EN_PLANTA`).

## Fase 1 — Datos y contratos
- [ ] 1.1 Prisma: enum `DisposalUnloadSource`, columnas de descarga en `DisposalTrip`, migración con backfill de viajes `EN_PLANTA`; `prisma generate`.
- [ ] 1.2 `@repo/shared`: campos `unloadedAt`/`unloadedSource` en `DisposalTrip` y `PlateLookupOpenTrip`, `unloadedAt` en `DriverDisposalTrip`, esquema `{ lat?, lng? }` de confirmación; reconstruir.

## Fase 2 — API
- [ ] 2.1 Repositorio de viajes: mapeo de los campos nuevos, método `confirmUnload` condicionado, `registerExit` exige `unloadedAt` no nulo.
- [ ] 2.2 `DisposalTripsService`: `confirmUnload` (báscula) + bloqueo en `registerExit` + `POST /api/weighing/trips/:id/unload`; campos en consulta por placa; ajustar fixtures de la suite existente.
- [ ] 2.3 Portal del conductor: `POST /api/driver-portal/disposal/:tripId/unload` y `unloadedAt` en `getDisposal`.

## Fase 3 — Frontend
- [ ] 3.1 Conductor: mutación `useConfirmDriverUnload` y botón + diálogo en `DriverDisposalBanner` (`EN_PLANTA`).
- [ ] 3.2 Báscula: indicador "Esperando descarga", acción "Confirmar descarga" con diálogo, pesaje vacío solo tras confirmar (tabla y `PlateLookupPanel`), línea en el detalle.

## Fase 4 — Verificación
- [ ] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–7.
