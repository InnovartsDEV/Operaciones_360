# Requisitos EARS por tarea — Edición de la programación semanal

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Contrato compartido y permiso

### T1.1. Schema de actualización

- **T1.1-R1** (Ubicuo) El sistema deberá exponer en `@repo/shared` `updateScheduledServiceSchema` con los campos opcionales `serviceDate`, `pickupTime`, `durationMinutes`, `vehicleId`, `driverId`, `driverName`, `clientId`, `label`, `estimatedLoad`, `notificationEmail` y `crew`.
- **T1.1-R2** (No deseado) Si el cuerpo no trae ningún campo, entonces el schema deberá rechazarlo.
- **T1.1-R3** (Ubicuo) El schema no deberá exigir `pickupTime` y `durationMinutes` juntos (depende del servicio guardado); esa regla se aplica en T2.3.
- **T1.1-R4** (Ubicuo) El formato de `serviceDate`, `pickupTime`, `durationMinutes` y `crew` deberá ser el mismo que usa el schema de creación de servicio puntual.
- **T1.1-R5** (Ubicuo) El schema y su tipo deberán estar exportados desde el índice de `@repo/shared` y `@repo/shared` deberá compilar.

### T1.2. Permiso `scheduledService:update`

- **T1.2-R1** (Ubicuo) El sistema deberá incluir la acción `update` en el recurso `scheduledService` del catálogo de permisos.
- **T1.2-R2** (Ubicuo) El rol `admin` deberá tener `scheduledService:update`.
- **T1.2-R3** (Ubicuo) El rol `member` y el rol `comercial` no deberán tener `scheduledService:update` por defecto.
- **T1.2-R4** (Ubicuo) El editor de roles deberá mostrar la acción con la etiqueta genérica existente "Actualizar" sin código de UI específico adicional.

---

## Fase 2 — API

### T2.1. Repositorio de actualización atómica

- **T2.1-R1** (Ubicuo) El puerto del repositorio deberá declarar un método de actualización de servicio programado por id con los campos editables y la tripulación.
- **T2.1-R2** (Evento) Cuando se actualice un servicio, el sistema deberá reemplazar la tripulación completa por la enviada dentro de la misma transacción.
- **T2.1-R3** (No deseado) Si el servicio está en un estado distinto de `PROGRAMADO`/`CONFIRMADO` al momento de escribir, entonces el repositorio deberá lanzar `ScheduledServiceLockedError` sin modificar datos.
- **T2.1-R4** (Ubicuo) El método no deberá alterar `status`, `priority`, `serviceNumber`, `sourceType`, `fixedRouteId`, `fixedRouteStopId` ni `externalRequestId`.
- **T2.1-R5** (Ubicuo) El método deberá devolver el servicio con las mismas relaciones que el resto de lecturas (`FULL_INCLUDE`).

### T2.2. Choque excluyendo el propio servicio

- **T2.2-R1** (Evento) Cuando se valide el choque de un servicio existente, el sistema deberá excluir ese servicio por id de los candidatos a conflicto.
- **T2.2-R2** (Ubicuo) El sistema deberá conservar el comportamiento actual de `findTimeConflict` para las llamadas existentes (creación y reprogramación por `externalRequestId`).
- **T2.2-R3** (Ubicuo) Los specs existentes de disponibilidad deberán seguir pasando.

### T2.3. `ScheduledServicesService.update`

- **T2.3-R1** (No deseado) Si el servicio no existe o pertenece a otra organización, entonces el sistema deberá responder 404 "Servicio no encontrado.".
- **T2.3-R2** (No deseado) Si el estado no es `PROGRAMADO` ni `CONFIRMADO`, entonces el sistema deberá responder 409 sin guardar.
- **T2.3-R3** (No deseado) Si el servicio es `FIXED_ROUTE` y se envía `serviceDate` o `clientId`, entonces el sistema deberá responder 400 indicando que ese campo no es editable en servicios de ruta fija.
- **T2.3-R4** (No deseado) Si el servicio es `AD_HOC` vinculado a una solicitud de residuos (sin prefijo nativo) y se envía `clientId`, `label` o `estimatedLoad`, entonces el sistema deberá responder 400 indicando que provienen de la solicitud.
- **T2.3-R5** (No deseado) Si `vehicleId` o `driverId` no son válidos para la organización, entonces el sistema deberá responder 400 con los mismos mensajes que la creación.
- **T2.3-R6** (Evento) Cuando cambien fecha, hora, duración o vehículo, el sistema deberá revalidar el choque de horario y, si existe, responder 409 con el mensaje "El vehículo ya tiene la recolección …" sin guardar.
- **T2.3-R7** (Ubicuo) El sistema deberá resolver el conductor con la misma regla que la creación: `driverId` explícito, si no por nombre, si no el único asignado al vehículo.
- **T2.3-R8** (Evento) Cuando solo se envíen campos sin cambio real respecto al valor actual, el sistema deberá guardar sin notificar.
- **T2.3-R9** (Ubicuo) El sistema deberá devolver el servicio actualizado y el resumen de notificación.
- **T2.3-R10** (Ubicuo) El sistema no deberá modificar prioridad ni estado.
- **T2.3-R11** (No deseado) Si tras aplicar la edición el servicio tendría `pickupTime` sin `durationMinutes` (o viceversa), entonces el sistema deberá responder 400 con mensaje en español.

