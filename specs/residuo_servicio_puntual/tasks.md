# Requisitos EARS por tarea — Tipo de residuo en servicios puntuales

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contrato compartido

### T1.1. Modelo Prisma

- **T1.1-R1** (Ubicuo) El sistema deberá definir el modelo `ScheduledServiceWasteType` mapeado a `scheduled_service_waste_types` con `scheduledServiceId`, `wasteTypeId` y `organizationId`.
- **T1.1-R2** (Ubicuo) El modelo deberá ser único por (`scheduledServiceId`, `wasteTypeId`) y tener índice por `organizationId`.
- **T1.1-R3** (Evento) Cuando se elimina un `ScheduledService`, el sistema deberá eliminar sus filas de tipos de residuo.
- **T1.1-R4** (Ubicuo) El sistema deberá incluir una migración que cree la tabla sin alterar filas existentes de `scheduled_services`, y el cliente Prisma deberá regenerarse sin errores.

### T1.2. Contrato compartido

- **T1.2-R1** (Ubicuo) `createScheduledServiceSchema` deberá incluir `wasteTypeIds` como arreglo de strings no vacíos con mínimo un elemento y sin duplicados.
- **T1.2-R2** (Si no deseado) Si `wasteTypeIds` falta, está vacío o tiene duplicados al crear, entonces el schema deberá rechazarlo.
- **T1.2-R3** (Ubicuo) `updateScheduledServiceSchema` deberá aceptar `wasteTypeIds` opcional, con mínimo un elemento y sin duplicados cuando se envía.
- **T1.2-R4** (Ubicuo) La entidad compartida `ScheduledService` deberá exponer `wasteTypes: { id: string; name: string }[]`.
- **T1.2-R5** (Ubicuo) `@repo/shared` deberá exportar el tipo de respuesta de tipos de residuo por cliente (`{ id, name }[]`) y compilar.

---

## Fase 2 — API

### T2.1. Puerto y adaptador de tipos del cliente

- **T2.1-R1** (Ubicuo) El sistema deberá declarar en `route-scheduling/domain/ports/` el puerto `CLIENT_WASTE_TYPES_PORT` con `findAllowedWasteTypes(organizationId, clientId, serviceDate)` que devuelve `{ id, name }[]`.
- **T2.1-R2** (Ubicuo) `route-scheduling` no deberá importar código de `bioger-360`; el adaptador deberá vivir en `bioger-360/scheduling-integration/` y estar enlazado a la constante del puerto.
- **T2.1-R3** (Ubicuo) El adaptador deberá devolver los `Tariff.wasteTypeId` distintos y no nulos de los `ClientTariff` del cliente cuya tarifa esté `ACTIVA`, sin `deletedAt` y no vencida por `expiresAt` a la fecha dada.
- **T2.1-R4** (Ubicuo) El adaptador deberá excluir los `ClientTariff` cuya `validFrom`/`validUntil` no cubra la fecha dada.
- **T2.1-R5** (Ubicuo) El adaptador deberá resolver el nombre de cada tipo desde `Parameter` y limitar la consulta a la organización dada.
- **T2.1-R6** (Si no deseado) Si el cliente no tiene tarifas con tipo vigente, entonces el adaptador deberá devolver un arreglo vacío.

### T2.2. Repositorio

- **T2.2-R1** (Ubicuo) El puerto del repositorio deberá permitir persistir `wasteTypeIds` al crear un puntual y reemplazarlos al actualizar.
- **T2.2-R2** (Evento) Cuando se reemplazan los tipos, el sistema deberá borrar y crear las filas en la misma transacción que la actualización del servicio.
- **T2.2-R3** (Ubicuo) Las lecturas de servicio (`findById`, listado de la programación semanal y detalle) deberán incluir `wasteTypes` con id y nombre.
- **T2.2-R4** (Ubicuo) Un servicio sin tipos deberá devolver `wasteTypes: []`.

### T2.3. Creación

- **T2.3-R1** (Evento) Cuando se crea un puntual nativo con `wasteTypeIds`, el sistema deberá validar cada id contra `findAllowedWasteTypes` del cliente y la fecha del servicio.
- **T2.3-R2** (No deseado) Si algún id no pertenece al conjunto permitido o está duplicado, entonces el sistema deberá responder 400 y no guardar el servicio.
- **T2.3-R3** (No deseado) Si el puntual nativo se crea sin `clientId`, entonces el sistema deberá responder 400 indicando que se requiere cliente para elegir residuo.
- **T2.3-R4** (Evento) Cuando el servicio proviene de una solicitud de residuos, el sistema deberá persistir los tipos recibidos sin validarlos contra las tarifas del cliente.
- **T2.3-R5** (Evento) Cuando se guarda el servicio, el sistema deberá persistir los tipos y devolverlos en la respuesta.

