# Jerarquía integrada: Tipo de residuo → Tratamiento → Celda de disposición

## Historia de usuario

Hoy el usuario configura los tipos de residuo de forma manual y repetida: los asocia a tratamientos en una pantalla y a celdas de disposición en otra, aunque funcionalmente es una sola jerarquía:

Tipo de residuo → uno o varios tratamientos → una celda de disposición por tratamiento

Esto aumenta tiempo de parametrización, datos ingresados a mano, riesgo de inconsistencias y dificulta saber dónde termina dispuesto un residuo.

Ejemplo esperado:

- Aceite lubricante usado → T01 Aprovechamiento RCD → Celda 04 Alquilado
- Aceite lubricante usado → T02 Celda especial → Celda 02 Celda de seguridad

## Contexto técnico (estado actual)

- Tipo de residuo = `Parameter` del catálogo `wasteType` (pantalla Parámetros).
- Tratamiento ↔ Residuo: tabla M:N `TratamientoTipoResiduo`, editada en `TreatmentForm.tsx` (checkbox list).
- Celda ↔ Residuo: tabla `DisposalSiteWasteType` con `wasteTypeId @unique` → **una sola celda por residuo**. Editada en `SiteWasteTypesDialog.tsx` (pantalla Celdas).
- Solicitudes: `findCatalogByWasteType` y `resolveDisposalSiteId` (`waste-requests.service.ts`) derivan la celda solo del residuo, ignorando el tratamiento.
- Tarifas: `TariffForm.tsx` / `tariffs.tsx` muestran la celda vía `useDisposalSiteByWasteType` (residuo → celda), según `specs/Tarifas_celdas_de_disposicion.spec.md`.

El modelo actual **no puede** representar el ejemplo de la historia (dos celdas distintas para el mismo residuo).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Dueño de la celda | El par residuo + tratamiento (la celda vive en `TratamientoTipoResiduo`) |
| Dónde se configura | Formulario de Tratamientos: filas `Tipo de residuo + Celda` |
| Celda por fila | Obligatoria |
| Asignaciones viejas | Se eliminan la checkbox list de `TreatmentForm` y `SiteWasteTypesDialog` |
| Migración de datos | Ninguna; los pares existentes quedan sin celda y se reconfiguran |
| `DisposalSiteWasteType` | Se elimina tabla, endpoints, schemas compartidos y UI |
| Solicitud | Tratamiento sigue opcional; celda = la del par elegido; sin tratamiento → sin celda |
| Trazabilidad (solo lectura) | Tabla de Tratamientos (pares por fila + filtro por residuo) y diálogo en Celdas |
| Tarifas | La celda mostrada se deriva de residuo + tratamiento de la tarifa |

## Alcance funcional

### 1. Modelo de datos
- `TratamientoTipoResiduo` gana `disposalSiteId` (FK a `DisposalSite`, restrict). Nullable en BD solo por los registros existentes sin migrar; obligatorio en toda escritura nueva (validación API).
- Se elimina `DisposalSiteWasteType` y sus relaciones en `DisposalSite` y `Parameter`.

### 2. Configuración en Tratamientos
- El formulario de tratamiento reemplaza "Tipos de residuo aplicables" por una lista de filas: selector de tipo de residuo, selector de celda (solo activas), botón quitar, botón "Agregar residuo".
- Un residuo no puede repetirse dentro del mismo tratamiento.
- No se puede guardar si alguna fila no tiene celda.
- Guardado en una sola operación de reemplazo total (`PUT /api/treatments/:id/waste-types` con `[{ wasteTypeId, disposalSiteId }]`), reemplazando los endpoints actuales assign/unassign. Permiso: `treatment:assignWasteType`. Auditado.
- Validaciones API: residuo pertenece al catálogo `wasteType` de la org; celda pertenece a la org, activa y no eliminada.

