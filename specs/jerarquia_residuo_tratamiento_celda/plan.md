# Plan de implementación — Jerarquía Residuo → Tratamiento → Celda

Spec: [`spec.md`](./spec.md)

## Reglas de ejecución

- Cada tarea se delega a un **subagente Sonnet**; Claude audita el código resultante y corrige errores antes de marcarla.
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes).
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas" de la tarea.
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Validación con nest-zod + schemas de `@repo/shared` (nunca class-validator).
- Tras cambiar `packages/shared`: rebuild y, si web no refleja, borrar `apps/web/node_modules/.vite`.

## Decisiones adicionales (plan)

- `GET /api/disposal-sites/:id/treatment-links`: sin permiso extra (igual que `GET /disposal-sites`), solo org activa.
- Se elimina `assignWasteType` de `disposalSite` en el catálogo de permisos.
- `PUT /api/treatments/:id/waste-types` se audita como `@Audited('Treatment')` (el mapeo `TreatmentWasteType → tratamientoTipoResiduo` del interceptor busca por id del vínculo, no del tratamiento).
- Pruebas unitarias nuevas por servicio.

---

## Fase 1 — Datos y contratos compartidos

- [x] **T1. Prisma: celda en el par y borrar `DisposalSiteWasteType`**
  - `apps/api/prisma/schema.prisma`:
    - `TratamientoTipoResiduo`: `disposalSiteId String? @map("disposal_site_id") @db.Uuid`, relación `disposalSite DisposalSite? @relation(fields: [disposalSiteId], references: [id], onDelete: Restrict, onUpdate: Cascade)`, `@@index([disposalSiteId])`.
    - `DisposalSite`: quitar `wasteTypes`, agregar `treatmentWasteTypes TratamientoTipoResiduo[]`.
    - `Parameter`: quitar `disposalSiteWasteTypes`.
    - Eliminar `model DisposalSiteWasteType`.
  - `pnpm --filter api exec prisma migrate dev --name waste_type_treatment_disposal_site` + `prisma generate`.
  - Hecho cuando: migración aplica limpio sobre la BD local.
  - Notas: migración `20261005130000_waste_type_treatment_disposal_site` generada con `prisma migrate diff` (BD en `authmodule-pg`, puerto 25432). `disposal_site_waste_type` tenía 0 filas. Aplicada por el usuario; `migrate status` al día y sin drift.

- [x] **T2. Shared: schemas y entidades**
  - `packages/shared/src/schemas/treatment.ts`: reemplazar `assignTreatmentWasteTypeSchema` por `setTreatmentWasteTypesSchema` → `{ items: [{ wasteTypeId, disposalSiteId }] }`, ambos `min(1)` con mensajes en español, refine de `wasteTypeId` único.
  - `packages/shared/src/entities/treatment.ts`: `TreatmentWithWasteTypeIds` → `TreatmentWithWasteTypes` con `wasteTypes: { wasteTypeId; wasteType: {id,code,name}; disposalSite: {id,code,name} | null }[]`.
  - `packages/shared/src/entities/waste-request.ts`: `WasteTypeCatalog.treatments` → `(Treatment & { disposalSite: {id,name,code} | null })[]`; quitar `disposalSite` top-level.
  - `packages/shared/src/entities/disposal-site.ts` / `schemas/disposal-site.ts`: borrar `DisposalSiteWasteTypeLink`, `wasteTypes?`, `assignDisposalSiteWasteTypeSchema`; agregar `DisposalSiteTreatmentLink = { wasteType: {id,code,name}; treatment: {id,code,name} }`.
  - `packages/shared/src/access-control.ts`: quitar `assignWasteType` de `disposalSite` (statement y `adminPermissions`).
  - Hecho cuando: `pnpm --filter @repo/shared build` OK (los errores de tipos en api/web se esperan y se resuelven en fases siguientes).
  - Notas: tipo de referencia `{id,code,name}` quedó como `CodeNameRef`. Nuevos: `TreatmentWasteTypeLink`, `TreatmentWithWasteTypes`, `TreatmentWithDisposalSite`, `DisposalSiteTreatmentLink`, `setTreatmentWasteTypesSchema`. BD local sin roles/overrides con `disposalSite:assignWasteType`.

## Fase 2 — API Tratamientos y Celdas