### T2.4. Notificación de modificación

- **T2.4-R1** (Ubicuo) `AssignmentNotificationChange` deberá incluir `MODIFICACION`.
- **T2.4-R2** (Evento) Cuando cambien fecha, hora, vehículo o conductor, el sistema deberá notificar `MODIFICACION` al conductor y la tripulación vigentes con los datos nuevos.
- **T2.4-R3** (Evento) Cuando cambie el vehículo o el conductor, el sistema deberá notificar `DESASIGNACION` al conductor y la tripulación anteriores que ya no apliquen.
- **T2.4-R4** (Evento) Cuando solo cambien cliente, etiqueta, carga estimada o correo, el sistema no deberá enviar notificaciones.
- **T2.4-R5** (Ubicuo) El correo de `MODIFICACION` deberá estar en español, indicar referencia, fecha, hora, vehículo y conductor nuevos, y seguir el estilo de las plantillas existentes (marca Bioger 360).
- **T2.4-R6** (Ubicuo) El envío deberá ir por la cola de correo existente (`MailPort`), no inline.
- **T2.4-R7** (No deseado) Si un destinatario no tiene correo, entonces el sistema deberá reportarlo en `skipped` del resumen, igual que en las asignaciones.

### T2.5. Sincronización con solicitud de residuos

- **T2.5-R1** (Ubicuo) `route-scheduling` deberá declarar un puerto host para informar cambios de un servicio y no deberá importar código de `bioger-360`.
- **T2.5-R2** (Evento) Cuando se edite un servicio vinculado a una `WasteRequest` (`scheduledServiceId`), el adaptador deberá actualizar `scheduledVehicleId`, `scheduledDriverName`, `scheduledPickupDate`, `scheduledPickupTime` y `scheduledDurationMinutes` de esa solicitud.
- **T2.5-R3** (Evento) Cuando el servicio no esté vinculado a ninguna solicitud, el adaptador no deberá modificar datos.
- **T2.5-R4** (No deseado) Si la sincronización falla, entonces el sistema deberá registrar el error y no revertir la edición del servicio.
- **T2.5-R5** (Ubicuo) El adaptador deberá quedar enlazado en `scheduling-integration` (`@Global()`), igual que los demás puertos.

### T2.6. Endpoint

- **T2.6-R1** (Ubicuo) El sistema deberá exponer `PATCH /api/scheduled-services/:id` protegido con `@MemberHasPermission({ permissions: { scheduledService: ['update'] } })` y `@RequireActiveOrg()`.
- **T2.6-R2** (Ubicuo) El cuerpo deberá validarse con un DTO `nest-zod` derivado del schema compartido, sin `class-validator`.
- **T2.6-R3** (Ubicuo) El endpoint deberá estar marcado con `@Audited('ScheduledService')`.
- **T2.6-R4** (Ubicuo) La respuesta deberá incluir el servicio en `data` y el resumen en `meta.notification`, como la creación.
- **T2.6-R5** (No deseado) Si el usuario no tiene el permiso, entonces el sistema deberá responder 403.

### T2.7. Specs unitarios

- **T2.7-R1** (Ubicuo) `scheduled-services.service.spec.ts` deberá cubrir 404 por organización, estado bloqueado, matriz de campos por origen y choque excluyendo el propio servicio.
- **T2.7-R2** (Ubicuo) Deberá cubrir notificación solo ante cambios operativos, `DESASIGNACION` al anterior y no notificar ante cambios no operativos.
- **T2.7-R3** (Ubicuo) Deberá cubrir la llamada al puerto de sincronización y que su fallo no revierta la edición.
- **T2.7-R4** (Evento) Cuando se ejecute `pnpm --filter api test -- scheduled-services`, el sistema deberá terminar sin fallos.

---

## Fase 3 — Frontend

### T3.1. Mutación

- **T3.1-R1** (Ubicuo) El sistema deberá exponer una mutación de actualización de servicio programado que llame a `PATCH /api/scheduled-services/:id`.
- **T3.1-R2** (Evento) Cuando la mutación tenga éxito, el sistema deberá invalidar la semana (`routeScheduleWeek`) y las páginas de `useScheduleServices`.
- **T3.1-R3** (Evento) Cuando el servicio provenga de una solicitud de residuos y la edición tenga éxito, el sistema deberá invalidar las consultas de solicitudes de residuos.
- **T3.1-R4** (Ubicuo) La mutación no deberá entrar a la cola offline.

### T3.2. Formulario de edición

