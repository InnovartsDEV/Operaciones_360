# Plan: validación del residuo contra el cliente

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

> Implementar antes de `specs/consulta_placa_bascula/` (su flujo de ingreso en planta usa este catálogo).

## Fase 1 — Datos y contrato compartido
- [ ] 1.1 Migración: atributo `ordinario` y borrado de `tipo_residuo` (definición + JSON de parámetros); actualizar `seed.ts` y `seed-data/tipo-residuo.ts`.
- [ ] 1.2 Migración: tabla `fixed_route_stop_waste_types` y `disposal_trip_entries.tariff_id`; `prisma generate`.
- [ ] 1.3 `@repo/shared`: `isOrdinaryWasteType`, `ClientWasteOption`, `wasteTypeIds` por parada, `tariffId` en entrada de pesaje, `wasteOptions` en detalle de viaje; reconstruir.

## Fase 2 — API: catálogo y validador
- [ ] 2.1 Puerto `CLIENT_WASTE_CATALOG_PORT` + adaptador (tarifas vigentes, tratamientos por tarifa, filtro ordinario, ítems de solicitud); retirar `CLIENT_WASTE_TYPES_PORT`.
- [ ] 2.2 Validador de dominio `WasteEligibility` con los tres mensajes.
- [ ] 2.3 Endpoints de consulta (`client-waste-catalog`, `driver-portal .../waste-options`, `weighing/client-waste-options`).

## Fase 3 — API: puntos de validación
- [ ] 3.1 Rutas fijas: residuos por parada (mín. 1, validados) y copia en `materializeForDate`; bloqueo en "Editar servicio".
- [ ] 3.2 Servicio puntual (crear/editar) con el catálogo nuevo.
- [ ] 3.3 Registro del conductor (`recordCollection`) y "Registrar resultado" (`recordResult`).
- [ ] 3.4 Báscula `registerEntry`: opción habilitada, tratamiento por tarifa, `tariffId`; `wasteOptions` en detalle; columna `tarifa` en Excel.
- [ ] 3.5 Specs unitarios.

## Fase 4 — Frontend
- [ ] 4.1 Componente selector de opción de residuo (código, nombre, badges, tarifa).
- [ ] 4.2 `FixedRouteForm`: residuos por parada.
- [ ] 4.3 `ScheduledServiceForm` / `ScheduledServiceEditForm` con el selector y bloqueo en ruta fija.
- [ ] 4.4 `ScheduledServiceResultForm` y `CollectionRecordDialog` con opciones habilitadas.
- [ ] 4.5 `WeighingEntryForm`: opción → tratamiento, aviso de cliente sin tarifas.

## Fase 5 — Verificación
- [ ] 5.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 5.2 Revisión manual del usuario: criterios de aceptación 1–10.
