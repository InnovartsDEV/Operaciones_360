# Plan — Configuración de ejes (tipo de vehículo simple en parámetros)

Spec: [`spec.md`](./spec.md) · Requisitos: [`tasks.md`](./tasks.md)

> Fases 1–4 = v1 (implementada y superada por v2, ver Historial en la spec). Las fases 5–8 implementan v2.

## Fase 1 — Datos y contratos compartidos (v1)

- [x] **T1.1** Prisma: modelos `TipoVehiculo` (`tipo_vehiculo`) y `ConfiguracionEjes` (`configuracion_ejes`); relaciones en `Vehicle` (`vehicleTypeId` + `axleConfigurationId`), `WasteRequest`, `Tariff`, `TarifaVehiculo`; se quita la back-relation `tarifasVehiculoTipo` de `Parameter`.
- [x] **T1.2** Migración SQL: crear tablas, copiar tipos desde `parameters` conservando `id`, crear una configuración de ejes por tipo desde `DESIGNACION`/`numero_ejes`, asignarla a los vehículos existentes, chequear huérfanos, convertir `text → uuid`, crear/re-apuntar FK, borrar `TIPO_VEHICULO` de `parameters`, `parameter_type_attributes` y `parameter_types`.
- [x] **T1.3** Seed: sembrar `tipo_vehiculo` + configuración de ejes por tipo y quitar `TIPO_VEHICULO` de `SYSTEM_PARAMETER_TYPES`.
- [x] **T1.4** `@repo/shared`: entidades `VehicleType`/`AxleConfiguration`, schemas Zod de crear/editar tipo (con `axleConfigurations[]`), `axleConfigurationId` obligatorio en schemas de vehículo, `WasteRequestCatalogs.vehicleType` a `VehicleType[]`, quitar `WASTE_REQUEST_CATALOG_CODES.vehicleType`, permiso `vehicleType`.

## Fase 2 — Backend (v1)

- [x] **T2.1** Módulo `parameters/vehicle-types`: dominio, puerto, repositorio Prisma, servicio, controlador `/api/vehicle-types` (list/get/create/update/toggle/delete) con configuraciones de ejes anidadas, `@MemberHasPermission`, `@Audited('VehicleType')`; 409 al borrar tipo o quitar configuración referenciados.
- [x] **T2.2** Vehículos (route-scheduling): entidad, repositorio y servicio persisten `axleConfigurationId`, validan que pertenezca al tipo (400) y exponen la designación.
- [x] **T2.3** Bioger 360: catálogo de solicitud, cálculo de viajes con `capacidadMaxima` tipada, tarifas (`TarifaVehiculo`, `Tariff`) usan `tipo_vehiculo`.
- [x] **T2.4** Scheduling integration: adaptador de capacidad lee `tipo_vehiculo`; pesaje (`client-trip-summary`, export, ticket, plate lookup, repositorio) y `schedule-services` resuelven nombre del tipo desde la tabla nueva.
- [x] **T2.5** AI tools (`vehicle`, `tariff`, `waste-request`) y specs existentes que mockean `TIPO_VEHICULO`, para que la suite pase.

## Fase 3 — Frontend (v1)

- [x] **T3.1** Ruta `/vehicle-types` + `VehicleTypeForm.tsx` (con editor de configuraciones de ejes) + `NAV_GROUPS` + `requirePermission` + etiquetas en `audit-log.ts`/`i18n-errors.ts`.
- [x] **T3.2** `parameters.tsx`/`ParameterForm.tsx`/`parameter-attributes.tsx`: quitar lógica especial de tipo de vehículo.
- [x] **T3.3** `VehicleForm` con select obligatorio de configuración de ejes filtrado por tipo; `vehicles.tsx`, tarjetas y filtros muestran designación.
- [x] **T3.4** Wizard, edición y detalle de solicitud, portal, tarifas, programación semanal (`route-schedule.tsx`, `ScheduleServiceDetailDialog`) y pesaje consumen `VehicleType` tipado.

## Fase 4 — Verificación (v1)

- [x] **T4.1** `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`; `prisma migrate diff` sin drift.
- [x] **T4.2** ~~Revisión manual v1~~ — reemplazada por la revisión de v2 (T8.2).

## Fase 5 — Datos y contratos (v2)

- [x] **T5.1** Prisma: quitar `TipoVehiculo`; `vehicleTypeId` de `Vehicle`/`WasteRequest`/`Tariff`/`TarifaVehiculo`/`ConfiguracionEjes` con relación a `Parameter`; `ConfiguracionEjes` + `organizationId`, `active`; `Vehicle.codigoRunt`; `WasteRequest.axleConfigurationId`.
- [x] **T5.2** Migración correctiva: recrear `TIPO_VEHICULO` en `parameter_types`, copiar `tipo_vehiculo` → `parameters` (mismos id), copiar `codigo_runt` a vehículos, poblar `organization_id` de configuraciones, asignar configuración a solicitudes (tipo con una sola), re-apuntar FKs a `parameters`, borrar `tipo_vehiculo`. Aplicar en BD local.
- [x] **T5.3** Seed: `TIPO_VEHICULO` sin atributos + parámetros de tipo + configuraciones de ejes.
- [x] **T5.4** `@repo/shared`: quitar `VehicleType` y sus schemas; `AxleConfiguration` + schemas crear/editar; permiso `axleConfiguration` en lugar de `vehicleType`; catálogo `vehicleType: Parameter[]` + `axleConfiguration`; `axleConfigurationId` en schemas de solicitud; `codigoRunt` en vehículo.

## Fase 6 — Backend (v2)

- [x] **T6.1** Módulo `parameters/axle-configurations` (reemplaza `vehicle-types`): CRUD, toggle, listado filtrable por tipo, 409 si la usan vehículos o solicitudes, auditoría `AxleConfiguration`.
- [x] **T6.2** Solicitudes: validar tipo + configuración con transporte, viajes `ceil(kg / pesoMaximoKg)`, catálogo con tipos (parámetros) y configuraciones, persistir `axleConfigurationId`; tarifas validan tipo contra parámetros `TIPO_VEHICULO`.
- [x] **T6.3** Scheduling: adaptador de capacidad = `pesoMaximoKg` de la configuración del vehículo, unidad kg; vehículos con FK a parámetros + `codigoRunt`; pesaje sin `tipoVehiculo`.
- [x] **T6.4** AI tools y specs existentes ajustados; suite verde.

## Fase 7 — Frontend (v2)

- [x] **T7.1** `/axle-configurations` + `AxleConfigurationForm.tsx` + `lib/axle-configurations.ts`; quitar `/vehicle-types`, `VehicleTypeForm.tsx`, `lib/vehicle-types.ts`; nav, auditoría, errores.
- [x] **T7.2** `VehicleForm` (tipo desde parámetros, configuración del tipo, código RUNT) y `vehicles.tsx`.
- [x] **T7.3** Wizard interno y portal, edición y detalle de solicitud: selector de configuración de ejes y cálculo en kg; tarifas, programación semanal y pesaje leen tipos de parámetros y capacidad en kg.

## Fase 8 — Verificación (v2)

- [x] **T8.1** `pnpm check-types`, lint, `pnpm --filter api test`, `prisma migrate diff` vacío, grep sin `tipoVehiculo`/`capacidad_maxima`/`capacidadUnidad`.
- [ ] **T8.2** Revisión manual del usuario: tipos en Parámetros, CRUD de configuraciones, vehículo con configuración y RUNT, solicitud con transporte (interna y portal), tarifa, programación y pesaje.

