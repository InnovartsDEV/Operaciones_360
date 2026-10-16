# Validación del residuo contra el cliente y el servicio contratado

## Historia de usuario

Objetivo: impedir que se registren residuos que no correspondan al cliente o al servicio contratado, y evitar que la clasificación del residuo dependa solo de la elección manual del operario de báscula.

- Validar los tipos de residuo habilitados para cada cliente.
- Aplicar la restricción de residuos **ordinarios** a los clientes que no tienen habilitada la condición **domiciliario**.
- Diferenciar residuos con nombres similares pero clasificación o tarifa distinta.
- Consultar la parametrización de tratamientos y tarifas antes de registrar el pesaje.
- En servicios sin solicitud previa, identificar el residuo en planta mediante un flujo controlado (el flujo de ingreso en planta está en `specs/consulta_placa_bascula/`; usa el catálogo de este spec).

Puntos de validación: paradas de ruta fija, servicio puntual, registro de recolección del conductor y báscula.

## Contexto técnico (estado actual)

- **Tipo de residuo** = `Parameter` del tipo de sistema `TIPO_RESIDUO` (global, `organizationId: null`). Atributos definidos en `apps/api/prisma/seed.ts`: `codigo_respel` (STRING), `tipo_residuo` (STRING, vacío en todos los datos semilla), `peligroso` (BOOLEAN). `isHazardousWasteType` en `packages/shared/src/entities/disposal-trip.ts`. El seed solo agrega atributos faltantes, no borra.
- **Cliente**: `Client.domiciliary Boolean @default(false)` existe (checkbox "Domiciliario" en `ClientForm.tsx`) y hoy no se usa en ninguna regla.
- **Residuos habilitados por cliente**: `CLIENT_WASTE_TYPES_PORT` (`route-scheduling/domain/ports/client-waste-types.port.ts`) + `ClientWasteTypesAdapter` (`bioger-360/scheduling-integration/`): tipos de las `ClientTariff` vigentes en la fecha (`validFrom/validUntil`) cuya `Tariff` está `ACTIVA`, no eliminada, no vencida y con `wasteTypeId`. Devuelve solo `{ id, name }`. Lo usa solo el servicio puntual nativo (`ScheduledServicesService.validateWasteTypes`).
- **Tarifa**: `Tariff` (`wasteTypeId?`, `tratamientoId?`, `value`) y `ClientTariff.negotiatedValue`.
- **Tratamientos por residuo**: `TratamientoTipoResiduo` (tratamiento + residuo + celda). `WASTE_TREATMENT_CATALOG_PORT` devuelve tratamientos por residuo.
- **Ruta fija**: `FixedRouteStop` no tiene residuos. `ScheduledServicesService.update` rechaza `wasteTypeIds` en ruta fija ("no admiten tipos de residuo"). `materializeForDate` no copia residuos.
- **Conductor**: `driver-portal.service.ts` → `recordCollection` valida solo que el residuo exista en la organización (`assertValidWasteTypes`). `ScheduledServicesService.recordResult` (administración) igual.
- **Báscula**: `DisposalTripsService.registerEntry` exige cubrir los residuos declarados por el conductor; si el conductor no declaró, el operador elige **cualquier** residuo y **cualquier** tratamiento de la organización (`WeighingEntryForm.tsx` usa `GET /api/treatments`). Valida tratamiento ↔ residuo ↔ celda, no contra el cliente. `DisposalTripEntry` no guarda tarifa.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Atributo ordinario | Nuevo atributo BOOLEAN `ordinario` en `TIPO_RESIDUO`; se elimina el atributo `tipo_residuo` |
| Regla ordinarios | Cliente con `domiciliary = false` **nunca** puede programar, registrar ni pesar un residuo `ordinario` (bloqueo sin excepción) |
| Residuos habilitados | Los de las tarifas vigentes del cliente (misma regla del servicio puntual) |
| Puntos de validación | Paradas de ruta fija, servicio puntual, registro del conductor, báscula |

## Decisiones adicionales (a validar si no convienen)

### Catálogo único de residuos habilitados
- Se reemplaza `CLIENT_WASTE_TYPES_PORT` por `CLIENT_WASTE_CATALOG_PORT` con `findAllowedWaste(organizationId, { clientId, serviceDate, externalRequestId? })` que devuelve **opciones**:
  `{ wasteTypeId, wasteTypeCode, wasteTypeName, hazardous, ordinary, tariffId, tariffName, tariffValue, treatments: [{ id, name, disposalSite }] }`.
