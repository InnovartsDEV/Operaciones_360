# Plan: mensaje al quitar parada de ruta fija con historial

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Contrato compartido
- [x] 1.1 Prefijo y función del mensaje en `scheduled-service-messages.ts`, agregado a `SCHEDULED_SERVICE_MESSAGE_PREFIXES`; reconstruir `@repo/shared`.

## Fase 2 — API
- [x] 2.1 Repositorio: `findStopIdsWithHistory(stopIds)` y error de dominio cuando el borrado choca con la llave foránea.
- [x] 2.2 `FixedRoutesService.update`: validación previa (409 con nombres) antes de cualquier escritura; respaldo 409 sin nombres.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types`, lint api, `pnpm --filter api test`.
- [ ] 3.2 Revisión manual del usuario: criterios 1–3.
