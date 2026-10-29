# Plan de implementación — Báscula sin celda de disposición

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Cada tarea se delega a un **subagente Sonnet**; Claude audita el código resultante y corrige errores antes de marcarla.
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes).
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas" de la tarea.
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Validación con nest-zod + schemas de `@repo/shared` (nunca class-validator).
- Tras cambiar `packages/shared`: rebuild y, si web no refleja, borrar `apps/web/node_modules/.vite`.
- Migraciones Prisma: generar con `prisma migrate diff` y revisar el SQL a mano (lleva backfill); la aplica el usuario.

## Decisiones adicionales (plan)

- La celda por entrada se resuelve en backend a través del puerto `WasteTreatmentCatalogPort` (`route-scheduling/domain/ports/waste-treatment-catalog.port.ts`): `CatalogTreatment` gana `disposalSite: { id, code, name } | null`. `TreatmentCatalogAdapter` ya tiene el dato (`TreatmentsService.findByWasteType` devuelve `disposalSite` por par), solo lo mapea. `route-scheduling` sigue sin importar código de `bioger-360`.
- `DisposalTripView` pierde `disposalSiteId` y gana `disposalSites: { id, code, name }[]` (distintas, derivadas de las entradas). Cada entrada de la vista expone `disposalSite: { id, code, name } | null`.
- `registerEntry` ya no recibe ni acepta celda del cliente; el schema de entrada del pesaje no cambia.
- Orden de fases: datos/contratos → API → web. La migración (T1) y el shared (T2) rompen compilación hasta cerrar T3–T5; es esperado.

---

## Fase 1 — Datos y contratos compartidos

- [x] **T1. Prisma: celda en la entrada, quitar celda de báscula y viaje**
  - `apps/api/prisma/schema.prisma`:
    - `Scale`: quitar `disposalSiteId`, relación `disposalSite`, `@@index([disposalSiteId])`.
    - `DisposalSite`: quitar `scales` y `disposalTrips`, agregar `disposalTripEntries DisposalTripEntry[]`.
    - `DisposalTrip`: quitar `disposalSiteId`, relación `disposalSite`, `@@index([disposalSiteId])`.
    - `DisposalTripEntry`: `disposalSiteId String? @map("disposal_site_id") @db.Uuid`, relación `disposalSite DisposalSite? @relation(fields: [disposalSiteId], references: [id], onDelete: Restrict, onUpdate: Cascade)`, `@@index([disposalSiteId])`.
  - Migración (SQL revisado a mano), en este orden:
    1. `ALTER TABLE disposal_trip_entries ADD COLUMN disposal_site_id uuid` + FK restrict + índice.
    2. `UPDATE disposal_trip_entries e SET disposal_site_id = t.disposal_site_id FROM disposal_trips t WHERE e.trip_id = t.id`.
    3. Drop de FK, índice y columna en `disposal_trips.disposal_site_id` y `scales.disposal_site_id`.
  - `pnpm --filter api exec prisma generate`.
  - Hecho cuando: migración aplica limpio sobre la BD local; entradas existentes conservan la celda de su viaje; `migrate status` sin drift.
  - Notas: migración `20261006120000_scale_trip_disposal_site_to_entry` generada con `prisma migrate diff` y reordenada a mano (agregar, backfill, borrar). `prisma validate` y `generate` OK. **Pendiente: la aplica el usuario** (`prisma migrate dev`/`deploy`) y luego verifica `migrate status` sin drift.

- [x] **T2. Shared: schemas y entidades**
  - `packages/shared/src/schemas/scale.ts`: quitar `disposalSiteId` de create/update.
  - `packages/shared/src/entities/scale.ts`: quitar `disposalSiteId`.
  - `packages/shared/src/entities/disposal-trip.ts`: en `DisposalTrip` reemplazar `disposalSiteId` por `disposalSites: {id; code; name}[]`; agregar `disposalSite: {id; code; name} | null` a la entrada del viaje; `WeighingCatalogItem` de `suggestedTreatments` gana `disposalSite: {id; code; name} | null` (tipo propio, no cambiar `WeighingCatalogItem` si se usa para orígenes).
  - `packages/shared/src/schemas/disposal-trip.ts`: sin cambios esperados (la celda no la envía el cliente); verificar filtros de lista por `disposalSiteId`.
  - Rebuild de `@repo/shared`.
  - Hecho cuando: `packages/shared` compila; errores de tipos restantes solo en api/web.
  - Notas: reutiliza `CodeNameRef` (de `entities/treatment.ts`). Nuevo tipo `WeighingSuggestedTreatment = { id; name; disposalSite: CodeNameRef | null }`; `WeighingCatalogItem` queda para orígenes. `registerEntrySchema` y el query de lista no tenían celda: sin cambios. Build de shared OK.

---

## Fase 2 — API