### T2.4. Edición

- **T2.4-R1** (Evento) Cuando se edita un puntual nativo con `wasteTypeIds`, el sistema deberá validar los ids contra el cliente y la fecha resultantes y reemplazar los tipos guardados.
- **T2.4-R2** (No deseado) Si se envía `wasteTypeIds` en un servicio de solicitud de residuos, entonces el sistema deberá responder 400.
- **T2.4-R3** (No deseado) Si se envía `wasteTypeIds` en un servicio de ruta fija, entonces el sistema deberá responder 400.
- **T2.4-R4** (Evento) Cuando se cambia el cliente o la fecha de un puntual nativo sin enviar `wasteTypeIds` y los tipos guardados dejan de ser válidos, el sistema deberá responder 400 pidiendo reelegir tipos.
- **T2.4-R5** (Ubicuo) Un cambio que solo modifique `wasteTypeIds` no deberá disparar notificación `MODIFICACION` ni sincronización con la solicitud.
- **T2.4-R6** (Ubicuo) Editar otros campos de un servicio existente sin tipos no deberá exigir `wasteTypeIds`.

### T2.5. Endpoint y DTO

- **T2.5-R1** (Ubicuo) El sistema deberá exponer `GET /api/scheduled-services/client-waste-types` con parámetros `clientId` y `serviceDate`, devolviendo `{ id, name }[]`.
- **T2.5-R2** (Ubicuo) El endpoint deberá estar acotado a la organización activa y exigir el mismo permiso que crear un servicio puntual.
- **T2.5-R3** (No deseado) Si falta `clientId` o `serviceDate`, o tienen formato inválido, entonces el endpoint deberá responder 400.
- **T2.5-R4** (Ubicuo) Los DTO de crear y editar deberán derivarse de los schemas Zod compartidos con `nest-zod`, sin `class-validator`.

### T2.6. Solicitudes de residuos

- **T2.6-R1** (Evento) Cuando `confirmScheduling` agenda el servicio, el sistema deberá pasar a `scheduleAdHoc` los `wasteTypeId` distintos de los ítems de la solicitud.
- **T2.6-R2** (Evento) Cuando se reprograma una solicitud ya agendada, el sistema deberá reemplazar los tipos del servicio por los de los ítems actuales.
- **T2.6-R3** (Si no deseado) Si la solicitud no tiene ítems con tipo, entonces el sistema deberá agendar el servicio con tipos vacíos sin fallar.

### T2.7. Portal del conductor

- **T2.7-R1** (Ubicuo) La respuesta del servicio en el portal del conductor deberá incluir los tipos planeados con id y nombre.
- **T2.7-R2** (Ubicuo) El sistema no deberá restringir los `wasteTypeId` que el conductor registra en el resultado a los tipos planeados.

### T2.8. Notificaciones

- **T2.8-R1** (Ubicuo) El payload de notificación `kind: 'SERVICIO'` deberá incluir los nombres de los tipos de residuo.
- **T2.8-R2** (Estado) Mientras el servicio tenga al menos un tipo, las plantillas de asignación y modificación deberán incluir una línea "Residuo(s)" con los nombres.
- **T2.8-R3** (Estado) Mientras el servicio no tenga tipos, las plantillas no deberán mostrar la línea "Residuo(s)".
- **T2.8-R4** (Ubicuo) El texto deberá estar en español y los demás tipos de notificación (`REASIGNACION`, `DESASIGNACION`) no deberán cambiar.

### T2.9. Pruebas unitarias

- **T2.9-R1** (Ubicuo) Deberá existir spec de `ScheduledServicesService` que cubra: tipo permitido, tipo ajeno, duplicado, ausencia de cliente, origen solicitud sin validación, reemplazo en edición, bloqueo en solicitud y ruta fija, y ausencia de notificación al cambiar solo tipos.
- **T2.9-R2** (Ubicuo) Deberá existir spec del adaptador que cubra tarifa vencida, inactiva, eliminada, sin tipo, rango del `ClientTariff` y organización ajena.
- **T2.9-R3** (Ubicuo) Deberá existir cobertura para el portal del conductor y la plantilla de correo con y sin tipos.
- **T2.9-R4** (Ubicuo) `pnpm --filter api test -- scheduled-services` deberá pasar.

