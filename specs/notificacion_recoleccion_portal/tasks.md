# Requisitos EARS por tarea — Notificación de recolección al cliente y servicios en el portal

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos

### T1.1. Migración

- **T1.1-R1** (Ubicuo) El esquema deberá incluir `ClientPortalNotification` con `organizationId`, `clientId`, `userId`, `type`, `title`, `body`, `scheduledServiceId`, `wasteRequestId` opcional, `readAt` opcional y `createdAt`, mapeada a `client_portal_notifications` con columnas snake_case.
- **T1.1-R2** (Ubicuo) La tabla deberá tener índices por `(userId, createdAt)` y por `(userId, readAt)`.
- **T1.1-R3** (Ubicuo) `ScheduledService` deberá incluir `collectionNotifiedAt` opcional, mapeado a `collection_notified_at`.
- **T1.1-R4** (Ubicuo) La migración no deberá modificar datos existentes.

### T1.2. Tipos compartidos

- **T1.2-R1** (Ubicuo) `CollectionEvidenceDischarge` deberá incluir `disposalCellName: string | null`.
- **T1.2-R2** (Ubicuo) `@repo/shared` deberá exportar `ClientPortalNotification`, `ClientPortalNotificationList` (`items` + `unreadCount`) y `ClientPortalService`.
- **T1.2-R3** (Ubicuo) `packages/shared` deberá compilar y ser consumido por api y web sin errores de tipos.

---

## Fase 2 — Celda de disposición en el reporte

### T2.1. Celda por residuo

- **T2.1-R1** (Ubicuo) `route-scheduling` deberá declarar un puerto que, dado un servicio de solicitud, devuelva la celda de disposición por residuo.
- **T2.1-R2** (Ubicuo) El adaptador de `bioger-360` deberá resolver la celda de cada residuo desde el `WasteRequestItem` de la solicitud con ese residuo.
- **T2.1-R3** (Evento) Cuando el servicio sea de ruta fija, el sistema deberá usar la celda de disposición de la ruta.
- **T2.1-R4** (No deseado) Si no se encuentra celda para un residuo, entonces el sistema deberá devolver `null` para ese residuo sin fallar.
- **T2.1-R5** (Ubicuo) `route-scheduling` no deberá importar código de `bioger-360`.

### T2.2. Reporte con celda

- **T2.2-R1** (Ubicuo) `CollectionEvidenceService` deberá llenar `disposalCellName` en cada descarga, resolviendo varios servicios en un número fijo de consultas.
- **T2.2-R2** (Ubicuo) `CollectionEvidenceDetails` deberá mostrar, por residuo recolectado, el tipo de residuo, la celda de disposición, la cantidad y la unidad de medida.
- **T2.2-R3** (No deseado) Si `disposalCellName` es `null`, entonces la vista deberá mostrar "—" en la celda.
- **T2.2-R4** (Ubicuo) La interfaz deberá decir "Celda de disposición", nunca "sede".

---

## Fase 3 — Aviso al registrar la recolección

### T3.1. Correo

- **T3.1-R1** (Ubicuo) `MailPort` deberá exponer `sendCollectionRecordedEmail(to, details, context)` y encolarlo como un `MailJob` tipado, igual que los demás correos.
- **T3.1-R2** (Ubicuo) El correo deberá tener el asunto "Recolección realizada – Servicio <n.º>" y mostrar el nombre del cliente, la fecha y hora de recolección, el n.º de manifiesto y una tabla con tipo de residuo, celda de disposición, cantidad y unidad.
- **T3.1-R3** (Ubicuo) El correo deberá incluir el botón "Ver reporte" con la URL `${WEB_URL}/portal/<wasteRequestId>`.
- **T3.1-R4** (Ubicuo) El envío deberá quedar en `EmailLog` con `organizationId` y `clientId`.
- **T3.1-R5** (Ubicuo) La plantilla deberá usar `email-layout.ts` con la marca vigente.

### T3.2. Disparo desde el registro

- **T3.2-R1** (Evento) Cuando el conductor registre la recolección y el servicio quede en `PENDIENTE_INGRESO` o `EJECUTADO`, el sistema deberá llamar al puerto de aviso con el servicio, el cliente, la solicitud si existe, la fecha y hora, el manifiesto y las descargas con celda.
- **T3.2-R2** (No deseado) Si el servicio ya tiene `collectionNotifiedAt`, entonces el sistema no deberá avisar de nuevo.
- **T3.2-R3** (Evento) Cuando el aviso se procese, el sistema deberá guardar `collectionNotifiedAt` en el servicio.
- **T3.2-R4** (No deseado) Si el aviso falla, entonces el sistema deberá registrar el error en el log y responder al conductor como si el registro hubiera sido normal.
- **T3.2-R5** (No deseado) Si el servicio no tiene `clientId`, entonces el sistema no deberá avisar.

### T3.3. Adaptador de aviso