- [x] **T3. Treatments: reemplazo total de residuos + celda**
  - Port/repo (`treatments/domain/ports/treatment.repository.port.ts`, `infrastructure/persistence/prisma-treatment.repository.ts`):
    - Quitar `assignWasteType`/`unassignWasteType`; agregar `replaceWasteTypes(treatmentId, items)` en `$transaction` (`deleteMany` de los que salen, `upsert` de los que quedan actualizando `disposalSiteId`).
    - `findAll`: include `wasteTypes { wasteType {id,code,name}, disposalSite {id,code,name} }`; soporte `query.wasteTypeId` → `wasteTypes: { some: { wasteTypeId } }`.
    - `findByWasteType`: devolver cada tratamiento con la celda del par.
  - Service (`treatments/application/treatments.service.ts`): `setWasteTypes(id, orgId, items)` valida tratamiento de la org, residuos del catálogo `wasteType` (reusar lógica de `assertValidWasteType` de `disposal-sites.service.ts`, moverla a un helper compartido si conviene), celdas de la org activas y no borradas.
  - Controller: borrar `POST :id/waste-types` y `DELETE :id/waste-types/:wasteTypeId`; agregar `PUT :id/waste-types` (`treatment:assignWasteType`, `@Audited('Treatment')`); `GET` acepta `?wasteTypeId=`.
  - DTO: borrar `assign-treatment-waste-type.dto.ts`, crear `set-treatment-waste-types.dto.ts` (nest-zod).
  - Asistente IA: `apps/api/src/modules/ai/application/tools/treatment-tools.ts` usa `wasteTypeIds` y las tools assign/unassign → adaptar al reemplazo total con celda (o exponer los pares en la lectura y quitar las tools de escritura).
  - Notas: `setWasteTypes(id, orgId, items): Promise<TreatmentWithWasteTypes>`; repo agrega `findByIdWithWasteTypes`. Celdas validadas con `prisma.disposalSite.count` (org, activa, no borrada). Asistente IA: `listar_tratamientos` expone `tiposResiduo[{tipoResiduo, celda}]`; tools asignar/desasignar eliminadas. Quitado mapeo muerto `TreatmentWasteType` del audit interceptor. Errores tsc en `siesa-clients-sync.service.spec.ts`, `local-cartera-check.adapter.spec.ts`, `planned-route.service.spec.ts` son previos y ajenos.

- [x] **T4. Disposal sites: quitar asignación, agregar vista y bloqueo**
  - Borrar `POST/GET/DELETE :id/waste-types`, métodos de service/port/repo, `WASTE_TYPE_SELECT`, `mapLink` y el include `wasteTypes`.
  - Agregar `GET :id/treatment-links` → pares de `TratamientoTipoResiduo where disposalSiteId` con tratamiento no borrado.
  - `remove` y `setActive(false)`: `ConflictException` si la celda está en un par con tratamiento activo no borrado.
  - Asistente IA: quitar tools assign/unassign de `apps/api/src/modules/ai/application/tools/disposal-site-tools.ts`.
  - Entidad propia del módulo (`domain/entities/disposal-site.entity.ts`) también define `DisposalSiteWasteTypeLink`/`wasteTypes?`: borrar.
  - Notas: `GET :id/treatment-links` sin permiso extra → `DisposalSiteTreatmentLink[]` (tratamientos no borrados). 409 "La celda está asignada a tratamientos activos. Reasígnalos antes de eliminarla o inactivarla." en `remove`, `setActive(false)` y `update` con `active:false`. Módulo ya no importa `ParametersModule`. IA: `detalle_parque_disposicion` devuelve `tratamientos`; `listar_tipos_residuo_parque` → `listar_tratamientos_parque` (solo lectura); tools asignar/desasignar eliminadas.

## Fase 3 — API Solicitudes

- [x] **T5. Derivar celda por (residuo, tratamiento)**
  - `waste-requests.service.ts`:
    - `findCatalogByWasteType`: quitar query a `disposalSiteWasteType`; los tratamientos ya traen su celda.
    - `resolveDisposalSiteId(wasteTypeId, treatmentId, clientValue)`: sin tratamiento → `null`; con tratamiento → `tratamientoTipoResiduo.findUnique({ tratamientoId_wasteTypeId })?.disposalSiteId ?? null`; si `clientValue` ≠ derivado → 400 (mismo mensaje).
    - En el armado de ítems: resolver `treatmentId` antes que la celda y pasarlo.
  - Revisar `public-waste-requests.controller.ts` / client portal: solo consumen el catálogo, verificar que compilen.
  - Hecho cuando: `pnpm --filter api build` y `pnpm --filter api lint` OK.
  - Notas: `resolveDisposalSiteId(wasteTypeId, treatmentId, clientValue)`; `resolveItems` resuelve tratamiento primero (create y update pasan por ahí). API compila (solo errores previos de specs), `nest build` OK, jest waste-request 99/99.

