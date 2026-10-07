# Tipo de residuo en servicios puntuales

## Historia de usuario

Al registrar un servicio puntual (`ScheduledServiceForm`) el usuario elige vehículo, cliente, fecha y hora, pero no indica qué residuo se va a recoger. El conductor solo sabe el tipo al registrar la recolección (`ScheduledServiceResultForm` / `CollectionRecordDialog`), eligiéndolo desde cero entre todos los tipos de la organización. Se necesita poder seleccionar, al programar el servicio, el o los tipos de residuo que se recogerán para ese cliente específico, limitados a los tipos que el cliente tiene contratados (por sus tarifas), y que esa información viaje con el servicio: se vea en la programación, llegue al conductor precargada y aparezca en el correo de asignación.

## Contexto técnico (estado actual)

- `apps/web/src/features/scheduling/components/ScheduledServiceForm.tsx`: formulario de creación (vehículo, cliente por buscador, fecha, hora, duración, conductor, tripulación, prioridad, detalle, carga estimada, correo). Sin tipo de residuo.
- `packages/shared/src/schemas/scheduling.ts`: `createScheduledServiceSchema` y `updateScheduledServiceSchema` (sin tipo de residuo).
- `apps/api/prisma/schema.prisma`: `ScheduledService` no guarda tipo de residuo. El tipo de residuo solo existe en `ScheduledServiceDischarge.wasteTypeId` (resultado registrado después), `DisposalTripEntry.wasteTypeId` (báscula) y `WasteRequestItem.wasteTypeId` (solicitudes). `wasteTypeId` apunta a un `Parameter` (tipo de parámetro "tipo de residuo"), sin FK en las tablas de scheduling.
- Tipos contratados por cliente: `ClientTariff` (`clientId`, `tariffId`, `validFrom`, `validUntil`) → `Tariff.wasteTypeId` (opcional), con `status`, `expiresAt` y `deletedAt`. Hoy se lee en `GET /api/clients/:clientId/tariffs` (módulo `bioger-360/tariffs`).
- `route-scheduling` no puede importar código de `bioger-360`; se comunica por puertos en `route-scheduling/domain/ports/` (`CLIENT_DIRECTORY_PORT`, etc.) enlazados en `bioger-360/scheduling-integration/`.
- `ScheduledServicesService.scheduleAdHoc` es compartido por el puntual nativo (`POST /scheduled-services`) y por la programación de solicitudes de residuos (`waste-requests.service.ts` → `confirmScheduling`). `update` ya existe (spec `edicion_programacion_semanal`) con matriz de campos por origen.
- Notificaciones de asignación: `AssignmentNotificationsService` con `kind: 'SERVICIO'`, enviadas por `mail-scheduling-notification.adapter.ts` y plantillas en `apps/api/src/modules/mail`.
- Registro del conductor: `ScheduledServiceResultForm.tsx` (filas `discharges` con `wasteTypeId` + cantidad) y `apps/web/src/components/driver-portal/CollectionRecordDialog.tsx`; backend en `driver-portal.service.ts`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Cantidad | Uno o varios tipos de residuo por servicio |
| Obligatoriedad | Obligatorio al crear un puntual: mínimo un tipo |
| Opciones | Solo los tipos de residuo de las tarifas vigentes del cliente elegido |
| Usos adicionales | Editar servicio, mostrar en la programación, precargar el registro del conductor, incluir en el correo de asignación |

## Decisiones adicionales (a validar si no convienen)

