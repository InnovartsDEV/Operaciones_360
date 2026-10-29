# Plan: tarjetas de vehículos para flotas grandes

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Lógica
- [x] 1.1 Helper puro `sortVehicles(vehicles, sortKey, { vehicleTypeName })` con criterios placa A–Z/Z–A, tipo, estado y documentos críticos primero (usa `normalizePlate` y `summarizeVehicleDocuments`), en `apps/web/src/lib/`.
- [x] 1.2 Helper puro `countVehiclesByType(vehicles)` (incluye "sin tipo", omite tipos en 0) en `apps/web/src/lib/`.
- [x] 1.3 Helper puro `paginate(items, pageIndex, pageSize)` que devuelve `{ items, pageIndex, pageCount, from, to, total }` con la página ajustada al rango, en `apps/web/src/lib/`.

## Fase 2 — Componentes
- [x] 2.1 Componente `VehicleCard` memoizado (tile `Truck`, placa, tipo/nombre truncados, estado, semáforo de documentos, acciones con ícono) en `apps/web/src/features/scheduling/components/`, exportado desde `features/scheduling/index.ts`.
- [x] 2.2 Componente de paginación para tarjetas (anterior/siguiente, números con elipsis, select de tamaño 24/48/96, conteo "Mostrando X–Y de Z") reutilizando el estilo de `data-table.tsx`; extraer lo compartido si conviene.
- [x] 2.3 Control "Ordenar por" (select) junto a la barra de filtros, visible en modo Tarjetas.
- [x] 2.4 Componente `VehicleTypeSummary` (chips por tipo con conteo, clic aplica/quita filtro de tipo, scroll horizontal) en `features/scheduling/components/`, exportado desde el índice.

## Fase 3 — Integración
- [x] 3.1 Integrar en `routes/vehicles.tsx` el estado local de orden, página y tamaño de página; derivar lista ordenada y paginada con `useMemo`; reiniciar página al cambiar filtros, orden o tamaño.
- [x] 3.2 Reemplazar el render del modo tarjetas por la grilla responsive de `VehicleCard` + paginación + conteo + chips de resumen; quitar la lista de rutas y su `routesByVehicle` si solo se usaba ahí (mantener para `StatStrip`).
- [x] 3.3 Skeleton de carga en grilla para modo tarjetas y verificación de estados vacíos existentes.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types` y `pnpm --filter web lint` sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–12 en escritorio y móvil con una flota grande.