- **Una opción por tarifa vigente** (no por nombre de residuo): dos tarifas del mismo residuo con distinto tratamiento o valor son dos opciones. Así se diferencian residuos similares.
- `tariffValue` = `ClientTariff.negotiatedValue ?? Tariff.value`.
- Tratamientos de la opción: si la tarifa tiene `tratamientoId`, solo ese (si está vinculado al residuo); si no, todos los tratamientos vinculados al residuo en `TratamientoTipoResiduo`. Tratamientos sin celda se devuelven con `disposalSite: null` (la báscula ya bloquea "Sin celda parametrizada").
- **Filtro ordinario**: si `Client.domiciliary = false`, se excluyen las opciones cuyo residuo tiene `ordinario = true`.
- **Servicio de solicitud de residuos** (`externalRequestId` de una `WasteRequest`): opciones = ítems de la solicitud (residuo, tratamiento y tarifa del ítem), con el mismo filtro ordinario. No se recalcula contra tarifas (ya fue cotizada).
- **Cliente inexistente o sin tarifas vigentes**: lista vacía. Los consumidores muestran "El cliente no tiene residuos habilitados (tarifas vigentes). Configura sus tarifas." y bloquean.
- **Validador de dominio** en `route-scheduling` (`WasteEligibility`): dado el catálogo, valida `wasteTypeId` (y opcionalmente `treatmentId`/`tariffId`) y produce mensajes uniformes:
  - no habilitado: "El residuo {código} {nombre} no está habilitado para el cliente {cliente} en la fecha del servicio."
  - ordinario: "El cliente {cliente} no es domiciliario: no puede entregar residuos ordinarios ({nombre})."
  - tratamiento: "El tratamiento {tratamiento} no está permitido para {residuo} según la tarifa del cliente."

### Atributo `ordinario`
- Migración de datos: en el tipo de sistema `TIPO_RESIDUO` borra la definición `tipo_residuo`, crea `ordinario` (BOOLEAN, opcional, `displayOrder` 1, etiqueta "Residuo ordinario") y quita la clave `tipo_residuo` del JSON `attributes` de todos los parámetros de ese tipo.
- `seed.ts` y `seed-data/tipo-residuo.ts` se actualizan (sin `tipo_residuo`; `ordinario: false` por defecto). Los valores reales se marcan en Parámetros.
- `@repo/shared`: `ORDINARY_PARAMETER_ATTRIBUTE = 'ordinario'` + `isOrdinaryWasteType(attributes)`.
- Un residuo puede ser `ordinario` y `peligroso` a la vez solo si el usuario lo marca así; no se valida exclusividad.

### Puntos de validación
- **Paradas de ruta fija**: nueva tabla `fixed_route_stop_waste_types` (`fixedRouteStopId` + `wasteTypeId`, únicos por par). Al crear/editar una ruta, **cada parada debe tener al menos un residuo**, validado contra el catálogo del cliente en la fecha `max(hoy, startDate)`. Paradas existentes sin residuos se aceptan en lectura; al editar la ruta se exige completarlas.
- **Materialización**: `materializeForDate` copia los residuos de la parada a `ScheduledServiceWasteType` del servicio creado (solo al crear, no sobrescribe servicios existentes). En "Editar servicio" los residuos de ruta fija quedan **bloqueados** (vienen de la parada); se reemplaza el 400 actual por "Los residuos de ruta fija se configuran en la ruta".
- **Servicio puntual nativo**: mismo flujo actual, ahora con el catálogo (incluye filtro ordinario). El selector muestra código, nombre, badges (RESPEL/Ordinario) y tarifa.
- **Registro del conductor** (portal y "Registrar resultado" de administración): cada descarga debe estar en el catálogo del servicio (cliente + fecha del servicio, o ítems de la solicitud). Si el servicio no tiene cliente, no se valida contra cliente (la báscula lo valida al elegir cliente). El selector del conductor muestra solo opciones habilitadas, precargadas con los residuos planeados.
- **Báscula (pesaje lleno)**: cada entrada debe corresponder a una **opción** del catálogo del cliente de la entrada (cliente del servicio o el elegido por el operador): residuo habilitado, tratamiento permitido por la tarifa y tarifa seleccionada. El selector del operador reemplaza "residuo + tratamiento libres" por "opción habilitada" y luego tratamiento entre los de la opción (preseleccionado si es uno).
- **Tarifa en la entrada**: `DisposalTripEntry.tariffId` (nullable para históricos, obligatorio en escrituras nuevas cuando la opción tiene tarifa). Se incluye en el detalle del viaje y en el Excel de báscula (columna `tarifa` al final).
- **Residuo declarado por el conductor que ya no es válido** (p. ej. tarifa vencida entre recolección y pesaje): la báscula bloquea esa entrada con el mensaje de no habilitado; la corrección se hace con "Editar resultado" en la programación (fuera del formulario de báscula).

