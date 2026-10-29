# Requisitos EARS por tarea — Configuración de ejes (tipo de vehículo simple en parámetros)

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos compartidos

### T1.1 Prisma: modelos `TipoVehiculo` y `ConfiguracionEjes`

- **T1.1-R1** (Ubicuo) El esquema deberá declarar `TipoVehiculo` mapeado a `tipo_vehiculo` con las columnas de la decisión 2 de la spec y unicidad `(organization_id, code)` entre no eliminados.
- **T1.1-R2** (Ubicuo) El esquema deberá declarar `ConfiguracionEjes` mapeado a `configuracion_ejes` con las columnas de la decisión 3, `peso_maximo_kg` y `tolerancia_positiva_pct` nullable, y unicidad `(vehicle_type_id, designacion)` entre no eliminados.
- **T1.1-R3** (Ubicuo) `Vehicle`, `WasteRequest`, `Tariff` y `TarifaVehiculo` deberán declarar `vehicleTypeId` como `@db.Uuid` con relación a `TipoVehiculo` y `onDelete: Restrict`.
- **T1.1-R4** (Ubicuo) `Vehicle` deberá declarar `axleConfigurationId` (`@db.Uuid`, nullable) con relación a `ConfiguracionEjes` y `onDelete: Restrict`.
- **T1.1-R5** (Ubicuo) `Parameter` no deberá tener back-relation hacia `TarifaVehiculo`; `TipoVehiculo.capacidadUnidad` deberá relacionarse con `Parameter`.

### T1.2 Migración SQL

- **T1.2-R1** (Evento) Cuando se aplique la migración, el sistema deberá copiar cada `parameters` de tipo `TIPO_VEHICULO` a `tipo_vehiculo` conservando `id`, `organization_id`, `code`, `name`, `description`, `active`, `deleted_at`, `created_at` y `updated_at`.
- **T1.2-R2** (Evento) Cuando se copie un tipo, el sistema deberá poblar `capacidad_maxima`, `capacidad_unidad_id` y `codigo_runt` desde `attributes`.
- **T1.2-R3** (No deseado) Si `capacidadMaximaUnidadId` no existe en `parameters`, entonces la migración deberá dejar `capacidad_unidad_id` en `null`.
- **T1.2-R4** (No deseado) Si `capacidad_maxima` falta o no es numérica, entonces la migración deberá abortar listando los tipos afectados.
- **T1.2-R5** (Evento) Cuando se copie un tipo, el sistema deberá crear una fila en `configuracion_ejes` con `designacion = attributes.DESIGNACION` (o el `code` del tipo si falta), `numero_ejes = attributes.numero_ejes` (o `null`) y `peso_maximo_kg`/`tolerancia_positiva_pct` en `null`.
- **T1.2-R6** (Evento) Cuando existan vehículos con `vehicle_type_id`, el sistema deberá asignarles en `axle_configuration_id` la configuración creada para su tipo.
- **T1.2-R7** (No deseado) Si `vehicles`, `waste_requests`, `tariffs` o `tarifa_vehiculo` contienen un `vehicle_type_id` inexistente en `tipo_vehiculo`, entonces la migración deberá abortar con un error que liste tabla, id y cantidad.
- **T1.2-R8** (Evento) Cuando se aplique la migración, el sistema deberá convertir a `uuid` las columnas `vehicle_type_id` que sean `text` y crear/re-apuntar sus FK → `tipo_vehiculo(id)`.
- **T1.2-R9** (Evento) Cuando las FK estén creadas, el sistema deberá eliminar las filas `TIPO_VEHICULO` de `parameters`, sus `parameter_type_attributes` y el propio `parameter_types`.
- **T1.2-R10** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración.

### T1.3 Seed

- **T1.3-R1** (Evento) Cuando corra el seed para una organización, el sistema deberá sembrar `tipo_vehiculo` y al menos una `configuracion_ejes` por tipo, de forma idempotente (por `organization_id` + `code` y `vehicle_type_id` + `designacion`).
- **T1.3-R2** (Ubicuo) El seed no deberá crear el tipo de parámetro `TIPO_VEHICULO`.

