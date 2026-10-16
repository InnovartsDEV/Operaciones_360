# Plan: reprogramar la fecha de un servicio de ruta fija

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contrato
- [x] 1.1 Migración `route_exclusions.rescheduled_service_id` (FK `SetNull`, índice) y `prisma generate`.
- [x] 1.2 `@repo/shared`: `rescheduledFrom` en `ScheduleServiceRow` (y detalle); reconstruir `@repo/shared`.

## Fase 2 — API
- [x] 2.1 Puerto + repositorio de rutas fijas: "¿la ruta atendería esta parada en esta fecha?" (vigencia, día, activa, exclusiones).
- [x] 2.2 Repositorio: reprogramación transaccional (fecha, exclusión automática en origen, borrar automática en destino, P2002 → conflicto).
- [x] 2.3 `ScheduledServicesService.update`: aceptar `serviceDate` en ruta fija con validaciones (fecha ≥ hoy y distinta, choque con la ruta, choque de horario) y metadata de auditoría.
- [x] 2.4 Listado y detalle: `rescheduledFrom` en lote.
- [x] 2.5 Specs unitarios (casos del spec, incluida materialización sin duplicar).

## Fase 3 — Frontend
- [x] 3.1 `ScheduledServiceEditForm`: fecha editable en ruta fija (mín. hoy), nota de exclusión del día original, manejo de 409.
- [x] 3.2 Badge "Reprogramado desde …" en tabla y detalle.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- 4.2 Revisión manual → se hace en 6.2, después de la mitigación.

## Fase 5 — Mitigación de hallazgos (ver spec, "Mitigación de hallazgos")
- [ ] 5.1 Lock por parada: helper `lockFixedRouteStop(tx, stopId)` (`pg_advisory_xact_lock`); `upsert` de materialización toma el lock y re-verifica la exclusión (puerto devuelve `ScheduledService | null`, `materializeForDate` lo tolera); la reprogramación toma el lock al inicio. (hallazgo 3)
- [x] 5.2 Exclusión transaccional: `excludeStopOnDate` en el repositorio (lock pendiente con 5.1); reutiliza exclusión existente si hay servicio; rechaza con resultado o completado; mensajes en español; `excludeService` la usa. (hallazgos 1, 3, 5)
- [x] 5.3 Reprogramación: verificación de `(fecha origen, estado editable)` y de resultado guardado antes de tocar exclusiones; `ScheduledServiceStaleError` y `ScheduledServiceHasResultError` → 409. (hallazgos 4, 5)
- [ ] 5.4 Vuelta al día original: borrar la exclusión de destino y desvincular las demás exclusiones automáticas del servicio. (hallazgo 2)
- [ ] 5.5 Mensaje de choque por parada en `ScheduledServicesService.update`. (hallazgo 7)
- [ ] 5.6 Specs unitarios de la mitigación + servicio atrasado movido a hoy + absorción por cambio de días de la ruta. (hallazgos 10, 15)
- [x] 5.7 Mensajes de negocio visibles: constantes en `@repo/shared`, uso en la API y patrones en `SAFE_MESSAGE_PATTERNS`. (QA 2)
- [x] 5.8 Fecha de calendario estricta: esquema `serviceDate` en crear/editar y `parseDateOnly` con verificación de ida y vuelta. (QA 3)
- [x] 5.9 Reintento solo de errores transitorios en las mutaciones de programación. (QA 4)
- [x] 5.10 Error del formulario de edición junto a los botones. (QA 6)

> Alcance actual: solo bugs de QA (5.2, 5.7, 5.3, 5.8, 5.9, 5.10). 5.1, 5.4, 5.5 y 5.6 quedan pendientes; 5.2 se hizo sin el lock de 5.1. 5.3 bloquea la fila del servicio con `SELECT … FOR UPDATE`.
>
> Prioridad sugerida (bugs de QA primero): 5.2 → 5.7 → 5.3 → 5.8 → 5.9 → 5.1 → 5.4 → 5.5 → 5.10 → 5.6. QA 1 = 5.2; QA 5 = 5.3 (+ 5.1).

## Fase 6 — Verificación
- [ ] 6.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 6.2 Revisión manual del usuario: criterios de aceptación 1–21 y los 6 escenarios de QA.
