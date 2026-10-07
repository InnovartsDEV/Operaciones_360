# Plan: edición de servicios en la programación semanal

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Contrato compartido y permiso
- [x] 1.1 Schema Zod `updateScheduledServiceSchema` (+ tipo) en `@repo/shared` y export; reconstruir `@repo/shared`.
- [x] 1.2 Permiso `scheduledService:update` en `access-control.ts` (statement y `admin`) y etiqueta en `RoleForm.tsx`.

## Fase 2 — API
- [x] 2.1 Repositorio: puerto + implementación Prisma de actualización atómica (rechaza estados bloqueados, reemplaza tripulación).
- [x] 2.2 Choque de horario: permitir excluir el propio servicio por id en `VehicleAvailabilityService.findTimeConflict` (revisar firma y specs).
- [x] 2.3 `ScheduledServicesService.update`: estado editable, matriz de campos por origen, vehículo/conductor, choque, persistencia.
- [x] 2.4 Notificación `MODIFICACION`: tipo en puerto, `AssignmentNotificationsService`, adaptador de correo y plantilla en `mail`; envío a vigentes y `DESASIGNACION` al anterior.
- [x] 2.5 Puerto `SCHEDULED_SERVICE_CHANGE_PORT` en `route-scheduling` y adaptador en `bioger-360/scheduling-integration` que actualiza los campos `scheduled*` de la solicitud.
- [x] 2.6 DTO `nest-zod` y endpoint `PATCH /scheduled-services/:id` (permiso, `@Audited`, `meta.notification`).
- [x] 2.7 Specs unitarios del service y del adaptador.

## Fase 3 — Frontend
- [x] 3.1 Hook/mutación `useUpdateScheduledService` (en línea) con invalidaciones (semana, páginas de servicios, solicitudes de residuos).
- [x] 3.2 `ScheduledServiceEditForm` (precarga, campos bloqueados por origen con nota, validación hora/duración, manejo de 409); extraer campos compartidos de `ScheduledServiceForm` si es viable.
- [x] 3.3 `ScheduleRowActions`: acción "Editar servicio" con `canUpdate`, estado editable y deshabilitada offline; integrar diálogo y toast en `route-schedule.tsx`.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–12.
