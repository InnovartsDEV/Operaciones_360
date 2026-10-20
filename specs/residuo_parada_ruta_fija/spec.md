# Tipo de residuo por parada de ruta fija

## Historia de usuario

En una ruta fija (`FixedRouteForm`) cada parada es un cliente, pero no se indica qué residuo se recoge. Los servicios que la ruta genera en la programación semanal quedan sin tipo de residuo: no se ven en la programación ni en el detalle, no llegan precargados al conductor y no aparecen en el correo. El servicio puntual (adicional) ya resuelve esto desde `specs/residuo_servicio_puntual/`. Se necesita que la ruta fija se comporte igual: al agregar un cliente como parada se muestran los tipos de residuo de sus tarifas vigentes, ya marcados, y ese dato viaja con cada servicio generado. Si el cliente no tiene tarifa con tipo de residuo (caso poco común), igual se puede escoger uno del catálogo.

## Contexto técnico (estado actual)

- `apps/web/src/features/scheduling/components/FixedRouteForm.tsx`: por parada guarda `clientId`, `address`, `lat`, `lng`. Sin tipo de residuo.
- `apps/api/prisma/schema.prisma`: `FixedRouteStop` (`fixed_route_stops`) sin tipos de residuo. `ScheduledServiceWasteType` (`scheduled_service_waste_types`) ya existe y la usan los servicios `AD_HOC`.
- `packages/shared/src/schemas/fixed-route.ts`: `fixedRouteStopSchema` sin tipos de residuo. Entidad `FixedRouteStop` en `packages/shared/src/entities/fixed-route.ts`.
- Materialización: `ScheduleServicesService.ensureMaterialized` → `routeSchedule.materializeForDate` → `PrismaScheduledServiceRepository.upsert` crea el servicio `FIXED_ROUTE` **sin** tipos (`prisma-scheduled-service.repository.ts`, método `upsert`). Los servicios se materializan al consultar la semana.
- Edición de un servicio de ruta fija: `ScheduledServicesService.update` rechaza `wasteTypeIds` con `SCHEDULED_SERVICE_FIXED_ROUTE_NO_WASTE_TYPES_MESSAGE` ("Los servicios de ruta fija no admiten tipos de residuo."). `ScheduledServiceEditForm` oculta el selector en ruta fija.
- Residuos habilitados por cliente: `CLIENT_WASTE_TYPES_PORT` + `ClientWasteTypesAdapter` (tarifas vigentes en la fecha; tarifa sin `wasteTypeId` habilita todo el catálogo; excluye ordinarios si el cliente no es domiciliario). Expuesto en `GET /api/scheduled-services/client-waste-types?clientId&serviceDate` y en el hook `useClientWasteTypes`.
- Validación en conductor y báscula (`specs/validacion_residuo_cliente/`): `findWasteEligibilityError` (`route-scheduling/domain/waste-eligibility.ts`) rechaza todo residuo fuera del catálogo del cliente. Se usa en `driver-portal.service.ts` (`assertClientWasteTypes`), en `ScheduledServicesService.recordResult` y en `DisposalTripsService.registerEntry`.
- Visualización ya existente para servicios con tipos: `WasteTypeChips`, tabla de `/route-schedule`, `ScheduleServiceDetailDialog`, precarga en `ScheduledServiceResultForm` / `CollectionRecordDialog`, línea "Residuo(s)" en el correo de asignación.
- Antecedentes: `residuo_servicio_puntual` y `validacion_residuo_cliente` dejaron fuera de alcance los residuos por parada de ruta fija. Esta spec los incorpora.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Comportamiento base | Igual al servicio puntual: selector múltiple por parada con los tipos de las tarifas vigentes del cliente |
| Precarga | Al agregar un cliente como parada se marcan **todos** sus tipos de tarifa vigentes; el usuario puede quitar |
| Cliente sin tipos por tarifa | Se ofrece el catálogo completo de tipos activos de la organización (sin ordinarios si el cliente no es domiciliario), con aviso "El cliente no tiene tarifas con tipo de residuo vigentes"; no bloquea |
| Conductor y báscula | En servicios de ruta fija, los tipos planeados de la parada cuentan como habilitados, además de los de tarifa |

## Decisiones adicionales (a validar si no convienen)

### Datos
- Nueva tabla `fixed_route_stop_waste_types` (`FixedRouteStopWasteType`: `fixedRouteStopId` + `wasteTypeId`, único por par, `organizationId` para scoping, borrado en cascada con la parada). Mismo patrón que `ScheduledServiceWasteType`.
- Paradas existentes: quedan sin tipos (sin backfill). Se pueden completar editando la ruta.

