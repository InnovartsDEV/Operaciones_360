# Requisitos EARS por tarea — Residuos en tabla propia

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

### T1.1 Prisma: modelo `TipoResiduo`

- **T1.1-R1** (Ubicuo) El esquema deberá declarar `TipoResiduo` mapeado a `tipo_residuo` con las columnas tipadas de la decisión 2 de la spec.
- **T1.1-R2** (Ubicuo) `TipoResiduo` deberá tener unicidad `(organization_id, code)` solo entre registros con `deleted_at` nulo.
- **T1.1-R3** (Ubicuo) `TratamientoTipoResiduo`, `Tariff`, `WasteRequestItem`, `FixedRouteStopWasteType`, `ScheduledServiceWasteType`, `ScheduledServiceDischarge` y `DisposalTripEntry` deberán declarar su `wasteTypeId` como `@db.Uuid` con relación a `TipoResiduo` y `onDelete: Restrict`.
- **T1.1-R4** (Ubicuo) `Parameter` no deberá tener back-relations hacia tratamientos ni tarifas por residuo.

### T1.2 Migración SQL

- **T1.2-R1** (Evento) Cuando se aplique la migración, el sistema deberá copiar cada `parameters` de tipo `TIPO_RESIDUO` a `tipo_residuo` conservando `id`, `organization_id`, `code`, `name`, `description`, `active`, `deleted_at`, `created_at` y `updated_at`.
- **T1.2-R2** (Evento) Cuando se copie un residuo, el sistema deberá poblar `codigo_respel`, `peligroso`, `ordinario`, `default_measurement_unit_id` y `lock_measurement_unit` desde `attributes`, con `false`/`null` cuando falte la clave.
- **T1.2-R3** (No deseado) Si `default_measurement_unit_id` no existe en `parameters`, entonces la migración deberá dejarlo en `null`.
- **T1.2-R4** (No deseado) Si alguna columna `waste_type_id` de las 7 tablas contiene un id inexistente en `tipo_residuo`, entonces la migración deberá abortar con un error que liste tabla, id y cantidad.
- **T1.2-R5** (Evento) Cuando se aplique la migración, el sistema deberá convertir a `uuid` las columnas `waste_type_id` que sean `text` y crear sus FK → `tipo_residuo(id)`.
- **T1.2-R6** (Evento) Cuando las FK estén creadas, el sistema deberá eliminar las filas `TIPO_RESIDUO` de `parameters`, sus `parameter_type_attributes` y el propio `parameter_types`.
- **T1.2-R7** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración.

### T1.3 Seed

- **T1.3-R1** (Evento) Cuando corra el seed para una organización, el sistema deberá sembrar `tipo_residuo` desde `TIPO_RESIDUO_DEFAULTS` de forma idempotente (por `organization_id` + `code`).
- **T1.3-R2** (Ubicuo) El seed no deberá crear el tipo de parámetro `TIPO_RESIDUO`.

### T1.4 Shared

- **T1.4-R1** (Ubicuo) `@repo/shared` deberá exportar la entidad `WasteType` con los campos tipados y los schemas `createWasteTypeSchema`/`updateWasteTypeSchema`.
- **T1.4-R2** (Ubicuo) `WasteRequestCatalogs.wasteType` deberá ser `WasteType[]`.
- **T1.4-R3** (Ubicuo) Los helpers de peligroso, ordinario y código RESPEL deberán leer los campos tipados de `WasteType`, no `attributes`.
- **T1.4-R4** (Ubicuo) `WASTE_REQUEST_CATALOG_CODES` no deberá contener `wasteType`.
- **T1.4-R5** (Ubicuo) `customStatement` deberá incluir `wasteType: ['create', 'update', 'delete', 'toggleActive']`, otorgado completo a `admin` y no a `member` ni a `comercial`.
- **T1.4-R6** (Ubicuo) `@repo/shared` deberá compilar sin errores.

## Fase 2 — Backend

### T2.1 Módulo `waste-types`