- **Modelo de datos**: nueva tabla `scheduled_service_waste_types` (`scheduledServiceId` + `wasteTypeId`, único por par, `organizationId` para scoping), relación 1‑N desde `ScheduledService`. Requiere migración Prisma. No se usa un arreglo en columna para poder consultar y reutilizar el patrón de `ScheduledServiceCrewMember`.
- **Qué es "tipo del cliente"**: tipos distintos (`Tariff.wasteTypeId` no nulo) de los `ClientTariff` del cliente cuya `Tariff` esté `ACTIVA`, sin `deletedAt`, no vencida (`expiresAt`), y cuyo `ClientTariff` cubra la fecha del servicio (`validFrom`/`validUntil`). Tarifas sin `wasteTypeId` no aportan opciones.
- **Cliente sin tipos disponibles**: el selector queda vacío con mensaje "El cliente no tiene tarifas con tipo de residuo vigentes" y no se puede registrar el puntual (la regla de obligatorio manda). No hay vía de escape "todos los tipos".
- **Puerto host**: nuevo `CLIENT_WASTE_TYPES_PORT` en `route-scheduling/domain/ports/` (`findAllowedWasteTypes(organizationId, clientId, serviceDate)` → `{ id, name }[]`), enlazado en `bioger-360/scheduling-integration/` contra `ClientTariff` + `Parameter`. Sirve tanto para exponer las opciones como para validar en el servidor.
- **Endpoint de opciones**: `GET /api/scheduled-services/client-waste-types?clientId=…&serviceDate=…` en `route-scheduling` (org-scoped), consumido por el formulario, para no depender del permiso de tarifas ni duplicar la regla de vigencia en el frontend.
- **Validación servidor**: al crear/editar, cada `wasteTypeId` debe estar en el conjunto permitido del cliente para la fecha del servicio; si no, 400. Sin duplicados.
- **Solicitudes de residuos**: el servicio creado desde una solicitud (`confirmScheduling`) toma los tipos de los ítems de la solicitud (`WasteRequestItem.wasteTypeId`, distintos) y los persiste; no se muestra selector y no se re‑valida contra tarifas (la solicitud ya fue cotizada). En "Editar servicio" quedan bloqueados, como cliente/etiqueta/carga.
- **Puntual nativo en edición**: el campo es editable; si se cambia el cliente, los tipos que no pertenezcan al nuevo cliente se descartan y el usuario debe volver a elegir (mínimo uno). Si cambia fecha, se revalida contra la vigencia de la nueva fecha.
- **Servicios existentes sin tipo** (creados antes de este cambio) y servicios de ruta fija: sin tipos, no se les exige ninguno; no se muestran chips. La obligatoriedad aplica solo a la creación de puntual nativo y a la edición cuando se envía el campo.
- **Notificación por edición**: cambiar solo los tipos de residuo no es un cambio operativo; no dispara `MODIFICACION` (consistente con la spec de edición).
- **Precarga del conductor**: al abrir el registro de recolección, las filas de descarga se precargan con los tipos planeados y cantidad vacía; el conductor puede quitar filas o agregar otros tipos (no se restringe lo que realmente recoge). Si el servicio ya tiene resultado, prima el resultado guardado.
- **Correo de asignación/modificación**: se agrega una línea "Residuo(s): …" con los nombres cuando el servicio tiene tipos; sin tipos, no aparece.
- **Programación**: columna/chips de tipo(s) en la tabla de `/route-schedule` y en el detalle del servicio; los servicios sin tipos muestran "—".
- **Capacidad/carga**: sin validación nueva de capacidad ni de carga por tipo.

## Alcance funcional

### 1. Datos y contrato compartido
- Modelo Prisma `ScheduledServiceWasteType` + migración; relación en `ScheduledService`.
- `@repo/shared`: `wasteTypeIds: string[]` en `createScheduledServiceSchema` (mínimo 1, sin duplicados) y en `updateScheduledServiceSchema` (opcional, mínimo 1 si se envía); la entidad `ScheduledService` devuelta incluye `wasteTypes: { id, name }[]`; tipo para la respuesta de opciones por cliente.

### 2. API
- Puerto `CLIENT_WASTE_TYPES_PORT` y adaptador en `bioger-360/scheduling-integration/`.
- `GET /api/scheduled-services/client-waste-types` (org-scoped; mismo permiso que crear un puntual).
- `ScheduledServicesService.scheduleAdHoc`/`update`: validar contra el puerto (salvo origen solicitud), persistir como reemplazo completo, rechazar edición en servicios de solicitud.
- Repositorio: persistencia atómica de los tipos junto con el servicio, y lectura incluida en `route-schedule` y detalle.
- `waste-request-demand`/`confirmScheduling`: pasar los tipos de los ítems de la solicitud.
- `driver-portal`: exponer los tipos planeados del servicio.
- Notificación: tipos de residuo en el payload `kind: 'SERVICIO'` y en las plantillas del módulo `mail`.

### 3. UI
- `ScheduledServiceForm`: selector múltiple de tipos de residuo bajo "Cliente", deshabilitado hasta elegir cliente y fecha; se recarga al cambiar cliente o fecha; limpia selecciones inválidas; obligatorio para habilitar "Registrar".
- `ScheduledServiceEditForm`: mismo selector para puntual nativo; bloqueado con nota para servicios de solicitud; oculto en ruta fija.
- `/route-schedule` y detalle de servicio: mostrar tipos.
- `ScheduledServiceResultForm` y `CollectionRecordDialog`: precargar filas con los tipos planeados.
- Hook `useClientWasteTypes(clientId, serviceDate)` en `features/scheduling/api/hooks.ts` (+ query key).

