# Plan: reorden visual de la vista de pesaje

Spec: [spec.md](./spec.md)

## Fase 1 — Limpieza
- [x] 1.1 Quitar `StatStrip`, el `useMemo` de `stats` y el import de `StatStrip` en `WeighingTab.tsx`.

## Fase 2 — Barra de filtros
- [x] 2.1 Reemplazar los chips de estado por un `Select` con `Label`, centinela "Todos" mapeado a `status: null`.
- [x] 2.2 Reorganizar en una sola fila Buscador → Estado → Fecha (+ "Volver a hoy"), sin contenedor con borde ni párrafo de ayuda; responsive apilado en móvil.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types` y `pnpm --filter web lint` sin errores.
- [ ] 3.2 Revisión manual del usuario: criterios de aceptación 1–10 en escritorio y móvil.
