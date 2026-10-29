# Plan — Reorganización de tarifas

Spec: [`spec.md`](./spec.md) · Requisitos: [`tasks.md`](./tasks.md)

Prerrequisito: [`residuos_tabla_propia`](../residuos_tabla_propia/plan.md) completo.

## Fase 1 — Datos y contratos compartidos

- [x] **T1.1** Prisma: modelos `TarifaResiduo`, `TarifaVehiculo`, `ClienteTarifaResiduo`, `ClienteTarifaVehiculo` y `TarifaMigracionPendiente`. `WasteRequestItem` gana `tarifaResiduoId` + `lineValue`; `WasteRequest` gana `tarifaVehiculoId`, `vehicleTariffValue` y `transportValue`. `Tariff`/`ClientTariff` siguen existiendo hasta T5.1.
- [x] **T1.2** Migración SQL: crear las tablas, migrar `tariffs`/`client_tariffs` según la spec conservando los ids, re-apuntar `waste_request_items` y poblar `tarifa_migracion_pendiente`.
- [x] **T1.3** `@repo/shared`: entidades `TarifaResiduo`, `TarifaVehiculo`, `ClienteTarifaResiduo(WithTarifa)`, `ClienteTarifaVehiculo(WithTarifa)`, `SelectableTarifaResiduo`, `SelectableTarifaVehiculo`; schemas Zod de create/update/status/assign para cada tipo; nuevos campos en `WasteRequest`/`WasteRequestItem` y en `createWasteRequestSchema`.

## Fase 2 — Backend

- [x] **T2.1** Módulo `tariffs` reescrito con dos agregados (residuo y vehículo): puertos, repositorios Prisma, servicios con validaciones (par residuo–tratamiento en `tratamiento_tipo_residuo`, unidad válida, tipo de vehículo válido, unicidades) y controladores `/api/tarifas-residuo`, `/api/tarifas-vehiculo`, `/api/clients/:id/tarifas-residuo`, `/api/clients/:id/tarifas-vehiculo`, con selectables.
- [x] **T2.2** `waste-requests.service`: `resolveItems` usa `tarifa_residuo` (conversión de unidad + `lineValue`), resolver de tarifa de vehículo, nuevo `resolveAggregateTrips`/cálculo total; repositorio y controladores con los nuevos campos.
- [x] **T2.3** `ClientWasteTypesAdapter`: residuos permitidos desde `cliente_tarifa_residuo` vigentes (sin comodín). Verificar `fixed-routes.service` (fuente `TARIFA`).
- [x] **T2.4** Correos y PDF de cotización, client portal y AI `tariff-tools`/`waste-request-tools` con desglose y los nuevos tipos.
- [x] **T2.5** Ajustar los specs existentes de tarifas, solicitudes y adaptadores.

## Fase 3 — Frontend

- [x] **T3.1** `/tariffs` con pestañas Residuo/Vehículo, `TarifaResiduoForm.tsx` y `TarifaVehiculoForm.tsx`, `lib/tariffs.ts`.
- [x] **T3.2** `ClientTariffsForm` con dos secciones.
- [x] **T3.3** Wizard, `WasteRequestEditForm`, `WasteRequestQuoteForm` y detalle de solicitud: tarifa por ítem + tarifa de vehículo + desglose.
- [x] **T3.4** Portal del cliente (`portal/$id.tsx`), `audit-log.ts` e `i18n-errors.ts`.

## Fase 4 — Verificación

- [x] **T4.1** `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`; `prisma migrate diff` sin drift.
- [ ] **T4.2** Revisión manual del usuario: CRUD de ambos tipos, asignar a cliente con negociado, crear una solicitud con y sin transporte y verificar el total, y revisar `tarifa_migracion_pendiente`.

## Fase 5 — Limpieza (tras validación del usuario)

- [ ] **T5.1** Migración que elimina `tariffs`, `client_tariffs`, `waste_request_items.tariff_id` y `tarifa_migracion_pendiente`; se borran los modelos y el código legado.