## Fuera de alcance
- Tipos de residuo en servicios de ruta fija o sus paradas.
- Cantidad o carga por tipo planeado (solo el tipo; la cantidad la registra el conductor).
- Restringir lo que el conductor registra o lo que se pesa en báscula a los tipos planeados.
- Elegir tipos fuera de las tarifas del cliente.
- Backfill de servicios existentes.
- Cambios al flujo de cotización, tarifas o tratamientos.

## Criterios de aceptación
1. En "Registrar servicio puntual", tras elegir cliente y fecha, el selector lista solo tipos de residuo de tarifas vigentes del cliente.
2. Sin al menos un tipo seleccionado no se puede registrar; el API responde 400 si llega vacío.
3. Cambiar de cliente o de fecha limpia los tipos que dejan de ser válidos.
4. Un cliente sin tarifas con tipo vigente muestra el mensaje de vacío y no permite registrar.
5. El API rechaza con 400 un `wasteTypeId` que no pertenece al cliente (o duplicado), aunque el frontend lo permita.
6. El servicio guardado devuelve `wasteTypes` con id y nombre.
7. Un servicio creado desde una solicitud de residuos guarda los tipos de sus ítems y no muestra selector.
8. "Editar servicio" permite cambiar los tipos en un puntual nativo, los bloquea en uno de solicitud y no los muestra en ruta fija; cambiar solo los tipos no genera notificación.
9. La tabla de `/route-schedule` y el detalle muestran los tipos; servicios sin tipos muestran "—".
10. Al registrar la recolección, las filas de descarga llegan precargadas con los tipos planeados y cantidad vacía; un resultado ya guardado no se sobrescribe.
11. El correo de asignación y el de modificación incluyen "Residuo(s)" cuando hay tipos.
12. Servicios existentes sin tipos siguen funcionando (listado, edición de otros campos, registro del conductor).
13. Los tipos de otra organización o de un servicio ajeno devuelven 400/404 según corresponda.

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/schema.prisma` + nueva migración
- `packages/shared/src/schemas/scheduling.ts` (+ entidad `ScheduledService` y tipo de opciones; export en índice)
- `apps/api/src/modules/route-scheduling/domain/ports/` (nuevo puerto) y `bioger-360/scheduling-integration/` (adaptador, módulo)
- `apps/api/src/modules/route-scheduling/scheduled-services/` (controller, DTO, service, spec)
- `apps/api/src/modules/route-scheduling/fixed-routes/domain/ports/scheduled-service.repository.port.ts` y `infrastructure/persistence/prisma-scheduled-service.repository.ts`, `route-schedule.service.ts`
- `apps/api/src/modules/bioger-360/waste-requests/application/waste-requests.service.ts` (paso de tipos al agendar)
- `apps/api/src/modules/route-scheduling/driver-portal/`
- `apps/api/src/modules/route-scheduling/domain/ports/scheduling-notification.port.ts`, `notifications/`, `bioger-360/scheduling-integration/adapters/mail-scheduling-notification.adapter.ts`, `apps/api/src/modules/mail/`
- `apps/web/src/features/scheduling/components/ScheduledServiceForm.tsx`, `ScheduledServiceEditForm.tsx`, `ScheduledServiceResultForm.tsx`, `api/hooks.ts`, `api/query-keys.ts`
- `apps/web/src/routes/route-schedule.tsx`, `apps/web/src/components/driver-portal/CollectionRecordDialog.tsx`

## Pruebas esperadas
- Unit (`pnpm --filter api test -- scheduled-services`): validación contra el puerto (permitido, ajeno, duplicado, vacío), omisión en origen solicitud, reemplazo en update, descarte al cambiar cliente, sin notificación por cambio solo de tipos.
- Unit del adaptador de tipos permitidos (vigencia de tarifa y de `ClientTariff`, tarifas sin tipo, eliminadas, vencidas).
- Unit de `driver-portal` y de la plantilla de correo con y sin tipos.
- `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): crear puntual con cliente con varios tipos, cliente sin tarifas, cambio de cliente, edición, vista de programación, precarga del conductor y correo.
