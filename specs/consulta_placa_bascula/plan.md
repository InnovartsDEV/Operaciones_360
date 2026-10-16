# Plan: consulta por placa en báscula

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

> Prerrequisito: `specs/validacion_residuo_cliente/` (catálogo de residuos habilitados).

## Fase 1 — Datos y contrato
- [ ] 1.1 Migración: `ScheduledServiceSource.PLANTA`; `prisma generate`.
- [ ] 1.2 `@repo/shared`: `PlateLookupResult`, `serviceIds` en entrada de pesaje, esquema `createPlantService`; reconstruir.

## Fase 2 — API
- [ ] 2.1 Repositorio: servicios del vehículo del día, último viaje finalizado e historial (10).
- [ ] 2.2 `lookupPlate` + `GET /api/weighing/plate-lookup`.
- [ ] 2.3 `registerEntry` con `serviceIds` (cobertura solo de los elegidos) y reapertura de viaje tras `registerExit`.
- [ ] 2.4 `createPlantService` + `POST /api/weighing/plant-services` (catálogo, auditoría, viaje abierto).
- [ ] 2.5 Revisión de condiciones sobre `sourceType` para `PLANTA` (edición bloqueada, sin notificación).
- [ ] 2.6 Specs unitarios.

## Fase 3 — Frontend
- [ ] 3.1 `PlateLookupPanel` en `WeighingTab` (vehículo, tara, pendientes seleccionables, próximos, historial).
- [ ] 3.2 Selección de servicios → `WeighingEntryForm` con solo los elegidos; la acción por fila usa el mismo flujo.
- [ ] 3.3 `PlantServiceForm` (cliente, generador, conductor, opciones de residuo).
- [ ] 3.4 Badge "En planta" en `ServiceTypeBadge`.

## Fase 4 — Verificación
- [ ] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–8.
