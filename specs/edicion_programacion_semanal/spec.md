# Editar servicios de la programación semanal

## Historia de usuario

En la vista "Programación semanal" (`/route-schedule`) el usuario solo puede cambiar la prioridad, cambiar el vehículo de todo un día, registrar resultado, excluir (ruta fija) o cancelar (puntual). No puede corregir un servicio ya programado: si se equivocó de hora, conductor, vehículo o tripulación, debe cancelar y volver a crear (puntual) o excluir y crear otro (ruta fija), perdiendo número de servicio y el vínculo con la solicitud de residuos. Se necesita una acción "Editar servicio" por fila que permita corregir la programación de un servicio individual.

## Contexto técnico (estado actual)

- `apps/web/src/routes/route-schedule.tsx`: tabla paginada (`DataTable`) con menú por fila en `features/scheduling/components/ScheduleRowActions.tsx` (Ver detalle, Cambiar prioridad, Cambiar vehículo, Registrar/Editar resultado, Excluir, Cancelar). Cada acción tiene su `useMutation` + `schedulingMutationKeys` (con cola offline en `features/scheduling/api/mutations.ts`).
- `apps/api/src/modules/route-scheduling/scheduled-services/infrastructure/http/scheduled-services.controller.ts`: `POST /scheduled-services` (crear puntual), `DELETE :id`, `PATCH :id/status`, `PATCH :id/priority`, `PATCH :id/result`. No existe edición general.
- `ScheduledServicesService.scheduleAdHoc` valida vehículo/conductor, resuelve conductor asignado, revisa choque de horario (`VehicleAvailabilityService.findTimeConflict`) y notifica asignación. `upsertAdHoc` ya sabe actualizar un puntual existente por `externalRequestId`, pero solo se usa desde reprogramación de solicitudes.
- Orígenes de un `ScheduledService`:
  - `FIXED_ROUTE`: materializado por `RouteScheduleService.materializeForDate` (único por `fixedRouteStopId` + `serviceDate`); `upsert` devuelve la fila existente sin sobrescribirla, así que una edición persiste.
  - `AD_HOC` nativo: `externalRequestId` con prefijo `NATIVE_EXTERNAL_ID_PREFIX` (creado desde "Servicio puntual").
  - `AD_HOC` de solicitud de residuos: `externalRequestId` = id de la `WasteRequest`; `WasteRequest` guarda copia en `scheduledServiceId`, `scheduledVehicleId`, `scheduledDriverName`, `scheduledPickupDate/Time`, `scheduledDurationMinutes`.
- Estados bloqueados: `isScheduledServiceCompleted` (EJECUTADO/PENDIENTE_INGRESO/CANCELADO); el conductor opera EN_RUTA/RECOLECTANDO.
- `route-scheduling` no puede importar código de `bioger-360`; se comunica por puertos en `route-scheduling/domain/ports/` enlazados en `bioger-360/scheduling-integration/`.
- Notificaciones: `AssignmentNotificationsService` con `change` ∈ `ASIGNACION | REASIGNACION | DESASIGNACION` (`scheduling-notification.port.ts`); no hay tipo para "modificación".

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Servicios editables | Todos: ruta fija, puntual nativo y puntual de solicitud de residuos |
| Campos editables | Fecha y hora (fecha, hora, duración), vehículo y conductor, cliente/etiqueta/carga estimada, tripulación |
| Notificaciones | Se notifica cuando cambia fecha, hora, vehículo o conductor |
| Estados editables | Solo `PROGRAMADO` y `CONFIRMADO` |
| Fecha en ruta fija | No editable (solo ese día; para mover de día: excluir + servicio puntual) |
| Servicio de solicitud | Se edita la programación y se sincroniza la solicitud; cliente/etiqueta/carga bloqueados |
| Permiso | Nueva acción `scheduledService:update` |

## Decisiones adicionales (a validar si no convienen)

- **Matriz de campos por origen**:

