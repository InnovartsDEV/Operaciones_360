# Plan: servicios atrasados

Spec: [spec.md](./spec.md)

## Fase 1 — Regla compartida
- [x] 1.1 Crear en `packages/shared` la función pura de atraso (Bogotá, ventana `pickupTime + durationMinutes`, fin de día sin hora) con su spec, y exportarla.

## Fase 2 — Programación
- [x] 2.1 Etiqueta y clase del badge "Atrasado" y mostrarlo junto al estado en la tabla y en el diálogo de detalle.
- [x] 2.2 Filtro "Atrasados": parámetro `overdue` en schema, API (repositorio SQL) y UI.

## Fase 3 — Portal del conductor
- [x] 3.1 Badge "Atrasado" en `DriverServiceCard` y en el detalle del servicio.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint` y tests sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–6.