- **T3.2-R1** (Ubicuo) El formulario deberá vivir en `features/scheduling/components/ScheduledServiceEditForm.tsx` y mostrarse dentro de un `ResponsiveDialog` de la ruta.
- **T3.2-R2** (Ubicuo) El formulario deberá precargar fecha, hora, duración, vehículo, conductor, cliente, etiqueta, carga, correo y tripulación del servicio.
- **T3.2-R3** (Estado) Mientras el servicio sea `FIXED_ROUTE`, el sistema deberá mostrar fecha y cliente deshabilitados con una nota breve del motivo.
- **T3.2-R4** (Estado) Mientras el servicio sea `AD_HOC` de solicitud de residuos, el sistema deberá mostrar cliente, etiqueta y carga deshabilitados con una nota breve del motivo.
- **T3.2-R5** (Ubicuo) El sistema deberá enviar solo los campos que cambiaron respecto de los valores precargados.
- **T3.2-R6** (No deseado) Si no hay cambios, entonces el sistema deberá mantener deshabilitado el botón de guardar.
- **T3.2-R7** (No deseado) Si hay hora sin duración (o viceversa), entonces el sistema deberá mostrar error en línea asociado al input (`aria-invalid` y `aria-describedby`) e impedir guardar.
- **T3.2-R8** (No deseado) Si el API responde 409 (choque o estado), entonces el sistema deberá mostrar el mensaje devuelto y mantener el diálogo abierto con los datos ingresados.
- **T3.2-R9** (Evento) Cuando se guarde con éxito, el sistema deberá cerrar el diálogo y mostrar el toast con el resumen de notificación (`assignmentToast`).
- **T3.2-R10** (Ubicuo) El formulario deberá reutilizar los componentes de vehículo, conductor y tripulación de la creación (`CrewEditor`, `VehicleDocsBadge`, `CreateDriverButton`, hooks de `features/scheduling`) en lugar de duplicarlos.
- **T3.2-R11** (Ubicuo) El formulario deberá mantener su estado local para que escribir no re-renderice la tabla de la ruta.
- **T3.2-R12** (Ubicuo) Los textos deberán estar en español.

### T3.3. Acción en la tabla

- **T3.3-R1** (Ubicuo) `ScheduleRowCapabilities` deberá incluir `canUpdate` derivado de `can('scheduledService', 'update')`.
- **T3.3-R2** (Estado) Mientras el servicio esté en `PROGRAMADO` o `CONFIRMADO` y el usuario tenga `canUpdate`, el menú de la fila deberá mostrar "Editar servicio".
- **T3.3-R3** (Estado) Mientras el servicio esté en cualquier otro estado, el sistema no deberá mostrar "Editar servicio".
- **T3.3-R4** (Estado) Mientras no haya conexión, el sistema deberá mostrar la acción deshabilitada.
- **T3.3-R5** (Ubicuo) El sistema deberá conservar el orden y comportamiento de las demás acciones del menú.
- **T3.3-R6** (Evento) Cuando el usuario elija "Editar servicio", el sistema deberá abrir el diálogo con ese servicio.

---

## Fase 4 — Verificación

### T4.1. Chequeos automáticos

- **T4.1-R1** (Evento) Cuando se ejecute `pnpm check-types`, el sistema deberá terminar sin errores.
- **T4.1-R2** (Evento) Cuando se ejecute `pnpm --filter web lint` y `pnpm --filter api lint`, el sistema deberá terminar sin errores nuevos.
- **T4.1-R3** (Evento) Cuando se ejecute `pnpm --filter api test`, el sistema deberá terminar sin fallos.
- **T4.1-R4** (Ubicuo) El código nuevo no deberá incluir comentarios.

### T4.2. Revisión manual del usuario

- **T4.2-R1** (Evento) Cuando el usuario edite hora, vehículo, conductor y tripulación de un servicio de ruta fija, el sistema deberá conservar el cambio solo ese día tras recargar la semana.
- **T4.2-R2** (Evento) Cuando el usuario intente cambiar fecha o cliente de un servicio de ruta fija, el sistema deberá impedirlo en la UI.
- **T4.2-R3** (Evento) Cuando el usuario edite un puntual nativo, el sistema deberá permitir todos los campos.
- **T4.2-R4** (Evento) Cuando el usuario edite un servicio de solicitud de residuos, la solicitud deberá reflejar vehículo, conductor, fecha, hora y duración nuevos, y cliente/etiqueta/carga deberán estar bloqueados.
- **T4.2-R5** (Evento) Cuando el nuevo horario choque con otro servicio del vehículo, el sistema deberá mostrar el mensaje de choque sin guardar.
- **T4.2-R6** (Evento) Cuando el servicio esté en ruta, ejecutado, cancelado o pendiente de ingreso, el sistema no deberá ofrecer la edición.
- **T4.2-R7** (Evento) Cuando cambien fecha, hora, vehículo o conductor, el conductor/tripulación deberá recibir el correo de modificación y el anterior el de desasignación.
- **T4.2-R8** (Ubicuo) La edición deberá aparecer en el log de auditoría.
- **T4.2-R9** (Evento) Cuando no haya conexión, la acción deberá verse deshabilitada.
