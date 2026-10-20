# Plan: salida del vehículo

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contratos
- [x] 1.1 Prisma: modelo `VehicleDeparture`, enum `VehicleDepartureSource`, migración con backfill desde `route_departures`; `prisma generate`.
- [x] 1.2 `@repo/shared`: esquema de salida del vehículo, `startRouteSchema` con `checklist` opcional, tipos `DriverVehicleDeparture*`, `vehicleDeparted` en detalle de servicio, `vehicleDeparture` en detalle de ruta, `VEHICLE_DEPARTURE_REQUIRED_MESSAGE`; reconstruir.

## Fase 2 — API
- [x] 2.1 Puerto y repositorio de salidas del vehículo (buscar por vehículos y fecha, crear); `startRoute` del repositorio de rutas crea la salida del vehículo en la misma transacción cuando se pide.
- [x] 2.2 `GET vehicle/departures` y `POST vehicle/:vehicleId/departure`.
- [x] 2.3 `startRoute` con lista opcional según salida previa; bloqueo en `advanceService` (`CONFIRMADO → EN_RUTA`); `vehicleDeparted` y `vehicleDeparture` en detalles; ajustar fixtures existentes.

## Fase 3 — Frontend
- [x] 3.1 Componente `DepartureChecklist` y `StartRouteDialog` con lista marcada/solo tripulación cuando hay salida previa.
- [x] 3.2 Pestaña Vehículo: sección "Salida de hoy" con tarjeta por vehículo.
- [x] 3.3 Detalle de servicio: aviso + "Ir a Mi vehículo"; mensaje en lista blanca de `i18n-errors`.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–8.
