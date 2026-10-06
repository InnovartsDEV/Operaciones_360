# Báscula sin celda de disposición: la celda se deriva del residuo + tratamiento

## Historia de usuario

El tipo de residuo ya trae configurada la celda de disposición donde queda, y el tratamiento que se le da (par residuo + tratamiento en `TratamientoTipoResiduo`, ver `specs/jerarquia_residuo_tratamiento_celda/spec.md`). Es innecesario volver a configurar la celda en la báscula: hoy el usuario debe elegir una celda al crear cada báscula y el pesaje toma de ahí la celda del viaje, duplicando (y potencialmente contradiciendo) la parametrización del residuo.

## Contexto técnico (estado actual)

- `Scale.disposalSiteId` es obligatorio (`schema.prisma`, `packages/shared/src/schemas/scale.ts` con `z.string().min(1)`, `ScaleForm.tsx` bloquea guardar sin celda).
- Pesaje lleno (`DisposalTripsService.registerEntry`): `disposalSiteId: scale.disposalSiteId` fija `DisposalTrip.disposalSiteId` y se audita ese valor.
- Pesaje vacío (`registerExit`): rechaza si la báscula de salida no es del mismo sitio que `trip.disposalSiteId`.
- `DisposalTripEntry` guarda `wasteTypeId` + `treatmentId` pero no la celda.
- UI: `WeighingEntryForm` muestra el sitio desde la báscula seleccionada; `WeighingExitForm` filtra básculas por `trip.disposalSiteId`; `weighing-fields.tsx` agrupa básculas por sitio; `WeighingTab` muestra el sitio del viaje; `scales.tsx` agrupa y cuenta básculas por sitio.
- `disposal-sites.service.ts` avisa "N báscula(s) asociada(s)" al inactivar una celda.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Báscula | Se elimina `disposalSiteId` de `Scale` (campo, columna, schema, formulario, UI) |
| Celda del viaje | Por entrada: cada `DisposalTripEntry` guarda su `disposalSiteId` derivado del par (residuo, tratamiento); `DisposalTrip.disposalSiteId` se elimina |
| Báscula de salida | Cualquier báscula activa; se elimina la validación de "mismo sitio" |
| Par sin celda | El pesaje lleno se rechaza con 400 |
| Datos históricos | Entradas existentes toman la celda de su viaje (backfill) antes de eliminar la columna del viaje |

## Alcance funcional

### 1. Modelo de datos
- `Scale`: se elimina `disposalSiteId`, su relación con `DisposalSite`, el índice y `DisposalSite.scales`.
- `DisposalTripEntry`: gana `disposalSiteId` (FK a `DisposalSite`, restrict). Nullable en BD solo por entradas legacy sin celda; obligatorio en toda escritura nueva.
- `DisposalTrip`: se elimina `disposalSiteId`, su relación e índice, y `DisposalSite.disposalTrips`.
- Migración: copia `disposal_trips.disposal_site_id` a `disposal_trip_entries.disposal_site_id` de sus entradas antes de borrar columnas. Los viajes sin entradas pierden el dato (aún no pesados, no tienen celda).

### 2. Configuración de básculas
- Formulario de báscula sin selector de celda; solo código, nombre, capacidad máxima y estado.
- Pantalla de Básculas: sin agrupación por sitio, sin la métrica "Sitios de disposición", sin columna/dato "Sitio".
- Schemas y entidades compartidas (`Scale`, `createScaleSchema`/update) sin `disposalSiteId`.
- Cualquier báscula existente sigue funcionando; no se requiere reconfigurarlas.