- **T3.3-R1** (Ubicuo) El adaptador deberá tomar como destinatarios a los usuarios con `ClientPortalAccount` del cliente en la organización del servicio.
- **T3.3-R2** (Evento) Cuando haya destinatarios, el adaptador deberá crear una `ClientPortalNotification` por usuario, con título "Recolección realizada" y texto "Servicio <n.º> · <fecha y hora>".
- **T3.3-R3** (Estado) Mientras el servicio venga de una solicitud, el adaptador deberá además encolar el correo a cada destinatario.
- **T3.3-R4** (Estado) Mientras el servicio sea de ruta fija, el adaptador no deberá enviar correo.
- **T3.3-R5** (No deseado) Si el cliente no tiene usuarios del portal, entonces el adaptador no deberá crear notificaciones ni enviar correos, y no deberá fallar.

---

## Fase 4 — Notificaciones del portal

### T4.1. API

- **T4.1-R1** (Ubicuo) `GET /api/client-portal/notifications` deberá devolver las últimas 30 notificaciones del usuario, de la más reciente a la más antigua, y `unreadCount`.
- **T4.1-R2** (Evento) Cuando se llame `PATCH /api/client-portal/notifications/:id/read`, el sistema deberá guardar `readAt` si estaba vacío.
- **T4.1-R3** (Evento) Cuando se llame `PATCH /api/client-portal/notifications/read-all`, el sistema deberá marcar como leídas todas las notificaciones no leídas del usuario.
- **T4.1-R4** (No deseado) Si la notificación no es del usuario, entonces el sistema deberá responder 404.
- **T4.1-R5** (Ubicuo) Los endpoints deberán usar `@Roles(['client'])`.

### T4.2. Campana

- **T4.2-R1** (Ubicuo) El encabezado del portal deberá mostrar una campana con el número de notificaciones sin leer, oculto cuando sea 0.
- **T4.2-R2** (Ubicuo) La campana deberá consultar las notificaciones al cargar, cada 60 s y al volver el foco a la ventana.
- **T4.2-R3** (Evento) Cuando el usuario haga clic en una notificación, el sistema deberá marcarla como leída y navegar a `/portal/<wasteRequestId>` si existe, o a `/portal/servicios/<scheduledServiceId>` si no.
- **T4.2-R4** (Ubicuo) La lista deberá tener la acción "Marcar todas como leídas" y un estado vacío.
- **T4.2-R5** (Ubicuo) La campana deberá tener `aria-label` con el número de no leídas y objetivos táctiles de al menos 44 px.

---

## Fase 5 — Mis servicios

### T5.1. API

- **T5.1-R1** (Ubicuo) `route-scheduling` deberá exponer un servicio de solo lectura que liste y obtenga servicios por cliente, con número, fecha, estado, ruta fija o solicitud de origen y residuos programados.
- **T5.1-R2** (Ubicuo) `GET /api/client-portal/services?tab=activos` deberá devolver los servicios del cliente en `PROGRAMADO`, `CONFIRMADO`, `EN_RUTA`, `RECOLECTANDO` o `PENDIENTE_INGRESO`, ordenados por fecha ascendente.
- **T5.1-R3** (Ubicuo) `GET /api/client-portal/services?tab=realizados` deberá devolver los servicios `EJECUTADO` de los últimos 90 días, ordenados por fecha descendente.
- **T5.1-R4** (Ubicuo) `GET /api/client-portal/services/:id` deberá devolver el servicio con su solicitud asociada (id, consecutivo, estado) si existe y su `collectionEvidence` o `null`.
- **T5.1-R5** (Ubicuo) `GET /api/client-portal/services/:id/collection-evidence/photos/:photoId` deberá servir la foto con `Cache-Control: private`.
- **T5.1-R6** (No deseado) Si el servicio no es de un cliente del usuario, está cancelado o no existe, entonces el sistema deberá responder 404.

### T5.2. Web

- **T5.2-R1** (Ubicuo) `/portal/servicios` deberá mostrar las pestañas "Activos" y "Realizados" con n.º de servicio, fecha, origen (consecutivo de la solicitud o nombre de la ruta fija), estado y residuos.
- **T5.2-R2** (Ubicuo) `/portal/servicios/$serviceId` deberá mostrar estado, fecha, origen y, si hay recolección, el reporte con `CollectionEvidenceDetails` (`showClient={false}`).
- **T5.2-R3** (Opcional) Donde el servicio venga de una solicitud, el detalle deberá mostrar el enlace "Ver solicitud".
- **T5.2-R4** (Ubicuo) `PortalSidebar` deberá incluir "Mis servicios", y el breadcrumb deberá mostrar "Servicios".
- **T5.2-R5** (Ubicuo) Las páginas deberán tener estados de carga, vacío, error y no encontrado, y verse bien a 360 px de ancho.

---

## Fase 6 — Verificación

### T6.1. Verificación automática

- **T6.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint` deberán terminar sin errores.
- **T6.1-R2** (Ubicuo) Solo se deberán actualizar las pruebas existentes que se rompan; no se escriben pruebas nuevas.

### T6.2. Revisión manual

- **T6.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–10 de la spec.