## Fase 4 — Web Tratamientos y Celdas

- [x] **T6. `TreatmentForm` con filas Residuo + Celda**
  - `apps/web/src/components/forms/TreatmentForm.tsx`: reemplazar `ParameterCheckboxList` por filas `[ParameterSelect residuo] [Select celda activa] [quitar]` + "Agregar residuo"; excluir residuos ya usados; submit deshabilitado si alguna fila sin residuo o sin celda.
  - Guardado: `POST/PATCH` tratamiento y luego un `PUT /api/treatments/:id/waste-types`. Si el `PUT` falla tras crear, mostrar error sin cerrar el diálogo.
  - Pares existentes sin celda se cargan con celda vacía (obliga a completarla para guardar).
  - Notas: celdas activas vía `GET /api/disposal-sites` (`disposalSitesQueryKey`). Celda inactiva/borrada/ausente se muestra vacía. `createdId` evita duplicados si el PUT falla tras crear. Auditoría: corregido borrado de celdas si se editaba una fila antes de cargar la lista de celdas (`resolvedRows` espera `sitesQuery.data`; submit deshabilitado mientras carga).

- [x] **T7. Tabla de Tratamientos: trazabilidad y filtro**
  - `apps/web/src/routes/treatments.tsx`: columna "Residuos y celdas" con `Residuo → Celda` (badges); "Sin celda" en estilo advertencia. Filtro por tipo de residuo (`ParameterSelect`) → `?wasteTypeId=`. Tipos a `TreatmentWithWasteTypes`.
  - Otros consumidores de `TreatmentWithWasteTypeIds` a migrar a `TreatmentWithWasteTypes` (`wasteTypes.some(l => l.wasteTypeId === x)`): `components/forms/WeighingEntryForm.tsx`, `components/WeighingTab.tsx`, `routes/waste-requests.tsx`.
  - Notas: columna "Residuos y celdas" (máx. 3 + tooltip "+N más"; "Sin celda" en ámbar). Filtro por residuo con query key `[...treatmentsQueryKey, 'list', { includeInactive, wasteTypeId }]`. Báscula/solicitudes: solo cambio de tipo; ninguna pantalla mostraba celda por residuo. `waste-requests.tsx` mantiene 1 error + 1 warning de lint previos (líneas no tocadas).

- [x] **T8. Celdas: diálogo solo lectura**
  - Borrar `components/forms/SiteWasteTypesDialog.tsx`; crear `components/forms/DisposalSiteTreatmentsDialog.tsx` (lista `Residuo → Tratamiento`, estado vacío).
  - `routes/disposal-sites.tsx`: la acción abre el nuevo diálogo (hoy gateada con `can('disposalSite', 'assignWasteType')`, permiso eliminado → mostrarla siempre); mostrar el 409 de borrar/inactivar con toast.
  - Limpiar `lib/audit-log.ts`, `lib/i18n-errors.ts` y `RoleForm.tsx` de referencias a `disposalSite:assignWasteType` / asignación vieja.
  - Notas: `DisposalSiteTreatmentsDialog` (solo lectura, enlace a Tratamientos si `treatment:read`). Acción siempre visible (icono `Layers`). Se quitó la columna/badges "Tipos de residuo" de la tabla y tarjetas (leían `site.wasteTypes`). Borrar celda ahora muestra el 409 (antes sin `onError`). `audit-log.ts` conserva etiqueta `DisposalSiteWasteType` para filas históricas. Auditoría: `TreatmentForm` ahora invalida también `disposalSitesQueryKey` para refrescar el diálogo.

## Fase 5 — Web Solicitudes y Tarifas

