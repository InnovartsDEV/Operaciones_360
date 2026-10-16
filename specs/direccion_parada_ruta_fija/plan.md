# Plan: dirección por parada de ruta fija

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contrato compartido
- [x] 1.1 Migración Prisma `fixed_route_stops.address` (nullable) y `prisma generate`.
- [x] 1.2 `@repo/shared`: `address` en `fixedRouteStopSchema`, entidad de parada y `ScheduleServiceRow`; reconstruir `@repo/shared`.

## Fase 2 — API
- [x] 2.1 Puerto `RECURRING_DEMAND_PORT`: `clientAddress`; adaptador devuelve referencia aunque el cliente no tenga solicitudes (+ spec).
- [x] 2.2 Repositorio de rutas fijas: persistir/leer `address` por parada.
- [x] 2.3 Helper de resolución de dirección (parada → cliente → última solicitud → null; solicitud primero para servicios de solicitud), en lote.
- [x] 2.4 Usar el helper en detalle, listado de programación (`address` por fila), portal del conductor y ruta planeada.
- [x] 2.5 Specs unitarios del helper y de los consumidores.

## Fase 3 — Frontend
- [x] 3.1 `FixedRouteForm` / `StopLocationEditor`: input "Dirección" con precarga sin sobrescribir lo escrito.
- [x] 3.2 `route-schedule.tsx`: columna "Dirección" (truncada, móvil como línea secundaria).

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–8.
