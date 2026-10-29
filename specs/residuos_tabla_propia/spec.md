# Residuos en tabla propia

## Contexto

Hoy los tipos de residuo son filas de `parameters` con `parameter_type.code = 'TIPO_RESIDUO'`. Sus datos de negocio viven en el JSON `attributes` (`codigo_respel`, `peligroso`, `ordinario`, `defaultMeasurementUnitId`, `lockMeasurementUnit`) y cada consumidor los interpreta a mano. La pantalla de Parámetros tiene lógica especial (`isWasteTypeFilter` en `parameters.tsx`, `isWasteType` en `ParameterForm.tsx`) para tratarlos distinto al resto de parámetros.

Solo `tariffs.waste_type_id` y `tratamiento_tipo_residuo.waste_type_id` tienen FK real (contra `parameters`). Las demás columnas `waste_type_id` son `text` sin FK:

| Tabla | Columna | Tipo actual | FK |
|---|---|---|---|
| `tariffs` | `waste_type_id` | uuid | → `parameters` |
| `tratamiento_tipo_residuo` | `waste_type_id` | uuid | → `parameters` |
| `waste_request_items` | `waste_type_id` | text | no |
| `fixed_route_stop_waste_types` | `waste_type_id` | text | no |
| `scheduled_service_waste_types` | `waste_type_id` | text | no |
| `scheduled_service_discharges` | `waste_type_id` | text | no |
| `disposal_trip_entries` | `waste_type_id` | text | no |

## Objetivo

Sacar los tipos de residuo a una tabla propia `tipo_residuo`, con columnas tipadas, FK reales en todas las referencias y una pantalla de administración dedicada. Los UUID se conservan para que ningún dato histórico se rompa.

## Decisiones

1. **Mismos UUID.** La migración copia las filas de `parameters` (tipo `TIPO_RESIDUO`) a `tipo_residuo` conservando el `id`. Todas las columnas `waste_type_id` existentes siguen apuntando al mismo registro.
2. **Columnas tipadas** en `tipo_residuo`: `id`, `organization_id`, `code`, `name`, `description`, `codigo_respel` (nullable), `peligroso` (bool), `ordinario` (bool), `default_measurement_unit_id` (nullable, FK → `parameters` de tipo `UNIDAD_MEDIDA`), `lock_measurement_unit` (bool), `active`, `deleted_at`, `created_at`, `updated_at`. Unicidad `(organization_id, code)` entre no eliminados.
3. **FK reales.** Las 7 columnas pasan a `uuid` (si son `text`) y a FK → `tipo_residuo(id)` con `ON DELETE RESTRICT`. Antes de crear las FK, la migración aborta si hay huérfanos (ids que no existen en `tipo_residuo`) y lista tabla, id y cantidad.
4. **Se elimina el tipo de parámetro `TIPO_RESIDUO`** junto con sus filas en `parameters` y sus definiciones en `parameter_type_attributes`, después de copiar y re-apuntar las FK. El seed deja de crearlo y siembra directamente `tipo_residuo`.
5. **Módulo backend** `apps/api/src/modules/parameters/waste-types` (hexagonal, junto a `disposal-sites`): CRUD, toggle activo y listado. Queda fuera de `bioger-360` y de `route-scheduling` para que ambos contextos puedan leerlo sin violar la regla de dependencias.
6. **Permiso propio** `wasteType: ['create', 'update', 'delete', 'toggleActive']` en `customStatement`. `admin` lo tiene completo, `member` y `comercial` solo lectura (vía `canAny`).
7. **Pantalla `/waste-types`** con formulario en `components/forms/WasteTypeForm.tsx` (patrón CRUD form extraction), enlace en el sidebar (grupo Administración), auditoría `@Audited('WasteType')`.
8. **Entidad compartida** `WasteType` en `@repo/shared` con campos tipados. `isHazardousWasteType`/`isOrdinaryWasteType`/lectura de `codigo_respel` dejan de leer `attributes` y usan los campos.
9. **Catálogo de solicitud.** `WasteRequestCatalogs.wasteType` pasa a ser `WasteType[]` (no `Parameter[]`) y se carga desde `tipo_residuo`. `WASTE_REQUEST_CATALOG_CODES.wasteType` desaparece.
10. **Parámetros** pierden toda lógica especial de residuo (`isWasteTypeFilter`, `isWasteType`, select de unidad por defecto).

## Funciones que dependen de los residuos

Hay que adaptarlas todas:

- **Waste requests**: el catálogo (`waste-request-catalogs.service.ts`), `resolveItems`/`resolveMeasurementUnitId`/`resolveTreatmentId` (`waste-requests.service.ts`), el repositorio, los controladores (público e interno), el wizard web (`WasteDetailStep`, `apply-catalog-defaults`, `useWasteRequestWizard`, validación), `WasteRequestForm`, `WasteRequestEditForm`, el detalle en `waste-requests.tsx` y el portal (`portal/$id.tsx`, `solicitud.$orgSlug.tsx`).
- **Tratamientos**: la relación `TratamientoTipoResiduo`, `assign-treatment-waste-type`, `findByWasteType`, `TreatmentForm`, `treatments.tsx` y `DisposalSiteTreatmentsDialog`.
- **Tarifas**: `Tariff.wasteType` y `assertValidWasteType`. Se reemplazan después por la spec `reorganizacion_tarifas`; aquí solo se re-apunta la FK.
- **Scheduling integration**: los adaptadores `client-waste-types`, `treatment-catalog` y `waste-request-waste-detail`.
- **Route scheduling**: rutas fijas (paradas y residuos), servicios programados y sus resultados/descargas, pesaje (`disposal-trips.service`, `weighing-rules`, `plate-lookup`, ticket PDF, exportación XLSX y repositorio) y el portal del conductor.
- **Disposal sites**: el repositorio y `lib/disposal-sites.ts`.
- **Web scheduling**: `FixedRouteForm`, `FixedRouteCard`, `ScheduledService*Form`, `ScheduleServiceDetailDialog`, `CollectionRecordDialog`, `WeighingEntryForm`/`WeighingExitForm`, `WeighingTab` y `PlateLookupPanel`.
- **AI tools**: `fixed-route-tools`, `tariff-tools`, `treatment-tools`, `waste-request-tools` y cualquier tool de parámetros que liste residuos.
- **Otros**: `audit-log.ts`, `i18n-errors.ts`, seed (`seed.ts`, `seed-data/tipo-residuo.ts`) y los specs existentes que mockean `TIPO_RESIDUO`.

## Fuera de alcance

- Cambiar el modelo de tarifas (spec `reorganizacion_tarifas`).
- Mover unidades de medida u otros catálogos fuera de `parameters`.

## Criterios de aceptación

- `tipo_residuo` existe con los datos migrados y los mismos UUID; `parameters` ya no tiene filas `TIPO_RESIDUO`.
- Toda columna `waste_type_id` es `uuid` con FK a `tipo_residuo`.
- La pantalla `/waste-types` permite crear, editar, activar/desactivar y eliminar residuos según permisos.
- Solicitudes, tratamientos, rutas fijas, servicios programados, pesaje, portal del conductor, portal del cliente y AI siguen funcionando igual que antes con datos existentes.
- `pnpm check-types`, `pnpm lint` y la suite existente de `apps/api` pasan.
