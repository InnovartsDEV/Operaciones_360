# Plan: ruta a la celda de disposición

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Contrato
- [x] 1.1 `@repo/shared`: tipo `DriverDisposalCell` y campo `cells` en `DriverDisposal`; reconstruir.

## Fase 2 — API
- [x] 2.1 `getDisposal`: `wasteTypeId` en `DISPOSAL_TRIP_SELECT.entries`, armado de `cells` en `EN_PLANTA` y `cells: []` en los demás estados; ajustar fixtures de la suite existente si hace falta.

## Fase 3 — Frontend
- [x] 3.1 `DriverDisposalCellMap` (lazy): pin por celda en `lat`/`lng` + posición del conductor + línea punteada.
- [x] 3.2 `DriverDisposalBanner` en `EN_PLANTA`: titular por número de celdas, lista con residuos ("Sin coordenadas." si aplica) y mapa.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–7.