### Endpoints de consulta
- `GET /api/scheduled-services/client-waste-catalog?clientId&serviceDate` (reemplaza `client-waste-types`; mismo permiso).
- `GET /api/driver-portal/services/:id/waste-options` (conductor dueño del servicio).
- Detalle de viaje de báscula: cada servicio trae `wasteOptions`; `GET /api/weighing/client-waste-options?clientId&serviceDate` para cliente elegido en planta.

## Alcance funcional

### 1. Datos
- Migración: atributo `ordinario` / borrado de `tipo_residuo` (definición y JSON), tabla `fixed_route_stop_waste_types`, `disposal_trip_entries.tariff_id`.
- Seed actualizado.

### 2. Contrato compartido
- `isOrdinaryWasteType`, tipo `ClientWasteOption`, `wasteTypeIds` en `fixedRouteStopSchema` (mín. 1), `tariffId` en la entrada de pesaje, `wasteOptions` en el detalle de viaje.

### 3. API
- Puerto `CLIENT_WASTE_CATALOG_PORT` + adaptador (tarifas, tratamientos, domiciliario, ítems de solicitud).
- Validador `WasteEligibility` y su uso en: rutas fijas (guardar), `materializeForDate` (copiar), servicio puntual (crear/editar), `recordCollection` y `recordResult`, `registerEntry` de báscula.
- Endpoints de consulta.
- Export Excel: columna `tarifa`.

### 4. UI
- Componente selector de opción de residuo (código, nombre, badges RESPEL/Ordinario, tarifa y valor) reutilizado en: `FixedRouteForm` (por parada), `ScheduledServiceForm`/`ScheduledServiceEditForm`, `ScheduledServiceResultForm`, `CollectionRecordDialog`, `WeighingEntryForm`.
- Parámetros: el atributo `ordinario` aparece automáticamente (formulario dinámico de atributos).

## Fuera de alcance
- Aplicar la regla de ordinarios en la creación de solicitudes de residuos (wizard/portal público).
- Excepciones o autorizaciones para cliente no domiciliario.
- Recalcular servicios ya materializados o resultados ya registrados.
- Facturación con la tarifa guardada en la entrada.
- Clasificación automática por peso o fotos.

## Criterios de aceptación
1. En Parámetros, el tipo de residuo muestra "Residuo ordinario" y ya no "Tipo de residuo".
2. Un cliente no domiciliario no ve residuos ordinarios en ningún selector y el API rechaza con el mensaje de ordinario en paradas, puntual, registro del conductor y báscula.
3. Un cliente domiciliario sí puede usar residuos ordinarios de sus tarifas.
4. Los selectores muestran solo residuos de tarifas vigentes del cliente; un residuo fuera de ellas se rechaza en el API.
5. Dos residuos de nombre parecido o el mismo residuo con dos tarifas aparecen como opciones distintas, con código, clasificación y tarifa visibles.
6. Una ruta fija no se puede guardar con una parada sin residuos o con residuos no habilitados para su cliente.
7. Los servicios materializados de ruta fija llegan con los residuos de la parada y el conductor los ve precargados.
8. En báscula, el operador solo puede elegir opciones habilitadas del cliente y tratamientos permitidos por la tarifa; la entrada guarda la tarifa.
9. Un servicio de solicitud de residuos solo admite los residuos de sus ítems.
10. Un cliente sin tarifas vigentes muestra el aviso y bloquea el registro.

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma`, migración, `apps/api/prisma/seed.ts`, `apps/api/prisma/seed-data/tipo-residuo.ts`
- `packages/shared/src/entities/disposal-trip.ts`, `schemas/fixed-route.ts`, `schemas/scheduling.ts`, esquemas de pesaje
- `apps/api/src/modules/route-scheduling/domain/ports/client-waste-types.port.ts` (reemplazo)
- `apps/api/src/modules/bioger-360/scheduling-integration/adapters/client-waste-types.adapter.ts` (reemplazo + spec)
- `apps/api/src/modules/route-scheduling/` (`fixed-routes`, `scheduled-services`, `driver-portal`, `disposal-trips` incl. export)
- `apps/web/src/features/scheduling/components/` (`FixedRouteForm`, `ScheduledServiceForm`, `ScheduledServiceEditForm`, `ScheduledServiceResultForm`), `apps/web/src/components/driver-portal/CollectionRecordDialog.tsx`, `apps/web/src/components/forms/WeighingEntryForm.tsx`

## Pruebas esperadas
- Unit: adaptador (tarifas vigentes, tratamiento por tarifa, filtro ordinario, ítems de solicitud, cliente sin tarifas), validador (tres mensajes), cada punto de validación, materialización copia residuos, export con tarifa.
- `pnpm check-types`, lint web/api, `pnpm --filter api test`.
- Revisión manual del usuario.