---

## Fase 3 — Frontend

### T3.1. Hook de opciones

- **T3.1-R1** (Ubicuo) El sistema deberá exponer `useClientWasteTypes(clientId, serviceDate)` en `features/scheduling/api/hooks.ts` con su clave en `query-keys.ts`.
- **T3.1-R2** (Estado) Mientras falte `clientId` o `serviceDate`, el hook no deberá ejecutar la consulta.
- **T3.1-R3** (Ubicuo) La clave de consulta deberá incluir cliente y fecha para recargar al cambiar cualquiera.

### T3.2. Formulario de creación

- **T3.2-R1** (Ubicuo) `ScheduledServiceForm` deberá mostrar un selector múltiple "Tipo de residuo" bajo el campo Cliente.
- **T3.2-R2** (Estado) Mientras no haya cliente y fecha elegidos, el selector deberá estar deshabilitado.
- **T3.2-R3** (Evento) Cuando cambia el cliente o la fecha, el sistema deberá descartar las selecciones que ya no estén en las opciones cargadas.
- **T3.2-R4** (Estado) Mientras no haya al menos un tipo seleccionado, el botón "Registrar" deberá estar deshabilitado.
- **T3.2-R5** (Si no deseado) Si el cliente no tiene tipos vigentes, entonces el formulario deberá mostrar "El cliente no tiene tarifas con tipo de residuo vigentes" y no permitir registrar.
- **T3.2-R6** (Evento) Cuando se envía el formulario, el cuerpo deberá incluir `wasteTypeIds`.
- **T3.2-R7** (Ubicuo) El selector deberá ser operable con teclado y mostrar los nombres de los tipos elegidos.

### T3.3. Formulario de edición

- **T3.3-R1** (Estado) Mientras el servicio sea un puntual nativo, `ScheduledServiceEditForm` deberá mostrar el selector precargado con los tipos guardados.
- **T3.3-R2** (Estado) Mientras el servicio provenga de una solicitud de residuos, el formulario deberá mostrar los tipos deshabilitados con una nota breve del motivo.
- **T3.3-R3** (Estado) Mientras el servicio sea de ruta fija, el formulario no deberá mostrar el selector.
- **T3.3-R4** (Evento) Cuando se cambia cliente o fecha en un puntual nativo, el formulario deberá descartar los tipos inválidos y exigir al menos uno antes de guardar.
- **T3.3-R5** (Evento) Cuando se guarda, el sistema deberá invalidar la semana y las páginas de servicios para reflejar los tipos.

### T3.4. Programación y detalle

- **T3.4-R1** (Ubicuo) La tabla de `/route-schedule` deberá mostrar los tipos de residuo del servicio como chips.
- **T3.4-R2** (Ubicuo) El detalle del servicio deberá listar los tipos de residuo.
- **T3.4-R3** (Estado) Mientras el servicio no tenga tipos, la tabla y el detalle deberán mostrar "—".
- **T3.4-R4** (Ubicuo) La tabla deberá seguir legible en ancho móvil sin scroll horizontal de página.

### T3.5. Precarga del conductor

- **T3.5-R1** (Evento) Cuando se abre el registro de recolección de un servicio sin resultado guardado y con tipos planeados, el formulario deberá precargar una fila de descarga por tipo con cantidad vacía.
- **T3.5-R2** (Estado) Mientras el servicio tenga resultado guardado, el formulario deberá mostrar el resultado guardado y no sobrescribirlo con los tipos planeados.
- **T3.5-R3** (Ubicuo) El usuario deberá poder quitar filas precargadas y agregar otros tipos.
- **T3.5-R4** (Ubicuo) Las filas sin cantidad mayor que cero no deberán enviarse, como hoy.
- **T3.5-R5** (Ubicuo) El comportamiento deberá ser el mismo en `ScheduledServiceResultForm` y en `CollectionRecordDialog`.

---

## Fase 4 — Verificación

### T4.1. Calidad estática y pruebas

- **T4.1-R1** (Ubicuo) `pnpm check-types` deberá pasar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán pasar sin errores nuevos.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar completo.

### T4.2. Revisión manual del usuario

- **T4.2-R1** (Evento) Cuando el usuario recorra los criterios de aceptación 1–13 de `spec.md`, todos deberán cumplirse.
- **T4.2-R2** (Ubicuo) El usuario deberá haber probado: cliente con varios tipos, cliente sin tarifas, cambio de cliente/fecha, edición de cada origen, vista de programación, precarga del conductor y correo.
