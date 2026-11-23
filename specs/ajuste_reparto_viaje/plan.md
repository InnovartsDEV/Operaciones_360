# Plan: ajuste del reparto de peso de un viaje finalizado

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Shared
- [x] 1.1 `adjustAllocationSchema` y tipo `AdjustAllocation` en `schemas/disposal-trip.ts`.
- [x] 1.2 Acción `adjustAllocation` en `weighing` (`customStatement` y `adminPermissions`).

## Fase 2 — Dominio
- [x] 2.1 `planAllocationAdjustment` en `disposal-trips/domain/allocation-adjustment.ts`.
- [x] 2.2 Motivo `AJUSTE_REPARTO` en `ServiceCompletionReason`.

## Fase 3 — Persistencia
- [x] 3.1 `AdjustTripAllocationInput` y `adjustAllocation` en `DisposalTripRepositoryPort`.
- [x] 3.2 `adjustAllocation` en `PrismaDisposalTripRepository` (transacción + candado por `updatedAt`).

## Fase 4 — Aplicación y HTTP
- [x] 4.1 `DisposalTripsService.adjustAllocation` con traducción de errores, auditoría y recálculo de avance.
- [x] 4.2 `AdjustAllocationDto` y `PATCH /weighing/trips/:id/allocation` en `WeighingController`.

## Fase 5 — Frontend
- [x] 5.1 Etiqueta "Ajustar reparto" en `ACTION_LABELS`.
- [x] 5.2 Acción y formulario "Ajustar reparto" en el detalle del viaje de `WeighingTab`.

## Fase 6 — Verificación
- [x] 6.1 Ajustar `role-permissions.spec.ts` a la nueva lista de admin.
- [ ] 6.2 `check-types`, suite existente de `apps/api` y lint (lo corre el usuario). — check-types api/web y suite api (80 suites, 993 tests) en verde; falta lint del usuario.
- [ ] 6.3 Pruebas definidas por el usuario.
- [ ] 6.4 Revisión manual del usuario: criterios de aceptación 1–14.