- [x] **T9. Wizard y edición de solicitud**
  - `waste-request-wizard/apply-catalog-defaults.ts`: `disposalSiteId` = celda del tratamiento preferido.
  - `steps/WasteDetailStep.tsx`: al cambiar tratamiento setear `disposalSiteId` = celda del tratamiento elegido (o `null`); el indicador `LandPlot` muestra esa celda.
  - Verificar `WasteRequestEditForm.tsx` y `routes/solicitud.$orgSlug.tsx` (comparten wizard/catálogo).
  - **Riesgo detectado en T5:** solicitudes antiguas tienen `disposalSiteId` derivado del residuo; `WasteRequestEditForm.tsx` lo reenvía y el backend responde 400 si no coincide con el par (o si no hay tratamiento). El web debe enviar siempre la celda derivada del tratamiento (`catalog.treatments[x].disposalSite?.id ?? null`), recalculándola al cargar el formulario de edición, nunca la guardada.
  - Notas: helper `resolveItemDisposalSiteId` + `withDerivedDisposalSites`/`readCachedCatalogs` en `apply-catalog-defaults.ts`. Payload normalizado en `WasteRequestWizard.tsx` (crear + público) y `WasteRequestEditForm.tsx` (editar) leyendo catálogos del caché `['waste-type-catalog', documentNumber, wasteTypeId]`; sin catálogo → `null` (el server deriva). `applyCatalogDefaults` recalcula siempre la celda (corrige celda legacy). Indicador muestra celda del tratamiento o "Sin celda configurada". Web no tiene runner de tests: casos sin test automatizado.

- [x] **T10. Tarifas: celda por residuo + tratamiento**
  - `lib/disposal-sites.ts`: reemplazar `useDisposalSiteByWasteType` por un resolver basado en `GET /api/treatments` (`wasteTypes[].disposalSite` del par residuo+tratamiento).
  - `components/forms/TariffForm.tsx` y `routes/tariffs.tsx`: usar el nuevo resolver; sin tratamiento o sin par → "Sin celda parametrizada para este residuo y tratamiento."
  - Notas: `resolveTreatmentDisposalSite` + `useTreatmentDisposalSiteResolver` en `lib/disposal-sites.ts` (añade `active` desde `/api/disposal-sites` para el sufijo "(inactiva)"). TariffForm usa `[...treatmentsQueryKey, 'list', { includeInactive: false, wasteTypeId: '' }]`; tabla de tarifas `includeInactive: true` (tarifas con tratamiento inactivo ya muestran nombre y celda). Web: tsc 0 errores, `pnpm --filter web build` OK.

## Fase 6 — Pruebas y verificación

- [x] **T11. Unit tests API**
  - `treatments.service.spec.ts`: residuo fuera del catálogo, celda de otra org / inactiva / borrada, residuo duplicado (schema), reemplazo total elimina los que salen.
  - `disposal-sites.service.spec.ts`: borrar / inactivar celda en uso → 409; sin uso → OK.
  - `waste-requests.service` (`resolveDisposalSiteId`): sin tratamiento → null; Aceite+T01 → Celda 04; Aceite+T02 → Celda 02; celda distinta del cliente → 400.
  - Actualizar specs existentes que mockeen `disposalSiteWasteType`.
  - Notas: 4 specs nuevos (`treatments.service`, `prisma-treatment.repository`, `disposal-sites.service`, `waste-requests.service`) con 41 tests; suite API completa 44/44 suites, 521/521 tests. Sin bugs en producción. `waste-requests.service.spec.ts` mockea `lib/role-permissions` (better-auth ESM no parsea en jest), igual que otros specs del módulo.

- [x] **T12. Verificación final**
  - `pnpm build`, `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
  - `grep` sin restos de `disposalSiteWasteType`, `SiteWasteTypesDialog`, `useDisposalSiteByWasteType`, `assignTreatmentWasteTypeSchema`.
  - Checklist manual para el usuario (criterios 1–9 del spec), sin automatización de navegador.
  - Notas: `pnpm build` 3/3 OK; `pnpm check-types` OK; API `pnpm test` 44 suites / 521 tests OK; grep sin restos del código viejo (solo variables locales `wasteTypeIds` y la etiqueta histórica de audit-log). Lint web: 23 errores / 15 avisos, todos en archivos que esta feature no tocó (mapas, `dev-dist`, `user-preferences`, `parameters.tsx`, etc.) salvo `waste-requests.tsx` (1 error + 1 aviso previos, líneas no tocadas). Verificación en navegador (local, superadmin del seed): Tratamientos (columna, filtro, formulario con filas, guardado), Celdas (diálogo solo lectura) y Tarifas (celda automática) OK. Se corrigió desborde horizontal del diálogo de Celdas. NO verificado en pantalla: paso "Detalle del residuo" del asistente de solicitud. BD local modificada: tratamiento `TEST_ACEITE_LUBRICANTE_MINERAL_USADO_Y8_1` ahora tiene su 3 pares con la celda DEMO-RS.