- [x] **T3. Scales API sin celda**
  - `apps/api/src/modules/parameters/scales/**`: entidad, DTO/schema, repositorio (`prisma-scale.repository.ts`), servicio (`scales.service.ts`), specs. Quitar `disposalSiteId` de create/update/find/list y de validaciones (ya no se valida que la celda exista).
  - `apps/api/src/modules/parameters/disposal-sites/application/disposal-sites.service.ts`: quitar el conteo `dependentScales` y su `warning` al inactivar.
  - Revisar `disposal-sites.service.spec.ts` y herramientas de IA (`apps/api/src/modules/ai/application/tools/`) por referencias a básculas con sitio.
  - Hecho cuando: crear/actualizar báscula sin `disposalSiteId` funciona; specs de scales y disposal-sites en verde.
  - Notas: `ScalesService` ya no inyecta el repo de sitios (se quitó `assertValidDisposalSite` y el import de `DisposalSitesModule`). `DisposalSitesService.setActive` devuelve el sitio directo (sin `{ site, warning }`) y el controller dejó de enviar `meta.warning`. Nuevo `scales.service.spec.ts` (no existía). `ai/.../scale-tools.ts` sin `parqueId`/`disposalSiteId`. Seeds sin cambios. Pendiente en T9: `disposal-sites.tsx:122` aún lee `meta.warning` (código muerto).

- [x] **T4. Puerto de catálogo con celda**
  - `route-scheduling/domain/ports/waste-treatment-catalog.port.ts`: `CatalogTreatment` → `{ id; name; disposalSite: { id; code; name } | null }`.
  - `bioger-360/scheduling-integration/adapters/treatment-catalog.adapter.ts`: mapear `treatment.disposalSite`.
  - Actualizar mocks del puerto en `disposal-trips.service.spec.ts`.
  - Hecho cuando: compila; `suggestedTreatments` del detalle de pesaje trae la celda de cada tratamiento.
  - Notas: `CatalogTreatment.disposalSite: CodeNameRef | null` (import de `@repo/shared`). Nuevo `treatment-catalog.adapter.spec.ts` (3 pruebas, en verde). Mocks de `disposal-trips.service.spec.ts` ajustados solo para tipos.

- [x] **T5. Disposal trips: celda por entrada**
  - `disposal-trip.entity.ts`, `disposal-trip.repository.port.ts`, `prisma-disposal-trip.repository.ts`:
    - `WeighingScaleRecord` y `findScale` sin `disposalSiteId`.
    - `registerEntry` ya no recibe `disposalSiteId` del viaje ni lo escribe en `DisposalTrip`; cada `DisposalTripEntryToCreate` lleva `disposalSiteId` y se persiste.
    - Mapeo de entidad: `DisposalTrip` sin `disposalSiteId`; entradas con `disposalSiteId`.
    - Filtros de lista (`disposal-trip-list-query.dto.ts` y consultas) que usaran `disposalSiteId`: quitarlos o derivarlos de entradas.
  - `disposal-trips.service.ts`:
    - `resolveEntries`: tomar `disposalSite` del `CatalogTreatment` elegido; si es `null` → `BadRequestException('El tratamiento <t> no tiene celda de disposición configurada para el residuo <r>. Configúrala en Tratamientos.')`.
    - `registerEntry`: quitar `disposalSiteId: scale.disposalSiteId`; auditoría con `entries: [{ wasteTypeId, treatmentId, disposalSiteId }]` en lugar de `disposalSiteId` del viaje.
    - `registerExit`: eliminar la validación de mismo sitio.
    - `toViews`/`buildDetail`: calcular `disposalSites` distintas desde las entradas (resolviendo code/name) y `disposalSite` por entrada; `suggestedTreatments` con celda.
  - Specs (`disposal-trips.service.spec.ts`, `prisma-disposal-trip.repository.spec.ts`, `weighing-form-helpers.spec.ts` si aplica): celda derivada del par; par sin celda → 400; viaje con celdas distintas; salida con báscula de cualquier sitio; auditoría con celdas por entrada; repositorio persiste `disposalSiteId` por entrada.
  - Hecho cuando: `pnpm --filter api test` en verde y `pnpm --filter api build` compila.
  - Notas: nuevo método de puerto `findDisposalSites(organizationId, ids): Record<string, CodeNameRef>` (una sola consulta por lista; no filtra `deletedAt` para que entradas históricas conserven la celda aunque se haya borrado). `toDisposalTripView(trip, clientNames, disposalSites)`. `WeighingScaleRecord` = `{ id, maxCapacity, active }`. Pruebas disposal-trip/weighing: 84 en verde; `nest build` OK. `tsc --noEmit` deja 5 errores preexistentes en specs ajenos (siesa-clients-sync, local-cartera-check, planned-route), archivos sin modificar en este trabajo.

---

## Fase 3 — Web