- **T2.1-R1** (Ubicuo) El sistema deberá exponer `GET/POST /api/waste-types`, `GET/PATCH/DELETE /api/waste-types/:id` y `PATCH /api/waste-types/:id/active`, con scope de `activeOrganizationId`.
- **T2.1-R2** (Ubicuo) Las rutas mutantes deberán exigir el permiso `wasteType` correspondiente y registrarse en auditoría como `WasteType`.
- **T2.1-R3** (No deseado) Si se crea o edita un residuo con un `code` ya usado en la organización, entonces el sistema deberá responder 409.
- **T2.1-R4** (No deseado) Si `defaultMeasurementUnitId` no es una unidad de medida de la organización, entonces el sistema deberá responder 400.
- **T2.1-R5** (Evento) Cuando se marque `lockMeasurementUnit` sin unidad por defecto, el sistema deberá guardarlo como `false`.
- **T2.1-R6** (No deseado) Si se intenta eliminar un residuo referenciado por solicitudes, tratamientos, tarifas, rutas, servicios o pesajes, entonces el sistema deberá responder 409 sin eliminarlo.
- **T2.1-R7** (Ubicuo) El módulo no deberá importar código de `bioger-360` ni de `route-scheduling`.
- **T2.1-R8** (Ubicuo) `GET /api/waste-types` deberá responder siempre paginado `{ items, total }` con `search`, `active`, `sort`, `limit` (con máximo) y `offset`; nunca deberá devolver el catálogo completo en una sola respuesta.
- **T2.1-R9** (Evento) Cuando se envíe `ids=`, el sistema deberá devolver solo esos residuos (con tope de cantidad), para resolver nombres.

### T2.2 Bioger 360

- **T2.2-R1** (Ubicuo) El catálogo de solicitud deberá cargar `wasteType` desde `tipo_residuo` (solo activos y no eliminados).
- **T2.2-R2** (Ubicuo) La unidad por defecto y el bloqueo de unidad de un ítem deberán resolverse desde los campos tipados de `TipoResiduo`.
- **T2.2-R3** (No deseado) Si un ítem trae un `wasteTypeId` inexistente o inactivo en la organización, entonces el sistema deberá responder 400.
- **T2.2-R4** (Ubicuo) Tratamientos (asignación, listado, `findByWasteType`) y la validación de residuo en tarifas deberán usar `tipo_residuo`.

### T2.3 Scheduling integration

- **T2.3-R1** (Ubicuo) `ClientWasteTypesAdapter`, `TreatmentCatalogAdapter` y `WasteRequestWasteDetailAdapter` deberán consultar `tipo_residuo` y devolver el mismo contrato de puerto que hoy.
- **T2.3-R2** (Evento) Cuando un cliente no sea domiciliario, el sistema deberá seguir excluyendo los residuos con `ordinario = true`.

### T2.4 Route scheduling

- **T2.4-R1** (Ubicuo) Rutas fijas, servicios programados, resultados/descargas, pesaje, plate lookup, ticket PDF, exportación XLSX y portal del conductor deberán resolver nombre, código y peligrosidad del residuo desde `tipo_residuo`.
- **T2.4-R2** (Estado) Mientras un residuo sea peligroso, el pesaje deberá seguir exigiendo número de manifiesto.
- **T2.4-R3** (Ubicuo) `route-scheduling` no deberá importar código de `bioger-360`.

### T2.5 Disposal sites y AI

- **T2.5-R1** (Ubicuo) El repositorio de celdas de disposición deberá leer residuos desde `tipo_residuo`.
- **T2.5-R2** (Ubicuo) Las AI tools que listan o asignan residuos deberán usar `tipo_residuo` y respetar los mismos permisos que REST.

### T2.6 Suite existente

- **T2.6-R1** (Ubicuo) Los specs existentes de `apps/api` deberán pasar sin depender de `TIPO_RESIDUO` en `parameters`.

### T2.7 Catálogo de solicitud sin residuos

