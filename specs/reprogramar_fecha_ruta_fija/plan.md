# Plan: reprogramar la fecha de un servicio de ruta fija

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contrato
- [ ] 1.1 Migración `route_exclusions.rescheduled_service_id` (FK `SetNull`, índice) y `prisma generate`.
- [ ] 1.2 `@repo/shared`: `rescheduledFrom` en `ScheduleServiceRow` (y detalle); reconstruir `@repo/shared`.

## Fase 2 — API
- [ ] 2.1 Puerto + repositorio de rutas fijas: "¿la ruta atendería esta parada en esta fecha?" (vigencia, día, activa, exclusiones).
- [ ] 2.2 Repositorio: reprogramación transaccional (fecha, exclusión automática en origen, borrar automática en destino, P2002 → conflicto).
- [ ] 2.3 `ScheduledServicesService.update`: aceptar `serviceDate` en ruta fija con validaciones (fecha ≥ hoy y distinta, choque con la ruta, choque de horario) y metadata de auditoría.
- [ ] 2.4 Listado y detalle: `rescheduledFrom` en lote.
- [ ] 2.5 Specs unitarios (casos del spec, incluida materialización sin duplicar).

## Fase 3 — Frontend
- [ ] 3.1 `ScheduledServiceEditForm`: fecha editable en ruta fija (mín. hoy), nota de exclusión del día original, manejo de 409.
- [ ] 3.2 Badge "Reprogramado desde …" en tabla y detalle.

## Fase 4 — Verificación
- [ ] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–10.
