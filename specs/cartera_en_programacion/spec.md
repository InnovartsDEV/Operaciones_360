# Aviso de cartera vencida al programar servicios

## Historia de usuario

Quien registra un servicio puntual o arma una ruta fija elige clientes sin saber si tienen cartera vencida en Siesa. Hoy ese dato solo aparece al programar una solicitud de residuos (`WasteRequestScheduleForm.tsx`), no en los formularios del módulo de programación. El usuario necesita un mensaje indicativo, dentro del formulario, que le diga si el cliente elegido tiene cartera vencida.

## Contexto técnico (estado actual)

- `ScheduledServiceForm.tsx` (modal "Registrar servicio puntual", abierto desde `routes/route-schedule.tsx`) elige un cliente con buscador y guarda `clientId` y `selectedClient`.
- `ScheduledServiceEditForm.tsx` (modal de edición) tiene `clientId`/`clientName`; el cliente queda bloqueado (`clientLocked`) cuando el servicio viene de ruta fija o de una solicitud.
- `FixedRouteForm.tsx` es una **página** (`routes/fixed-routes_.new.tsx` y `routes/fixed-routes_.$fixedRouteId.edit.tsx`), no un modal. Lista paradas (`form.stops`), cada una con un `clientId`.
- `LocalCarteraCheckAdapter` (bioger-360) y `hasOverdueBalance` (`siesa/domain/account-statement-cartera.ts`) ya definen "vencida" como `saldo > 0 && diasvencidos > 0`.
- `SiesaAccountStatementService.forClient` ya valida que el cliente pertenezca a la organización y consulta el estado de cuenta en Siesa; hoy solo se expone con `GET /api/siesa/clients/:clientId/account-statement` bajo el permiso `siesa:read`, que `member` no tiene.
- `route-scheduling` no importa código de `bioger-360`; en frontend la única dependencia con el host vive en `features/scheduling/integration/` (`client-reference.ts`).
- `WasteRequestCarteraStatus` (`{ hasOverdue, checkFailed }`) ya existe en `@repo/shared`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Dónde se muestra | Formulario de servicio puntual (crear y editar) y formulario de ruta fija |
| Naturaleza | Solo informativo: no bloquea el guardado ni cambia validaciones |
| Contenido | Mensaje indicando que el cliente tiene cartera vencida |

## Decisiones adicionales (a validar si no convienen)

- **Endpoint nuevo**: `GET /api/siesa/clients/:clientId/cartera-status`, devuelve `{ hasOverdue, checkFailed }` y vive en el módulo `siesa` (reusa `SiesaAccountStatementService` y `hasOverdueBalance`). No se reutiliza `account-statement` porque devuelve el detalle de facturas y exige `siesa:read`.
- **Permiso**: sin `@MemberHasPermission`, solo organización activa (`@RequireActiveOrg` ya cubre el controlador), igual que `GET /api/clients/:id`. Así cualquier rol que pueda abrir esos formularios ve el aviso sin recibir el detalle de facturas.
- **Qué devuelve**: solo un booleano, nunca montos ni facturas.
- **Falla de Siesa**: `checkFailed = true` y `hasOverdue = false`; la UI muestra un aviso neutro "No se pudo verificar la cartera", distinto del de vencida.
- **Cliente al día**: no se muestra nada (se pidió el aviso por cartera vencida, no una confirmación).
- **Cliente inexistente o de otra organización**: 404, la UI no muestra aviso.
- **Sin persistencia**: no se escribe en ninguna solicitud ni tabla; es una consulta de lectura.
- **Caché**: sin caché en servidor; en frontend TanStack Query con `staleTime` corto y clave por `clientId`.
- **Reuso de tipo**: se usa `WasteRequestCarteraStatus` de `@repo/shared`; no se toca `packages/shared`.
- **Ruta fija**: el aviso aparece en la fila de cada parada con cartera vencida, más un resumen sobre la lista con la cantidad de paradas afectadas.
- **Edición de servicio puntual**: se consulta solo si hay `clientId`; aplica también cuando el cliente está bloqueado (ruta fija o solicitud).