### 3. Pesaje lleno
- La celda de cada entrada se resuelve en backend desde (residuo, tratamiento) del par en `TratamientoTipoResiduo`. El cliente no envía celda.
- Si el par no tiene celda configurada → 400 "El tratamiento no tiene celda de disposición configurada para este residuo. Configúrala en Tratamientos." (indicar residuo y tratamiento en el mensaje).
- La validación existente "el tratamiento debe estar asociado al residuo" se mantiene.
- Un viaje puede mezclar entradas con celdas distintas; es válido.
- Se guarda `disposalSiteId` en cada `DisposalTripEntry`. Auditoría (`disposalTrip.entryRegistered`) registra las celdas por entrada en lugar de `disposalSiteId` del viaje.
- Formulario: el resumen del encabezado ya no muestra "sitio de disposición" tomado de la báscula; al elegir tratamiento en cada residuo se muestra la celda resultante en solo lectura (o "Sin celda parametrizada" como advertencia, bloqueando el envío de esa fila).
- La lista de tratamientos permitidos por residuo expone la celda de cada tratamiento (mismo patrón que el catálogo de solicitudes).

### 4. Pesaje vacío
- Selector de báscula de salida lista todas las básculas activas.
- Se elimina el error "La báscula de salida debe pertenecer al mismo sitio de disposición del ingreso." La validación de peso, capacidad máxima y fechas no cambia.

### 5. Visualización
- Tabla del operador y ficha de detalle: la columna/dato "Sitio" pasa a mostrar la(s) celda(s) distintas de las entradas del viaje (derivado, sin columna en el viaje); "—" si no hay entradas (viaje pendiente de ingreso). En el detalle, cada servicio/residuo muestra además su celda.
- `DisposalTripView` expone `disposalSites` (lista derivada) en lugar de `disposalSiteId`; cada entrada expone su celda.

### 6. Celdas de disposición
- Se elimina el aviso de básculas asociadas al inactivar una celda (`dependentScales`). La protección por tratamientos activos del spec anterior se mantiene.
- Una celda referenciada por entradas de pesaje no se puede eliminar (restrict de FK); el mensaje de error debe ser claro.

## Fuera de alcance
- Integración real con la celda de carga ("Leer báscula" sigue sin disponibilidad).
- Reconfigurar pares residuo + tratamiento sin celda (ya cubierto por el spec de jerarquía).
- Filtros de la tabla de pesaje por celda.
- Recalcular entradas ya registradas.

## Criterios de aceptación
1. Creo y edito una báscula sin elegir celda de disposición.
2. Registro un pesaje lleno sin que la báscula tenga celda; la celda de cada residuo es la del par (residuo, tratamiento) elegido.
3. Si el par no tiene celda, el pesaje se rechaza con mensaje claro y el formulario lo advierte antes de enviar.
4. Un viaje con residuos hacia celdas distintas se registra sin error y cada entrada guarda su celda.
5. En pesaje vacío puedo elegir cualquier báscula activa.
6. Tabla y detalle muestran las celdas derivadas de las entradas.
7. Viajes históricos conservan su celda (en sus entradas) tras la migración.
8. `scales.disposal_site_id` y `disposal_trips.disposal_site_id` ya no existen; `disposal_trip_entries.disposal_site_id` sí.

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/schema.prisma` (+ migración con backfill)
- `packages/shared/src/{schemas,entities}/{scale,disposal-trip}.ts`
- `apps/api/src/modules/parameters/scales/**`
- `apps/api/src/modules/parameters/disposal-sites/application/disposal-sites.service.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/**` (service, repository, port, entity, specs)
- `apps/web/src/components/forms/{ScaleForm,WeighingEntryForm,WeighingExitForm,weighing-fields}.tsx`
- `apps/web/src/components/WeighingTab.tsx`
- `apps/web/src/routes/scales.tsx`

## Pruebas esperadas
- Unit `registerEntry`: celda derivada del par; par sin celda → 400; viaje con celdas distintas; auditoría con celdas por entrada.
- Unit `registerExit`: acepta báscula de cualquier sitio; sin validación de sitio.
- Repository: `registerEntry` persiste `disposalSiteId` por entrada; vistas derivan la lista de celdas.
- Scales service: crear/actualizar sin `disposalSiteId`.
- `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