| Campo | Ruta fija | Puntual nativo | Puntual de solicitud |
|---|---|---|---|
| Fecha | bloqueado | editable | editable |
| Hora y duración | editable | editable | editable |
| Vehículo | editable | editable | editable |
| Conductor | editable | editable | editable |
| Tripulación | editable | editable | editable |
| Cliente | bloqueado (viene de la parada) | editable | bloqueado (viene de la solicitud) |
| Etiqueta | editable | editable | bloqueado (folio) |
| Carga estimada | editable | editable | bloqueado (se deriva de la solicitud) |
| Correo de notificación | editable | editable | editable |

- **Sin cambios de prioridad ni estado** en este formulario: siguen en sus acciones propias.
- **Hora y duración van juntas**: si se define `pickupTime` debe definirse `durationMinutes` (el choque de horario necesita ambos).
- **Choque de horario**: se revalida cuando cambia fecha, hora, duración o vehículo, excluyendo el propio servicio. Mismo mensaje 409 que al crear.
- **Conductor**: misma resolución que al crear (`driverId` explícito; si no, por nombre; si no, el único conductor asignado al vehículo).
- **Sincronización con la solicitud**: nuevo puerto host en `route-scheduling/domain/ports/` (p. ej. `SCHEDULED_SERVICE_CHANGE_PORT`) que `scheduling-integration` enlaza para actualizar los campos `scheduled*` de la `WasteRequest` cuyo `scheduledServiceId` coincide. Se invoca tras persistir; si falla se registra el error y la edición no se revierte.
- **Notificaciones**: nuevo tipo `MODIFICACION` en `AssignmentNotificationChange`. Conductor y tripulación vigentes reciben "modificación" (datos nuevos); si cambia vehículo o conductor, el conductor/tripulación anterior recibe `DESASIGNACION`. Si solo cambian campos no operativos (cliente, etiqueta, carga, correo) no se notifica.
- **Solo en línea**: igual que "Servicio puntual", la edición se deshabilita sin conexión (la validación de choques requiere servidor); no entra a la cola offline.
- **Auditoría**: `@Audited('ScheduledService')` en el endpoint.
- **Carga/capacidad**: no se agrega validación nueva de capacidad; se mantiene el mismo alcance de validación que la creación.

## Alcance funcional

### 1. API
- `PATCH /api/scheduled-services/:id`, permiso `scheduledService:update`, org-scoped (404 si no pertenece a la org).
- Schema Zod compartido `updateScheduledServiceSchema` en `@repo/shared` (todos los campos opcionales, al menos uno obligatorio, validación hora/duración, tripulación como en la creación) + DTO `nest-zod`.
- `ScheduledServicesService.update(...)`: valida estado editable, aplica la matriz de campos por origen, resuelve vehículo/conductor, revalida choque de horario, persiste (incluida la tripulación como reemplazo completo) y devuelve el servicio con `meta.notification`.
- Repositorio: método de actualización atómica que falle si el servicio pasó a un estado bloqueado entre lectura y escritura.
- Sincronización con solicitud de residuos y notificaciones según las decisiones anteriores.

### 2. Permisos
- Agregar `update` a `scheduledService` en `packages/shared/src/access-control.ts` (statement y permisos de `admin`) y su etiqueta en `RoleForm.tsx`.

### 3. UI
- `ScheduleRowActions`: nueva acción "Editar servicio" (capacidad `canUpdate`), oculta si el servicio está bloqueado o el estado no es `PROGRAMADO`/`CONFIRMADO`, deshabilitada sin conexión.
- Nuevo `ScheduledServiceEditForm` en `features/scheduling/components/` (dentro de `ResponsiveDialog` de la ruta), precargado con los datos del servicio, campos bloqueados según origen mostrados deshabilitados con una nota breve del motivo.
- Mutación + invalidación de la semana, de las páginas de `useScheduleServices` y, si el servicio viene de solicitud, de las consultas de solicitudes de residuos. Toast con resumen de notificación (`assignmentToast`).
- Reutilizar los campos de `ScheduledServiceForm` (extraer secciones compartidas si es viable) en vez de duplicar vehículo/conductor/tripulación.