### T1.4 `@repo/shared`

- **T1.4-R1** (Ubicuo) `@repo/shared` deberá exportar las entidades `VehicleType` (con `axleConfigurations`) y `AxleConfiguration`.
- **T1.4-R2** (Ubicuo) El schema de crear/editar tipo deberá exigir `code`, `name`, `capacidadMaxima > 0`, y un arreglo `axleConfigurations` con al menos un elemento.
- **T1.4-R3** (Ubicuo) Cada configuración de ejes del schema deberá exigir `designacion` no vacía, `numeroEjes` entero ≥ 1, `pesoMaximoKg > 0` y `toleranciaPositivaPct` entre 0 y 100.
- **T1.4-R4** (No deseado) Si dos configuraciones del mismo tipo comparten `designacion`, entonces el schema deberá rechazar el payload.
- **T1.4-R5** (Ubicuo) Los schemas de crear/editar vehículo deberán exigir `axleConfigurationId`.
- **T1.4-R6** (Ubicuo) `WasteRequestCatalogs.vehicleType` deberá ser `VehicleType[]` y `WASTE_REQUEST_CATALOG_CODES` no deberá contener `vehicleType`.
- **T1.4-R7** (Ubicuo) `customStatement` deberá incluir `vehicleType: ['create', 'update', 'delete', 'toggleActive']`, completo en `adminPermissions` y ausente de `memberPermissions`/`comercialPermissions`.

## Fase 2 — Backend

### T2.1 Módulo `parameters/vehicle-types`

- **T2.1-R1** (Ubicuo) El sistema deberá exponer `GET/POST /api/vehicle-types`, `GET/PATCH/DELETE /api/vehicle-types/:id` y `PATCH /api/vehicle-types/:id/active`, filtrados por `activeOrganizationId`.
- **T2.1-R2** (Ubicuo) Cada endpoint mutante deberá estar protegido con `@MemberHasPermission({ vehicleType: [...] })` y auditado con `@Audited('VehicleType')`.
- **T2.1-R3** (Evento) Cuando se actualice un tipo, el sistema deberá sincronizar sus configuraciones de ejes: crear las nuevas, actualizar las existentes por `id` y marcar `deleted_at` en las omitidas.
- **T2.1-R4** (No deseado) Si se omite una configuración de ejes que algún vehículo usa, entonces el sistema deberá responder 409 sin aplicar cambios.
- **T2.1-R5** (No deseado) Si se elimina un tipo referenciado por vehículos, solicitudes o tarifas, entonces el sistema deberá responder 409.
- **T2.1-R6** (No deseado) Si `code` ya existe en la organización entre no eliminados, entonces el sistema deberá responder 409.
- **T2.1-R7** (No deseado) Si `capacidadUnidadId` no es un parámetro `UNIDAD_MEDIDA` de la organización, entonces el sistema deberá responder 400.
- **T2.1-R8** (Ubicuo) El módulo no deberá importar código de `bioger-360` ni de `route-scheduling`.

### T2.2 Vehículos

- **T2.2-R1** (Evento) Cuando se cree o edite un vehículo, el sistema deberá persistir `axleConfigurationId`.
- **T2.2-R2** (No deseado) Si la configuración de ejes no pertenece al `vehicleTypeId` del vehículo o está eliminada, entonces el sistema deberá responder 400.
- **T2.2-R3** (Ubicuo) Las respuestas de vehículo deberán incluir `axleConfiguration { id, designacion, numeroEjes, pesoMaximoKg, toleranciaPositivaPct }`.

### T2.3 Bioger 360

- **T2.3-R1** (Ubicuo) El catálogo de solicitud deberá cargar `vehicleType` desde `tipo_vehiculo` (solo activos).
- **T2.3-R2** (Ubicuo) El cálculo `tripsCount = ceil(totalQty / capacidad)` deberá leer `tipo_vehiculo.capacidad_maxima`.
- **T2.3-R3** (Ubicuo) `TarifaVehiculo` y `Tariff` deberán validar y resolver el tipo de vehículo contra `tipo_vehiculo`.

