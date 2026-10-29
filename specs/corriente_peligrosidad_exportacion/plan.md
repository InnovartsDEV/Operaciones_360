# Plan: corriente de peligrosidad y dirección en la exportación de pesaje

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos para las columnas nuevas
- [x] 1.1 Repositorio de pesaje: `findWasteTypeAttributes` (pesaje) y `findByIds` (servicios programados), ambos en lote.
- [x] 1.2 Exponer `ServiceAddressResolver` desde `fixed-routes` y registrarlo en `disposal-trips.module.ts`.

## Fase 2 — Armado y render
- [x] 2.1 `DisposalTripExportRow` y `buildRows`: `corriente_peligrosidad`, `origen`, `direccion`.
- [x] 2.2 Renderer: columnas, orden y anchos; ajustar specs existentes del export.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 3.2 Revisión manual del usuario: Excel contra el formato de conciliación y liquidación (criterios 1–8).