### 3. Trazabilidad
- Tabla de Tratamientos: columna con los pares `Residuo → Celda`; pares sin celda marcados como "Sin celda" (advertencia) para guiar la reconfiguración.
- Filtro por tipo de residuo en Tratamientos → responde "¿dónde se dispone este residuo?".
- Pantalla de Celdas: la acción "Tipos de residuo" pasa a un diálogo **solo lectura** con los pares `Residuo → Tratamiento` que llegan a esa celda (`GET /api/disposal-sites/:id/treatment-links`).
- No se puede eliminar ni inactivar una celda referenciada por un tratamiento activo (409 con mensaje claro).

### 4. Solicitudes de residuos (wizard, edición, formulario público)
- El catálogo por tipo de residuo devuelve cada tratamiento con su celda; desaparece la celda a nivel de residuo.
- Al elegir/cambiar tratamiento, la celda del ítem se actualiza a la del par; "Sin especificar" → sin celda.
- Preselección: si el residuo tiene un solo tratamiento, se preseleccionan tratamiento y su celda.
- Backend: celda derivada de (residuo, tratamiento); si el cliente envía otra celda → 400 "La celda de disposición no corresponde al tipo de residuo seleccionado."
- Ítems históricos (`WasteRequestItem.disposalSiteId`) no se recalculan.

### 5. Tarifas
- La celda mostrada en el formulario/listado de tarifas se obtiene del par (residuo, tratamiento) de la tarifa; sin tratamiento o sin par configurado → "Sin celda parametrizada".
- Reemplaza `useDisposalSiteByWasteType`.

## Fuera de alcance
- Cambios en la estructura de `Tariff`.
- Mostrar la jerarquía en la pantalla genérica de Parámetros.
- Migración automática de las celdas actuales.

## Criterios de aceptación
1. Puedo asociar a un tratamiento varios tipos de residuo, cada uno con su celda, desde el formulario de Tratamientos, sin ir a otra pantalla.
2. No puedo guardar un residuo sin celda ni repetir un residuo en el mismo tratamiento.
3. El mismo residuo puede tener celdas distintas en tratamientos distintos (Aceite+T01 → Celda 04, Aceite+T02 → Celda 02).
4. En Tratamientos veo los pares `Residuo → Celda` de cada tratamiento y puedo filtrar por tipo de residuo.
5. En Celdas veo, en solo lectura, qué residuos y tratamientos llegan a cada celda; ya no existe la asignación directa residuo→celda.
6. No puedo eliminar/inactivar una celda en uso por un tratamiento activo.
7. En una solicitud, al elegir Aceite + T01 la celda es Celda 04; al cambiar a T02 pasa a Celda 02; sin tratamiento no hay celda.
8. En Tarifas, la celda mostrada corresponde a residuo + tratamiento de la tarifa.
9. La tabla `disposal_site_waste_type` y sus endpoints `/api/disposal-sites/:id/waste-types` ya no existen.

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/schema.prisma`
- `packages/shared/src/{schemas,entities}/{treatment,disposal-site}.ts`, `entities/waste-request.ts`
- `apps/api/src/modules/bioger-360/treatments/**`
- `apps/api/src/modules/parameters/disposal-sites/**`
- `apps/api/src/modules/bioger-360/waste-requests/application/waste-requests.service.ts`
- `apps/api/src/modules/audit/infrastructure/http/audit.interceptor.ts`
- `apps/web/src/components/forms/{TreatmentForm,SiteWasteTypesDialog,TariffForm,WasteRequestEditForm}.tsx`
- `apps/web/src/routes/{treatments,disposal-sites,tariffs}.tsx`
- `apps/web/src/lib/disposal-sites.ts`
- `apps/web/src/components/waste-request-wizard/{apply-catalog-defaults.ts,steps/WasteDetailStep.tsx}`

## Pruebas esperadas
- Unit: `setWasteTypes` (residuo ajeno, celda inválida, duplicado, fila sin celda, reemplazo total); `resolveDisposalSiteId` (sin tratamiento, par válido, celda distinta → 400, caso Aceite T01/T02); borrar celda en uso → 409.
- `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
