# Plan: tipo de residuo por parada de ruta fija

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contrato compartido
- [x] 1.1 Modelo `FixedRouteStopWasteType` + migración Prisma y `prisma generate`.
- [x] 1.2 `@repo/shared`: `wasteTypeIds` en `fixedRouteStopSchema`, `wasteTypes` en entidad `FixedRouteStop`, tipo de opciones `{ source, items }`, mensajes nuevos; reconstruir `@repo/shared`.

## Fase 2 — API
- [x] 2.1 Repositorio de rutas fijas: persistir (reemplazo completo) y leer tipos por parada.
- [x] 2.2 Validación de tipos por parada al crear/editar la ruta (existencia, organización, activo, ordinario, tarifa cuando hay, duplicados).
- [x] 2.3 Endpoint de opciones `GET /api/fixed-routes/client-waste-types` (puerto/adaptador: catálogo de respaldo filtrado por domiciliario); herramientas IA con `tiposResiduoIds`.
- [x] 2.4 Materialización: copiar tipos de la parada al servicio `FIXED_ROUTE`; reprogramados conservan los del origen.
- [x] 2.5 Al editar la ruta, sincronizar tipos en servicios de la parada desde hoy, `PROGRAMADO` y sin resultado, sin notificación.
- [x] 2.6 `findWasteEligibilityError` con tipos planeados para ruta fija: conductor, resultado administrativo, selector del conductor y báscula.

## Fase 3 — Frontend
- [x] 3.1 Hook de opciones con respaldo + query key.
- [x] 3.2 `FixedRouteForm`: selector por parada, precarga de todos los tipos de tarifa, catálogo con aviso, obligatorio para guardar, paradas antiguas sin tipos.
- [x] 3.3 `FixedRouteCard`: chips de tipos de la ruta + aviso de paradas sin residuo.
- [x] 3.4 `ScheduledServiceEditForm`: chips de solo lectura en servicios de ruta fija.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–12.
