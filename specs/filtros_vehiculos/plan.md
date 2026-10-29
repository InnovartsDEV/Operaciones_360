# Plan: buscador y filtros en vehículos

Spec: [spec.md](./spec.md)

## Fase 1 — Lógica
- [x] 1.1 Helper puro `filterVehicles(vehicles, { search, status, typeId })` (usa `normalizePlate`, AND de criterios) en `apps/web/src/lib/` + unit test si hay runner en web; si no, cubrir por tipos y revisión.

## Fase 2 — UI
- [x] 2.1 Componente `VehicleFilters` (input con ícono y label, select estado, select tipo, botón limpiar, conteo de resultados) en `apps/web/src/features/scheduling/components/`, exportado desde `features/scheduling/index.ts`.
- [x] 2.2 Integrar en `routes/vehicles.tsx`: estado local, `useMemo` de lista filtrada, barra visible solo con flota no vacía, usar lista filtrada en tabla (móvil y escritorio) y tarjetas.
- [x] 2.3 Estado vacío por filtros con acción "Limpiar filtros"; `StatStrip` sigue sobre lista completa.
- [x] 2.4 Revisar animación de filas al filtrar (`MotionTableBody`/`rowStagger`) y ajustar si re-dispara de forma molesta.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types` y `pnpm --filter web lint` sin errores.
- [ ] 3.2 Revisión manual del usuario: criterios de aceptación 1–11 en escritorio y móvil.