### 4. Notificaciones
- Tipo `MODIFICACION` en puerto, adaptador de correo y plantilla del módulo `mail` (texto en español coherente con las demás).

## Fuera de alcance
- Cambiar la fecha de un servicio de ruta fija, o editar la ruta fija misma.
- Editar prioridad, estado o resultado desde este formulario.
- Edición masiva de varios servicios.
- Edición offline / cola de mutaciones para esta acción.
- Validación nueva de capacidad del vehículo.
- Cambios al esquema Prisma (se reutilizan columnas existentes).
- Editar servicios en estados `EN_RUTA`, `RECOLECTANDO`, `PENDIENTE_INGRESO`, `EJECUTADO`, `CANCELADO`.

## Criterios de aceptación
1. Un servicio `PROGRAMADO`/`CONFIRMADO` muestra "Editar servicio" a quien tiene `scheduledService:update`; el resto no lo ve.
2. Un servicio en cualquier otro estado no ofrece la acción; llamar al endpoint responde 409.
3. Editar hora, duración, vehículo, conductor o tripulación de un servicio de ruta fija persiste solo para ese día y sobrevive a recargar la semana (no se regenera ni se duplica).
4. Un servicio de ruta fija no permite cambiar fecha ni cliente (UI deshabilitada, API 400).
5. Un puntual nativo permite editar todos los campos de la matriz.
6. Un servicio de solicitud de residuos permite editar programación; cliente, etiqueta y carga aparecen bloqueados (API 400 si se envían); al guardar, la solicitud refleja el nuevo vehículo, conductor, fecha, hora y duración.
7. Si el nuevo horario choca con otro servicio del vehículo, responde 409 con el mensaje de choque y no se guarda nada; el propio servicio no cuenta como choque.
8. Si cambia fecha, hora, vehículo o conductor, los destinatarios reciben notificación de modificación y, cuando corresponde, el anterior recibe desasignación; el toast resume el envío.
9. Si solo cambian cliente, etiqueta, carga o correo, no se envían notificaciones.
10. La edición queda registrada en el log de auditoría.
11. Sin conexión la acción aparece deshabilitada.
12. Servicios de otra organización devuelven 404.

## Archivos impactados (referencia para implementación)
- `packages/shared/src/schemas/` (nuevo schema de actualización de servicio programado; export en índice) y `packages/shared/src/access-control.ts`
- `apps/api/src/modules/route-scheduling/scheduled-services/` (controller, DTO, service, spec)
- `apps/api/src/modules/route-scheduling/fixed-routes/domain/ports/scheduled-service.repository.port.ts` y `infrastructure/persistence/prisma-scheduled-service.repository.ts` (actualización atómica, exclusión de sí mismo en choque si aplica en `VehicleAvailabilityService`)
- `apps/api/src/modules/route-scheduling/domain/ports/` (puerto de cambio de servicio; `MODIFICACION` en notificaciones)
- `apps/api/src/modules/bioger-360/scheduling-integration/` (adaptador que sincroniza la solicitud)
- `apps/api/src/modules/mail/` y adaptador de correo de scheduling (plantilla de modificación)
- `apps/web/src/features/scheduling/components/ScheduleRowActions.tsx`, nuevo `ScheduledServiceEditForm.tsx`, `ScheduledServiceForm.tsx` (si se extraen campos), `api/mutations.ts` / `api/hooks.ts`
- `apps/web/src/routes/route-schedule.tsx`, `apps/web/src/components/forms/RoleForm.tsx`

## Pruebas esperadas
- Unit (`pnpm --filter api test -- scheduled-services`): estado bloqueado, matriz de campos por origen, choque excluyendo el propio servicio, resolución de conductor, notificación solo ante cambios operativos, sincronización con solicitud, 404 por organización.
- `pnpm check-types` y `pnpm --filter web lint`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): editar un servicio de cada origen, forzar un choque, comprobar bloqueo por estado y que la solicitud de residuos refleje el cambio.
