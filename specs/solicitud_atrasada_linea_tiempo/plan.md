# Plan: solicitud atrasada y línea de tiempo clara

Spec: [spec.md](./spec.md)

## Fase 1 — Regla y datos (shared + API)
- [x] 1.1 `isWasteRequestOverdue` y tipo `WasteRequestServiceProgress` en `@repo/shared`; campos `overdue` y `serviceProgress` en los DTO de solicitud.
- [x] 1.2 Lectura por lote en `route-scheduling` del estado y fechas de los servicios y de la fecha de pesaje en planta.
- [x] 1.3 `waste-requests` calcula `overdue` (lista y detalle) y `serviceProgress` (detalle) para la vista interna y el portal, más el filtro `overdue=true` en la lista interna.

## Fase 2 — Badge "Atrasada" (web)
- [x] 2.1 Componente `WasteRequestOverdueBadge` en lista y detalle del portal y en lista y detalle internos.
- [x] 2.2 Filtro rápido "Solo atrasadas" en la lista interna.
- [x] 2.3 Mensaje "Tu recolección está retrasada" en el encabezado de estado del detalle del portal.

## Fase 3 — Línea de tiempo del portal (web)
- [x] 3.1 Función pura que arma los pasos (estado, título, descripción, fecha) con los casos sin transporte, bloqueada, rechazada y atrasada.
- [x] 3.2 Línea vertical accesible que reemplaza a `PortalStatusRail` en escritorio y móvil, y limpieza de `RAIL_STEPS`/`railStepIndex`/`showsRail`.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter api test` (actualizando pruebas existentes afectadas) y lint de los archivos tocados sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–10.