### Obligatoriedad
- Igual que el puntual: cada parada debe tener **mínimo un tipo** al crear o editar la ruta. Como siempre hay opciones (tarifa o catálogo), nunca bloquea por falta de opciones.
- Una ruta existente con paradas sin tipos sigue funcionando y generando servicios (sin tipos) hasta que se edite; al editarla, el formulario exige completar los tipos de cada parada.

### Fecha de vigencia de tarifas en el formulario
- La ruta no tiene una fecha de servicio única. El formulario consulta los tipos con la fecha de inicio de la ruta si es futura; si no hay fecha de inicio o ya pasó, con la fecha de hoy (Bogotá).
- Cambiar la fecha de inicio recarga las opciones; las selecciones que salieron de tarifa y ya no son válidas se conservan solo si siguen estando en el catálogo completo (regla de "planeados habilitados"); no se borran en silencio.

### Opciones del selector
- Con tipos por tarifa: solo esos (igual al puntual), todos marcados al agregar la parada.
- Sin tipos por tarifa: catálogo completo de tipos activos (`TIPO_RESIDUO`) de la organización, menos ordinarios si el cliente no es domiciliario; ninguno marcado; aviso visible.
- Endpoint nuevo para las opciones de la parada: `GET /api/fixed-routes/client-waste-types?clientId&date` (permiso `fixedRoute:read`) devuelve `{ source: 'TARIFA' | 'CATALOGO', items }`. Si hay tipos por tarifa responde `TARIFA` con ellos; si no, `CATALOGO` con el catálogo filtrado. El endpoint del puntual (`/api/scheduled-services/client-waste-types`) no cambia. (Se eligió un endpoint aparte en vez de un parámetro `fallback` para no cambiar la forma de respuesta del existente.)
- El selector reutiliza `WasteTypeMultiSelect` (código, nombre, badges RESPEL/Ordinario).

### Validación en servidor al guardar la ruta
- Cada `wasteTypeId` debe existir en la organización, ser de tipo `TIPO_RESIDUO`, estar activo y, si el cliente no es domiciliario, no ser ordinario. Sin duplicados por parada. Error 400 con mensaje claro.
- No se exige que el tipo esté en tarifa (por la regla de cliente sin tarifa). Si el cliente **sí** tiene tipos por tarifa, se exige que los elegidos estén entre ellos (igual al puntual).

### Servicios generados
- `upsert` de materialización copia los tipos de la parada a `ScheduledServiceWasteType` del servicio nuevo.
- Al editar la ruta, los servicios ya materializados de esa parada con fecha de hoy en adelante y en estado editable (`PROGRAMADO`, sin resultado) reemplazan sus tipos por los nuevos de la parada. Los servicios en curso, con resultado o pasados no cambian.
- Servicios de ruta fija reprogramados (`reprogramar_fecha_ruta_fija`) conservan los tipos del servicio de origen.
- Cambiar solo los tipos no es cambio operativo: no dispara correo de modificación.

### Edición de un servicio de ruta fija suelto
- Los tipos de un servicio de ruta fija no se editan desde "Editar servicio" (se mantiene el bloqueo y el mensaje); se cambian desde la ruta fija. `ScheduledServiceEditForm` los muestra como chips de solo lectura con la nota "Se definen en la ruta fija".

### Conductor y báscula
- `findWasteEligibilityError` recibe un conjunto extra de tipos habilitados: para servicios `FIXED_ROUTE`, los tipos planeados del servicio. Un tipo es válido si está en la tarifa **o** en los planeados. La regla de ordinarios para cliente no domiciliario se mantiene siempre.
- Aplica en registro del conductor (portal y "Registrar resultado"), en el selector del conductor (`GET /api/driver-portal/services/:id/waste-types` une tarifa + planeados) y en báscula (entradas de un servicio de ruta fija). Un cliente elegido manualmente en planta, sin servicio, sigue con la regla actual.

### Visualización
- `FixedRouteForm`: selector por parada debajo de "Dirección".
- `FixedRouteCard`: chips con los tipos de la ruta (unión de sus paradas) y aviso "N paradas sin residuo" si alguna no tiene. La tarjeta no lista paradas individuales.
- Asistente IA (`fixed-route-tools.ts`): `crear_ruta_fija` / `actualizar_ruta_fija` aceptan `tiposResiduoIds` opcional por parada; si se omite, se conservan los de la parada o se usan los de tarifa del cliente.
- Programación, detalle, precarga del conductor y correo: sin cambios de UI; se alimentan solos al tener tipos el servicio.

