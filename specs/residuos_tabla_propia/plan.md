# Plan — Residuos en tabla propia

Spec: [`spec.md`](./spec.md) · Requisitos: [`tasks.md`](./tasks.md)

## Fase 1 — Datos y contratos compartidos

- [x] **T1.1** Prisma: modelo `TipoResiduo` (`tipo_residuo`) + relaciones en `TratamientoTipoResiduo`, `Tariff`, `WasteRequestItem`, `FixedRouteStopWasteType`, `ScheduledServiceWasteType`, `ScheduledServiceDischarge`, `DisposalTripEntry`; se quitan las back-relations de `Parameter`.
- [x] **T1.2** Migración SQL: crear la tabla, copiar desde `parameters` conservando el `id`, chequear huérfanos, convertir `text → uuid`, crear las FK, borrar las filas `TIPO_RESIDUO` de `parameters`, `parameter_type_attributes` y `parameter_types`.
- [x] **T1.3** Seed: sembrar `tipo_residuo` desde `TIPO_RESIDUO_DEFAULTS` y quitar `TIPO_RESIDUO` de `SYSTEM_PARAMETER_TYPES`.
- [x] **T1.4** `@repo/shared`: entidad `WasteType`, schemas Zod `createWasteTypeSchema`/`updateWasteTypeSchema`, adaptar los helpers de peligroso/ordinario/RESPEL, cambiar `WasteRequestCatalogs.wasteType` a `WasteType[]`, quitar `WASTE_REQUEST_CATALOG_CODES.wasteType` y agregar el permiso `wasteType`.

## Fase 2 — Backend

- [x] **T2.1** Módulo `parameters/waste-types`: dominio, puerto de repositorio, repositorio Prisma, servicio, controlador `/api/waste-types` (list/get/create/update/toggle/delete) con `@MemberHasPermission` y `@Audited('WasteType')`. Borrar debe fallar con 409 si hay referencias.
- [x] **T2.2** Bioger 360: catálogo de solicitud, `waste-requests.service`, tratamientos (repositorio + servicio + `findByWasteType`) y tarifas (`assertValidWasteType` usa el servicio nuevo).
- [x] **T2.3** Scheduling integration: los adaptadores `client-waste-types`, `treatment-catalog` y `waste-request-waste-detail` leen `tipo_residuo`.
- [x] **T2.4** Route scheduling: repositorios y servicios de rutas fijas, servicios programados, resultados/descargas, pesaje (rules, plate lookup, ticket, export) y portal del conductor.
- [x] **T2.5** Disposal sites y AI tools (`fixed-route`, `tariff`, `treatment`, `waste-request` y las de parámetros).
- [x] **T2.6** Ajustar los specs existentes que mockean `TIPO_RESIDUO`/`parameter` para residuos, para que la suite pase.

- [ ] **T2.7** Catálogo de solicitud sin residuos: quitar `wasteType` de `WasteRequestCatalogs`; los ítems de solicitud exponen `wasteType {id, code, name}` desde la relación; endpoint público `GET /api/public/waste-requests/:orgSlug/waste-types` paginado (solo activos, con `ids=`); consumidores de servidor (export, cotización, AI) usan la relación o búsqueda por ids; tool AI de búsqueda de residuos.

## Fase 3 — Frontend

- [x] **T3.1** Ruta `/waste-types` + `WasteTypeForm.tsx` + entrada en `NAV_GROUPS` + `requirePermission` + etiquetas en `audit-log.ts`/`i18n-errors.ts`.
- [x] **T3.2** `parameters.tsx`/`ParameterForm.tsx`: quitar la lógica especial de residuo.
- [x] **T3.3** Wizard y formularios de solicitud, portal del cliente y formulario público consumen `WasteType` tipado.
- [x] **T3.4** Tratamientos, celdas de disposición, scheduling (rutas fijas, servicios), pesaje, plate lookup y portal del conductor consumen `WasteType` tipado.

- [ ] **T3.5** Wizard (interno y público) y portal del cliente: selector de residuo con búsqueda paginada (interno contra `/api/waste-types`, público contra el endpoint público); nombres desde `item.wasteType`; datos de unidad por defecto/bloqueo desde el residuo elegido o resuelto por `ids=`.

## Fase 4 — Verificación

- [x] **T4.1** `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`; `prisma migrate diff` sin drift.
- [ ] **T4.2** Revisión manual del usuario: CRUD de residuos, crear solicitud, asignar residuo a tratamiento, programar servicio, registrar pesaje.