- **T2.7-R1** (Ubicuo) `WasteRequestCatalogs` no deberá incluir residuos.
- **T2.7-R2** (Ubicuo) Cada ítem de solicitud devuelto por la API deberá incluir `wasteType: { id, code, name }`.
- **T2.7-R3** (Ubicuo) El sistema deberá exponer `GET /api/public/waste-requests/:orgSlug/waste-types` anónimo, con el mismo throttling del controlador público, paginado `{ items, total }` con `search`, `limit` con tope y `offset`, solo residuos activos de esa organización, y con `ids=` para resolver residuos puntuales.
- **T2.7-R4** (Ubicuo) Exportación, cotización y herramientas de IA deberán obtener los nombres de residuo por la relación o por ids, sin cargar el catálogo completo.

## Fase 3 — Frontend

### T3.1 Pantalla `/waste-types`

- **T3.1-R1** (Ubicuo) La ruta `/waste-types` deberá listar los residuos con código, nombre, código RESPEL, peligroso, ordinario, unidad por defecto y estado.
- **T3.1-R2** (Ubicuo) El formulario deberá vivir en `components/forms/WasteTypeForm.tsx` dentro de un `Dialog` del route.
- **T3.1-R3** (Opcional) Donde el miembro no tenga `wasteType:<acción>`, la UI deberá ocultar el control de esa acción.
- **T3.1-R4** (No deseado) Si el miembro no tiene ningún acceso a `wasteType`, entonces `beforeLoad` deberá redirigir.
- **T3.1-R5** (Ubicuo) El sidebar deberá mostrar "Residuos" en Administración según `canAny('wasteType')`.
- **T3.1-R6** (Estado) Mientras no haya unidad por defecto, el checkbox de bloquear unidad deberá estar deshabilitado.
- **T3.1-R7** (Ubicuo) La tabla de `/waste-types` deberá paginar en servidor con búsqueda y selector de tamaño de página, como `parameters.tsx`.
- **T3.1-R8** (Ubicuo) Los selectores de residuo deberán buscar en servidor con scroll infinito y los nombres sueltos deberán resolverse con `ids=`; ninguna pantalla deberá cargar todos los residuos.

### T3.2 Parámetros

- **T3.2-R1** (Ubicuo) `parameters.tsx` y `ParameterForm.tsx` no deberán contener lógica condicionada al tipo de residuo.

### T3.3 Solicitudes y portales

- **T3.3-R1** (Ubicuo) El wizard, `WasteRequestForm`, `WasteRequestEditForm`, el detalle de solicitud, el portal del cliente y el formulario público deberán consumir `WasteType` tipado.
- **T3.3-R2** (Evento) Cuando se elija un residuo con unidad por defecto, el sistema deberá prellenar la unidad y bloquearla si `lockMeasurementUnit` es verdadero.

### T3.4 Operación

- **T3.4-R1** (Ubicuo) Tratamientos, celdas de disposición, rutas fijas, servicios programados, pesaje, plate lookup y portal del conductor deberán consumir `WasteType` tipado sin leer `attributes`.

### T3.5 Wizard y portal

- **T3.5-R1** (Ubicuo) El selector de residuo del wizard deberá buscar en servidor con scroll infinito, contra `/api/waste-types` en el flujo interno y contra el endpoint público en el formulario anónimo.
- **T3.5-R2** (Evento) Cuando se elija un residuo, el wizard deberá aplicar unidad por defecto, bloqueo de unidad y clasificación con los datos del residuo elegido.
- **T3.5-R3** (Evento) Cuando se edite una solicitud existente, el sistema deberá resolver los residuos de sus ítems por `ids=`.
- **T3.5-R4** (Ubicuo) El portal del cliente y el detalle de solicitud deberán mostrar el nombre del residuo desde `item.wasteType`.

## Fase 4 — Verificación

### T4.1 Verificación automática

- **T4.1-R1** (Ubicuo) `pnpm check-types` y `pnpm lint` deberán pasar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm --filter api test` deberá pasar.
- **T4.1-R3** (Ubicuo) `prisma migrate diff` entre el esquema y la base migrada no deberá reportar diferencias.

### T4.2 Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise la app, el sistema deberá permitir el CRUD de residuos, crear una solicitud, asignar residuo a tratamiento, programar un servicio y registrar un pesaje con datos existentes.