- [x] **T6. Básculas sin celda en UI**
  - `apps/web/src/components/forms/ScaleForm.tsx`: quitar selector de celda, prop `disposalSites`, validación y `disabled` por `!form.disposalSiteId`.
  - `apps/web/src/routes/scales.tsx`: quitar query de `disposalSites`, agrupación por sitio, métrica "Sitios de disposición", dato/columna "Sitio" (tabla y tarjeta móvil); lista plana.
  - Hecho cuando: `pnpm --filter web check-types` y lint sin errores en esos archivos; crear/editar báscula sin celda.
  - Notas: además se tocó `routes/disposal-sites.tsx` (leía `scale.disposalSiteId`): se quitó la query de básculas, la métrica "Con básculas asignadas", el badge "N básculas" y el texto del diálogo de borrado sobre básculas huérfanas. En `scales.tsx` la pestaña `cards` (vista inalcanzable, toggle comentado) quedó como lista plana.

- [x] **T7. Pesaje lleno y vacío**
  - `weighing-fields.tsx`: el selector de báscula pasa de agrupado por sitio a lista plana de activas (verificar que `WeighingEntryForm` y `WeighingExitForm` lo comparten).
  - `WeighingEntryForm.tsx`: quitar `siteName` del resumen del encabezado; por residuo, al elegir tratamiento mostrar la celda en solo lectura (desde `suggestedTreatments[].disposalSite`); sin celda → advertencia "Sin celda parametrizada" y bloquear el envío de esa fila (mensaje alineado al del API).
  - `WeighingExitForm.tsx`: quitar filtro por `trip.disposalSiteId`; mostrar celda(s) del viaje desde `trip.disposalSites`.
  - Hecho cuando: tipos y lint sin errores; el formulario avisa antes de enviar si el par no tiene celda.
  - Notas: la query `/api/treatments` subió al formulario padre (solo se habilita si hay filas de residuo manual) para calcular `draftCells` y bloquear el envío. Celda de residuos declarados sale de `suggestedTreatments[].disposalSite`; la de residuos manuales, del vínculo en `TreatmentWithWasteTypes.wasteTypes`. Fila sin celda: alerta ámbar "Sin celda parametrizada" + mensaje alineado al API, botón deshabilitado y toast en `handleSubmit`. Props `siteNameById` eliminadas de ambos formularios. `tsc` web sale con 0 errores.

- [x] **T8. Tabla y detalle del viaje**
  - `WeighingTab.tsx`: `siteLabel` pasa a unir los nombres de `trip.disposalSites` (o "—" si vacío); quitar la query de `disposalSites` si ya no se usa.
  - Ficha de detalle (`WeighingTab`/componente de detalle): celda por servicio/residuo desde la entrada.
  - Hecho cuando: tipos y lint sin errores; tabla y detalle muestran celdas derivadas.
  - Notas: el detalle ("Ver detalle") vive en `WeighingTab.tsx`, sin componente aparte. `siteLabel` une `trip.disposalSites` o "—"; el resumen del detalle pasó a "Celda(s) de disposición" y cada servicio/residuo muestra "Celda de disposición: nombre · código" o "—".

---

## Fase 4 — Cierre

- [x] **T9. Verificación y limpieza**
  - Grep de residuos: `disposalSiteId` en contextos de `scale`/`Scale`/`trip.disposalSiteId`, `dependentScales`, "mismo sitio de disposición".
  - `apps/web/src/routes/disposal-sites.tsx`: quitar el manejo de `meta.warning` tras `setActive` (el API ya no lo envía).
  - Actualizar `specs/ingreso_a_bascula.spec.md`: UC-01 (el sitio ya no se toma de la báscula; celda por residuo; error por par sin celda) y UC-02 (sin validación de mismo sitio, quitar "del mismo sitio" de precondición y validaciones).
  - Actualizar `CLAUDE.md` si algo cita báscula ↔ sitio (la sección de datos menciona `Scale` "belongs to a `DisposalSite`").
  - `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
  - Hecho cuando: los tres comandos pasan y el grep no encuentra referencias muertas.
  - Notas: el grep halló un residuo real que `tsc` no ve (select `as const`): `driver-portal.service.ts` seleccionaba `DisposalTrip.disposalSiteId` y habría fallado en ejecución; ahora lee las celdas distintas desde `entries` (spec actualizado). `disposal-sites.tsx`: `toggleActive` usa `apiClient.patch` sin `meta.warning`. `ingreso_a_bascula.spec.md` (UC-01/UC-02) y `CLAUDE.md` actualizados. Resultados: `@repo/shared build` OK; `api test` 46 suites / 540 pruebas en verde; `api build` OK; `web tsc` OK. `tsc` api: 5 errores preexistentes en specs ajenos. `pnpm lint` falla en api (27 errores) y web (23 errores) solo en archivos que este trabajo no tocó (Auth.ts, nodemailer-mail.adapter.ts, mapas, parameters.tsx, waste-requests.tsx, etc.), sin hallazgos en archivos de báscula/pesaje/celdas. `eslint --fix` reescribió 2 archivos ajenos (public-quotes) y se revirtieron.