## Alcance funcional

### 1. Backend
- Método en `SiesaAccountStatementService` que, dado organización y cliente, valida pertenencia, consulta el estado de cuenta y devuelve `{ hasOverdue, checkFailed }`.
- Endpoint `GET clients/:clientId/cartera-status` en `SiesaController`.

### 2. Frontend (`features/scheduling`)
- Hook `useClientCartera(clientId)` en `integration/client-cartera.ts`, junto a `client-reference.ts`.
- Componente `ClientCarteraNotice` en `components/` con los estados Vencida / No se pudo verificar / (nada).
- Uso en `ScheduledServiceForm`, `ScheduledServiceEditForm` y `FixedRouteForm` (por parada).

## Fuera de alcance
- Bloquear o advertir con confirmación al guardar.
- Mostrar montos, facturas o días de mora.
- Cambios en `WasteRequestScheduleForm.tsx`, solicitudes de residuos, `waste-requests.tsx`, portal del cliente, asistente IA.
- Aviso en la vista semanal, tarjetas de ruta fija o detalle de servicio.
- Cambios al criterio de "vencida", al caché de `LocalCarteraCheckAdapter` o al esquema Prisma.
- Cambios en `packages/shared`.

## Criterios de aceptación
1. En "Registrar servicio puntual", al elegir un cliente con cartera vencida aparece un mensaje indicando que tiene cartera vencida.
2. Al elegir un cliente al día no aparece ningún mensaje de cartera.
3. Al pulsar "Cambiar" y elegir otro cliente, el mensaje se actualiza al nuevo cliente.
4. En la edición de un servicio con cliente con cartera vencida, el mensaje aparece, incluso si el cliente está bloqueado.
5. En la ruta fija, cada parada con cartera vencida muestra el aviso y un resumen indica cuántas paradas lo tienen; quitar la parada quita el aviso.
6. Si Siesa falla, se muestra "No se pudo verificar la cartera" y no el aviso de vencida.
7. Con cartera vencida el botón de guardar sigue habilitado y el guardado funciona igual que antes.
8. Un usuario sin `siesa:read` que puede abrir el formulario ve el aviso.
9. El endpoint no devuelve facturas ni montos y responde 404 para un cliente de otra organización.
10. Solicitudes de residuos, su programación y el estado de cuenta del cliente funcionan igual que antes.

## Archivos impactados (referencia para implementación)
- `apps/api/src/modules/bioger-360/siesa/application/siesa-account-statement.service.ts`
- `apps/api/src/modules/bioger-360/siesa/infrastructure/http/siesa.controller.ts`
- `apps/api/src/modules/bioger-360/siesa/application/siesa-account-statement.service.spec.ts` (si existe) o spec nuevo
- `apps/web/src/features/scheduling/integration/client-cartera.ts` (nuevo)
- `apps/web/src/features/scheduling/components/ClientCarteraNotice.tsx` (nuevo)
- `apps/web/src/features/scheduling/components/ScheduledServiceForm.tsx`
- `apps/web/src/features/scheduling/components/ScheduledServiceEditForm.tsx`
- `apps/web/src/features/scheduling/components/FixedRouteForm.tsx`

Coordinación: el otro agente trabaja en `specs/servicios_atrasados/`. Este spec no toca ese directorio ni archivos de solicitudes de residuos, `route-schedule.tsx`, esquema Prisma ni `packages/shared`.

## Pruebas esperadas
- Unitarias del servicio: cliente con vencida, al día, falla de Siesa, cliente inexistente o de otra organización.
- `pnpm check-types`, `pnpm lint` y `pnpm --filter api test`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): servicio puntual, edición, ruta fija con varias paradas, Siesa caído, usuario sin `siesa:read`.