### T2.4 Scheduling integration y pesaje

- **T2.4-R1** (Ubicuo) El adaptador de `VEHICLE_CAPACITY_PORT` deberá devolver `capacidad_maxima` y la unidad desde `tipo_vehiculo`.
- **T2.4-R2** (Ubicuo) `client-trip-summary`, exportación XLSX, ticket PDF, plate lookup y `schedule-services` deberán resolver el nombre del tipo desde `tipo_vehiculo`.

### T2.5 AI tools y suite existente

- **T2.5-R1** (Ubicuo) Las tools `vehicle`, `tariff` y `waste-request` deberán leer tipos de vehículo desde `tipo_vehiculo`.
- **T2.5-R2** (Ubicuo) `pnpm --filter api test` deberá pasar sin specs que mockeen `TIPO_VEHICULO` como parámetro.

## Fase 3 — Frontend

### T3.1 Pantalla `/vehicle-types`

- **T3.1-R1** (Ubicuo) La ruta `/vehicle-types` deberá listar tipos con código, nombre, capacidad + unidad, código RUNT, número de configuraciones y estado.
- **T3.1-R2** (Ubicuo) `VehicleTypeForm.tsx` deberá permitir editar los campos del tipo y una lista de configuraciones de ejes (agregar, editar, quitar) con designación, número de ejes, peso máximo (kg) y tolerancia positiva (%).
- **T3.1-R3** (Estado) Mientras una configuración tenga `pesoMaximoKg` o `toleranciaPositivaPct` en `null`, la UI deberá mostrarla como "Sin definir" y exigir completarla al guardar.
- **T3.1-R4** (Ubicuo) La ruta deberá usar `requirePermission(queryClient, 'vehicleType')` y ocultar crear/editar/eliminar/toggle según `can(...)`.
- **T3.1-R5** (Ubicuo) `NAV_GROUPS` deberá incluir "Tipos de vehículo" en Administración; `audit-log.ts` e `i18n-errors.ts` deberán tener sus etiquetas.

### T3.2 Parámetros

- **T3.2-R1** (Ubicuo) `parameters.tsx`, `ParameterForm.tsx` y `parameter-attributes.tsx` no deberán contener lógica especial de tipo de vehículo.

### T3.3 Formulario de vehículo

- **T3.3-R1** (Ubicuo) `VehicleForm` deberá mostrar un select obligatorio de configuración de ejes con las configuraciones del tipo elegido.
- **T3.3-R2** (Evento) Cuando cambie el tipo de vehículo, el formulario deberá limpiar la configuración de ejes seleccionada.
- **T3.3-R3** (Ubicuo) Listado, tarjetas y filtros de vehículos deberán mostrar la designación de la configuración.

### T3.4 Consumidores

- **T3.4-R1** (Ubicuo) Wizard, edición y detalle de solicitud, portal, `TarifaVehiculoForm`, `route-schedule.tsx`, `ScheduleServiceDetailDialog`, `WeighingEntryForm` y `WeighingTab` deberán leer capacidad, unidad y nombre del `VehicleType` tipado, no de `attributes`.

## Fase 4 — Verificación

### T4.1 Verificación automática