## Alcance funcional

### 1. Datos y contrato compartido
- Modelo `FixedRouteStopWasteType` + migración.
- `@repo/shared`: `wasteTypeIds: string[]` (mínimo 1, sin duplicados) en `fixedRouteStopSchema`; `wasteTypes: { id, name }[]` en la entidad `FixedRouteStop`; tipo de respuesta `{ source, items }` para opciones con respaldo; mensajes de validación nuevos.

### 2. API
- Repositorio de rutas fijas: persistir/leer tipos por parada (reemplazo completo al editar).
- Servicio de rutas fijas: validar tipos al crear/editar.
- Sincronizar tipos en servicios futuros editables al editar la ruta.
- Materialización: copiar tipos de la parada.
- Endpoint de opciones con `fallback=catalog`.
- `findWasteEligibilityError` con planeados para ruta fija: conductor, resultado administrativo, báscula, selector del conductor.

### 3. UI
- `FixedRouteForm`: selector por parada, precarga de todos los tipos de tarifa, catálogo con aviso cuando no hay tarifa, obligatorio para guardar.
- `FixedRouteCard`: chips por parada.
- `ScheduledServiceEditForm`: chips de solo lectura en ruta fija.
- Hook `useClientWasteTypeOptions(clientId, date)` (o variante de `useClientWasteTypes`) + query key.

## Fuera de alcance
- Cantidad o carga estimada por tipo en la parada.
- Backfill de paradas o servicios existentes.
- Editar tipos de un único servicio de ruta fija sin tocar la ruta.
- Cambiar la regla de catálogo del servicio puntual (sigue bloqueando sin tarifa).
- Cambios en tarifas, tratamientos o celdas.

## Criterios de aceptación
1. Al agregar un cliente con tarifas vigentes como parada, el selector muestra solo sus tipos de tarifa y todos quedan marcados.
2. Al agregar un cliente sin tipos por tarifa, el selector muestra el catálogo completo (sin ordinarios si no es domiciliario), sin marcar, con el aviso de "sin tarifa".
3. No se puede guardar la ruta si alguna parada no tiene al menos un tipo; el API responde 400 si llega vacío o duplicado.
4. El API rechaza un tipo fuera de la tarifa cuando el cliente sí tiene tipos por tarifa, un ordinario para cliente no domiciliario y un tipo inexistente o de otra organización.
5. Al editar una ruta se ven los tipos guardados de cada parada; las paradas antiguas sin tipos piden completarlos.
6. Los servicios generados por la ruta muestran sus tipos en `/route-schedule` y en el detalle.
7. Cambiar los tipos de una parada actualiza los servicios de hoy en adelante en estado `PROGRAMADO` sin resultado, no los demás, y no envía correo.
8. El conductor ve los tipos precargados al registrar la recolección y puede registrar un tipo planeado aunque el cliente no tenga tarifa para él.
9. La báscula acepta, para un servicio de ruta fija, los tipos planeados aunque no estén en tarifa.
10. "Editar servicio" de un servicio de ruta fija muestra los tipos en solo lectura y el API sigue rechazando `wasteTypeIds`.
11. La tarjeta de la ruta fija muestra los tipos de sus paradas y avisa si alguna parada no tiene.
12. El servicio puntual sigue igual (sin catálogo de respaldo).

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/schema.prisma` + nueva migración
- `packages/shared/src/schemas/fixed-route.ts`, `packages/shared/src/entities/fixed-route.ts`, `packages/shared/src/lib/scheduled-service-messages.ts`, esquemas de programación
- `apps/api/src/modules/route-scheduling/fixed-routes/` (servicio, repositorio de rutas, `prisma-scheduled-service.repository.ts`, `route-schedule.service.ts`)
- `apps/api/src/modules/route-scheduling/domain/waste-eligibility.ts`, `domain/ports/client-waste-types.port.ts`, `bioger-360/scheduling-integration/adapters/client-waste-types.adapter.ts`
- `apps/api/src/modules/route-scheduling/scheduled-services/` (controller, DTO de consulta, service)
- `apps/api/src/modules/route-scheduling/driver-portal/application/driver-portal.service.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/application/disposal-trips.service.ts`
- `apps/web/src/features/scheduling/components/FixedRouteForm.tsx`, `FixedRouteCard.tsx`, `ScheduledServiceEditForm.tsx`, `api/hooks.ts`, `api/query-keys.ts`

## Pruebas
- Verificación final: `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test` (suite existente, sin pruebas unitarias nuevas).
- Revisión manual del usuario con los criterios 1–12.
