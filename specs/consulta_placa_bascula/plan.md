# Plan: consulta por placa en báscula

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

> Prerrequisito cumplido: `specs/validacion_residuo_cliente/` (residuos habilitados por cliente ya vienen en el detalle de viaje).

## Fase 1 — Contrato
- [x] 1.1 `@repo/shared`: `PlateLookupResult` (vehículo, viaje abierto, pendientes, próximos, último pesaje, historial) y esquema de consulta; reconstruir.

## Fase 2 — API
- [x] 2.1 Repositorio de viajes: último viaje finalizado e historial (10) por vehículo, sin filtro de fecha.
- [x] 2.2 `lookupPlate` (vehículo por placa, viaje abierto, pendientes con origen, próximos, último pesaje, historial) + `GET /api/weighing/plate-lookup`.

## Fase 3 — Frontend
- [x] 3.1 `PlateLookupPanel` en `WeighingTab`: búsqueda, tarjeta de resultado, avisos (no registrada, inactiva, sin pendientes, sin pesajes) y selección de servicio con su detalle.
- [x] 3.2 Acciones "Registrar pesaje lleno" (requiere servicio marcado) y "Registrar pesaje vacío" con los diálogos y permisos de la tabla; enlace "Ver en la tabla".

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–10.