- **T4.1-R1** (Ubicuo) `pnpm check-types` y `pnpm lint` deberán pasar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm --filter api test` deberá pasar.
- **T4.1-R3** (Ubicuo) `prisma migrate diff` deberá reportar cero diferencias.

### T4.2 Revisión manual del usuario

- **T4.2-R1** (Evento) Cuando el usuario cree un tipo con varias configuraciones de ejes, el sistema deberá guardarlas y mostrarlas.
- **T4.2-R2** (Evento) Cuando el usuario cree o edite un vehículo, el sistema deberá exigir una configuración de ejes de su tipo.
- **T4.2-R3** (Evento) Cuando el usuario cree una solicitud con tipo de vehículo, el sistema deberá calcular los viajes igual que antes.
- **T4.2-R4** (Evento) Cuando el usuario programe un servicio y registre un pesaje, el sistema deberá mostrar el tipo de vehículo correcto.


---

# v2 — Configuración de ejes (tipo de vehículo simple en parámetros)

Los requisitos de las fases 1–4 corresponden a v1 (superada). Los de las fases 5–8 implementan v2.

## Fase 5 — Datos y contratos (v2)

### T5.1 Prisma

- **T5.1-R1** (Ubicuo) El esquema no deberá declarar el modelo `TipoVehiculo`.
- **T5.1-R2** (Ubicuo) `Vehicle`, `WasteRequest`, `Tariff`, `TarifaVehiculo` y `ConfiguracionEjes` deberán declarar `vehicleTypeId` (`@db.Uuid`) con relación a `Parameter` y `onDelete: Restrict`.
- **T5.1-R3** (Ubicuo) `ConfiguracionEjes` deberá declarar `organizationId`, `active` (por defecto `true`) y conservar `designacion`, `numeroEjes`, `pesoMaximoKg`, `toleranciaPositivaPct`, `deletedAt` y la unicidad `(vehicleTypeId, designacion)` entre no eliminados.
- **T5.1-R4** (Ubicuo) `Vehicle` deberá declarar `codigoRunt` (`codigo_runt`, opcional).
- **T5.1-R5** (Ubicuo) `WasteRequest` deberá declarar `axleConfigurationId` (`@db.Uuid`, opcional) con relación a `ConfiguracionEjes` y `onDelete: Restrict`.

### T5.2 Migración correctiva

- **T5.2-R1** (Evento) Cuando se aplique la migración, el sistema deberá crear el `parameter_types` `TIPO_VEHICULO` de sistema si no existe, sin definiciones de atributos.
- **T5.2-R2** (Evento) Cuando se aplique la migración, el sistema deberá copiar cada fila de `tipo_vehiculo` a `parameters` conservando `id`, `organization_id`, `code`, `name`, `description`, `active`, `deleted_at`, `created_at` y `updated_at`, con `attributes = {}`.
- **T5.2-R3** (Evento) Cuando se copie un tipo con `codigo_runt`, el sistema deberá escribirlo en `vehicles.codigo_runt` de los vehículos de ese tipo.
- **T5.2-R4** (Evento) Cuando se aplique la migración, el sistema deberá poblar `configuracion_ejes.organization_id` desde su tipo y dejar `active = true`.
- **T5.2-R5** (Evento) Cuando una solicitud tenga `vehicle_type_id` y su tipo tenga exactamente una configuración no eliminada, el sistema deberá asignarla en `waste_requests.axle_configuration_id`.
- **T5.2-R6** (Evento) Cuando los datos estén copiados, el sistema deberá re-apuntar las FK `vehicle_type_id` de las 5 tablas a `parameters(id)` y eliminar `tipo_vehiculo`.
- **T5.2-R7** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración.

### T5.3 Seed

- **T5.3-R1** (Ubicuo) El seed deberá crear `TIPO_VEHICULO` en `SYSTEM_PARAMETER_TYPES` sin atributos.
- **T5.3-R2** (Evento) Cuando corra el seed, el sistema deberá sembrar de forma idempotente los parámetros de tipo de vehículo y sus configuraciones de ejes (C2, C3, 3S2, 3S3 con peso en kg y tolerancia 3%).

### T5.4 `@repo/shared`

- **T5.4-R1** (Ubicuo) `@repo/shared` no deberá exportar `VehicleType`, `createVehicleTypeSchema` ni `updateVehicleTypeSchema`.
- **T5.4-R2** (Ubicuo) `AxleConfiguration` deberá incluir `organizationId`, `vehicleTypeId`, `vehicleType {id, code, name} | null`, `designacion`, `numeroEjes`, `pesoMaximoKg`, `toleranciaPositivaPct` y `active`.
- **T5.4-R3** (Ubicuo) Los schemas de crear/editar configuración deberán exigir `vehicleTypeId` (uuid), `designacion` no vacía, `numeroEjes` entero ≥ 1, `pesoMaximoKg > 0` y `toleranciaPositivaPct` entre 0 y 100; el de editar no deberá aplicar valores por defecto.
- **T5.4-R4** (Ubicuo) `customStatement` y `adminPermissions` deberán tener `axleConfiguration: ['create', 'update', 'delete', 'toggleActive']` y no `vehicleType`.
- **T5.4-R5** (Ubicuo) `WASTE_REQUEST_CATALOG_CODES.vehicleType` deberá ser `'TIPO_VEHICULO'`, `WasteRequestCatalogs.vehicleType` deberá ser `Parameter[]` y el catálogo deberá incluir `axleConfiguration: AxleConfiguration[]`.
- **T5.4-R6** (No deseado) Si una solicitud tiene `requiresTransport` sin `manualTrips` y falta `axleConfigurationId`, entonces el schema deberá rechazarla con el error en `axleConfigurationId`.
- **T5.4-R7** (Ubicuo) Los schemas y la entidad de vehículo deberán incluir `codigoRunt` opcional.

## Fase 6 — Backend (v2)

### T6.1 Módulo `parameters/axle-configurations`

- **T6.1-R1** (Ubicuo) El sistema deberá exponer `GET/POST /api/axle-configurations`, `GET/PATCH/DELETE /api/axle-configurations/:id` y `PATCH /api/axle-configurations/:id/active`, filtrados por `activeOrganizationId`, con filtro opcional `vehicleTypeId`.
- **T6.1-R2** (Ubicuo) Cada endpoint mutante deberá estar protegido con `@MemberHasPermission({ axleConfiguration: [...] })` y auditado con `@Audited('AxleConfiguration')`.
- **T6.1-R3** (No deseado) Si `vehicleTypeId` no es un parámetro `TIPO_VEHICULO` no eliminado de la organización, entonces el sistema deberá responder 400.
- **T6.1-R4** (No deseado) Si la designación ya existe para ese tipo entre no eliminadas, entonces el sistema deberá responder 409.
- **T6.1-R5** (No deseado) Si se elimina una configuración usada por un vehículo no eliminado o por una solicitud, entonces el sistema deberá responder 409.
- **T6.1-R6** (Ubicuo) El módulo `parameters/vehicle-types` no deberá existir.

### T6.2 Solicitudes y tarifas

- **T6.2-R1** (No deseado) Si una solicitud con transporte trae una configuración que no pertenece a su `vehicleTypeId`, está inactiva o no existe en la organización, entonces el sistema deberá responder 400.
- **T6.2-R2** (Ubicuo) Sin viajes manuales, el sistema deberá calcular `tripsCount = ceil(cantidadTotalKg / pesoMaximoKg)` convirtiendo las cantidades a la unidad `KG`.
- **T6.2-R3** (No deseado) Si la configuración no tiene `pesoMaximoKg`, entonces el sistema deberá responder 400 con "La configuración de ejes no tiene peso máximo configurado.".
- **T6.2-R4** (Ubicuo) El sistema deberá persistir y devolver `axleConfigurationId` en solicitudes (interno y portal).
- **T6.2-R5** (Ubicuo) El catálogo de solicitud deberá devolver `vehicleType` desde parámetros `TIPO_VEHICULO` activos y `axleConfiguration` con las configuraciones activas.
- **T6.2-R6** (No deseado) Si una tarifa por vehículo referencia un `vehicleTypeId` que no es parámetro `TIPO_VEHICULO` activo de la organización, entonces el sistema deberá responder 400.

### T6.3 Scheduling

- **T6.3-R1** (Ubicuo) El adaptador de `VEHICLE_CAPACITY_PORT` deberá devolver `pesoMaximoKg` de la configuración de ejes del vehículo con unidad `kg`.
- **T6.3-R2** (Estado) Mientras el vehículo no tenga configuración o esta no tenga peso, el adaptador deberá devolver `null`.
- **T6.3-R3** (Ubicuo) Vehículos deberán persistir y devolver `codigoRunt` y seguir exigiendo que la configuración pertenezca al tipo.
- **T6.3-R4** (Ubicuo) Ningún archivo de `apps/api/src` deberá referenciar `tipoVehiculo`, `capacidadMaxima` ni `capacidadUnidad`.

### T6.4 AI tools y suite

- **T6.4-R1** (Ubicuo) Las tools de vehículo deberán listar configuraciones de ejes y aceptar `codigoRunt`; las de solicitud deberán exigir la configuración cuando hay transporte.
- **T6.4-R2** (Ubicuo) `pnpm --filter api test` deberá pasar.

## Fase 7 — Frontend (v2)

### T7.1 Pantalla `/axle-configurations`

- **T7.1-R1** (Ubicuo) La ruta `/axle-configurations` ("Configuración de ejes") deberá listar tipo de vehículo, designación, número de ejes, peso máximo (kg), tolerancia (%) y estado, con filtro por tipo.
- **T7.1-R2** (Ubicuo) `AxleConfigurationForm.tsx` deberá pedir tipo de vehículo (parámetros `TIPO_VEHICULO` activos), designación, número de ejes, peso máximo (kg) y tolerancia (%).
- **T7.1-R3** (Ubicuo) La ruta deberá usar `requirePermission(queryClient, 'axleConfiguration')` y ocultar acciones según `can(...)`; `NAV_GROUPS`, `audit-log.ts` e `i18n-errors.ts` deberán reflejar el cambio.
- **T7.1-R4** (Ubicuo) `/vehicle-types`, `VehicleTypeForm.tsx` y `lib/vehicle-types.ts` no deberán existir.

### T7.2 Vehículo

- **T7.2-R1** (Ubicuo) `VehicleForm` deberá cargar tipos desde parámetros `TIPO_VEHICULO`, exigir una configuración de ejes del tipo elegido y ofrecer el campo opcional "Código RUNT".
- **T7.2-R2** (Ubicuo) Listado y tarjetas de vehículos deberán mostrar tipo y designación.

### T7.3 Solicitudes y demás consumidores

- **T7.3-R1** (Ubicuo) El wizard interno, el del portal y la edición deberán mostrar un select de configuración de ejes filtrado por el tipo elegido cuando la solicitud requiere transporte.
- **T7.3-R2** (Evento) Cuando cambie el tipo de vehículo, el formulario deberá limpiar la configuración elegida y autoseleccionarla si el tipo tiene una sola.
- **T7.3-R3** (Ubicuo) La vista previa de viajes deberá usar `ceil(kg / pesoMaximoKg)`.
- **T7.3-R4** (Ubicuo) Tarifas, programación semanal y pesaje deberán leer los nombres de tipo desde parámetros y la capacidad en kg desde la configuración del vehículo.

## Fase 8 — Verificación (v2)

### T8.1 Verificación automática

- **T8.1-R1** (Ubicuo) `pnpm check-types`, lint (sin errores nuevos) y `pnpm --filter api test` deberán pasar.
- **T8.1-R2** (Ubicuo) `prisma migrate diff` deberá reportar migración vacía.

### T8.2 Revisión manual del usuario

- **T8.2-R1** (Evento) Cuando el usuario cree un tipo en Parámetros y una configuración en `/axle-configurations`, el sistema deberá ofrecerla al crear un vehículo de ese tipo.
- **T8.2-R2** (Evento) Cuando el usuario cree una solicitud con transporte (interna o portal), el sistema deberá exigir la configuración y calcular los viajes en kg.
- **T8.2-R3** (Evento) Cuando el usuario programe un servicio o registre un pesaje, el sistema deberá mostrar la capacidad del vehículo en kg.
