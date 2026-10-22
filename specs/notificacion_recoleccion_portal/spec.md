# Notificación de recolección al cliente y servicios en el portal

## Historia de usuario

Cuando el conductor registra la recolección de un servicio desde su portal, el cliente no se entera: tiene que entrar al portal o escanear el QR del tiquete. Se necesita que el sistema le avise de forma automática y que, desde el aviso, pueda ver el reporte de su recolección: tipo de residuo, celda de disposición, cantidad recolectada, unidad de medida y fecha y hora de recolección. Además, el portal debe mostrar, aparte de "Mis solicitudes", los servicios que el cliente tiene activos, incluidos los de ruta fija.

## Contexto técnico (estado actual)

- El conductor registra la recolección en `DriverPortalService.recordCollection` (`apps/api/src/modules/route-scheduling/driver-portal/application/driver-portal.service.ts`). Guarda `ScheduledServiceResult` (manifiesto, `recordedAt`), las descargas `ScheduledServiceDischarge` (residuo, cantidad, unidad) y las fotos, y deja el servicio en `PENDIENTE_INGRESO` si el vehículo requiere pesaje, o en `EJECUTADO` si no. No notifica a nadie.
- El reporte ya existe: `CollectionEvidenceService` (`route-scheduling/scheduled-services/application/collection-evidence.service.ts`) arma `CollectionEvidence` (`@repo/shared`, `entities/collection-evidence.ts`) con fecha y hora, resultado, manifiesto, descargas (residuo, cantidad, unidad) y fotos. El portal lo muestra en el detalle de la solicitud (`PortalEvidenceSection` → `CollectionEvidenceDetails`) y en `/portal/pesajes/:tripId`.
- **Celda de disposición**: va asociada al residuo. En una solicitud, cada `WasteRequestItem` tiene su residuo y su celda (`disposalSiteId`, derivada de `TratamientoTipoResiduo`). En una ruta fija, la celda es `FixedRoute.disposalSiteId`. `CollectionEvidenceDischarge` hoy no trae la celda; el adaptador `waste-request-client-final-destination.adapter.ts` (puerto `client-final-destination.port.ts`) devuelve las celdas de una solicitud pero sin relacionarlas con el residuo.
- Correo: `MailPort` encola en BullMQ y registra cada envío en `EmailLog` (con `clientId` opcional). `route-scheduling` envía correos solo a través de `SchedulingNotificationPort` (`route-scheduling/domain/ports/scheduling-notification.port.ts`), implementado en `bioger-360/scheduling-integration/adapters/mail-scheduling-notification.adapter.ts`. `route-scheduling` no importa nada de `bioger-360`.
- Destinatarios: `ClientPortalAccount` relaciona `clientId` con los usuarios (`userId`) del portal.
- `ScheduledService` tiene `clientId`, `serviceNumber`, `serviceDate`, `status`, `fixedRouteId`/`fixedRouteStopId` (ruta fija) y `externalRequestId` (solicitud). La solicitud apunta al servicio con `WasteRequest.scheduledServiceId`.
- Portal de clientes: layout `apps/web/src/routes/portal.tsx`, menú `components/portal/PortalSidebar.tsx` (Mis solicitudes, Certificados, Informes). No hay notificaciones dentro del portal. El portal de conductores sí lista "notificaciones", pero leyendo `EmailLog`, sin estado de leída.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Momento del aviso | Cuando el servicio pasa a `PENDIENTE_INGRESO` al registrar el conductor la recolección |
| Canales por origen | **Solicitud**: correo + notificación en el portal. **Ruta fija**: solo notificación en el portal |
| Destinatarios | Los usuarios del portal del cliente (`ClientPortalAccount` del `clientId` del servicio). No se usa `Client.email` |
| Notificación en el portal | Campana en el encabezado del portal con contador de no leídas y lista desplegable; al hacer clic se marca como leída y abre el reporte |
| Celda de disposición | Se muestra por residuo, con el nombre "Celda de disposición" (nunca "sede") |
| Servicios en el portal | Además de "Mis solicitudes", sección "Mis servicios" con los servicios activos del cliente, de solicitud y de ruta fija |

## Decisiones adicionales (a validar si no convienen)

- **Vehículos sin pesaje**: si el vehículo no requiere pesaje, el servicio pasa directo a `EJECUTADO` sin pasar por `PENDIENTE_INGRESO`. En ese caso también se notifica, porque la recolección quedó registrada igual.
- **Un solo aviso por servicio**: si el registro se repite o se corrige, no se envía un segundo aviso. El servicio guarda la fecha del aviso (`collectionNotifiedAt`).
- **Fallo del aviso**: si falla el correo o la notificación, el registro de la recolección del conductor no falla. El error se registra en el log.
- **Servicio sin cliente o cliente sin portal**: no se notifica y no hay error.
- **Celda por residuo**: en una solicitud, la celda de cada residuo descargado es la del ítem de la solicitud con ese residuo. En una ruta fija, es la celda de la ruta. Si no se encuentra, se muestra "—".
- **Contenido del correo**: asunto "Recolección realizada – Servicio <n.º>", saludo con el nombre del cliente, fecha y hora de recolección, n.º de manifiesto, tabla con residuo, celda de disposición, cantidad y unidad, y botón "Ver reporte" que abre `${WEB_URL}/portal/<wasteRequestId>`. Sin fotos adjuntas: se ven en el portal.
- **Notificación en el portal**: título "Recolección realizada", texto "Servicio <n.º> · <fecha y hora>". Si viene de solicitud, abre `/portal/<wasteRequestId>`; si es de ruta fija, abre `/portal/servicios/<serviceId>`.
- **Datos de la notificación**: tabla nueva `ClientPortalNotification`, una fila por usuario destinatario, con `readAt`. La campana muestra las últimas 30 y el contador de no leídas; tiene la acción "Marcar todas como leídas". Se consulta cada 60 s y al enfocar la ventana (sin websockets).
- **"Mis servicios"**: dos pestañas. **Activos** muestra los servicios en `PROGRAMADO`, `CONFIRMADO`, `EN_RUTA`, `RECOLECTANDO` o `PENDIENTE_INGRESO`. **Realizados** muestra `EJECUTADO` de los últimos 90 días. No se muestran los cancelados. Cada fila lleva n.º de servicio, fecha, origen (solicitud con su consecutivo, o nombre de la ruta fija), estado y residuos programados.
- **Detalle de servicio** `/portal/servicios/:serviceId`: estado, fecha, origen y, si ya hay recolección, el reporte con `CollectionEvidenceDetails`. Si viene de solicitud, lleva un enlace "Ver solicitud".
- **Acceso**: solo los servicios cuyo `clientId` sea de las cuentas del usuario en esa organización. Si no, 404.
- **Límites**: `route-scheduling` publica un puerto nuevo `COLLECTION_NOTIFICATION_PORT` (o un método nuevo en `SchedulingNotificationPort`) con los datos de la recolección, y expone un servicio de solo lectura de servicios por cliente. `bioger-360` implementa el puerto (resuelve destinatarios, decide el canal según si hay solicitud y escribe la notificación) y consume el servicio de lectura.

## Alcance funcional

### 1. Celda de disposición en el reporte (API + web)
- `CollectionEvidenceDischarge` gana `disposalCellName: string | null`.
- `CollectionEvidenceService` resuelve la celda por residuo (solicitud: ítem con ese residuo; ruta fija: celda de la ruta) a través de un puerto de `route-scheduling` que implementa `bioger-360`.
- `CollectionEvidenceDetails` muestra cada residuo como "Residuo · Celda de disposición · cantidad unidad". Así aparece en el detalle de la solicitud, en el pesaje y en las vistas internas que ya lo usan.

### 2. Aviso al registrar la recolección (API)
- En `recordCollection`, después de guardar el resultado, se llama al puerto de notificación con el servicio, el cliente, la solicitud (si hay), la fecha y hora, el manifiesto y las descargas con celda.
- El adaptador de `bioger-360` busca los usuarios del portal del cliente, crea una `ClientPortalNotification` por usuario y, si el servicio viene de una solicitud, encola el correo `sendCollectionRecordedEmail` a cada usuario (registrado en `EmailLog` con `clientId`).
- Se marca `ScheduledService.collectionNotifiedAt` para no repetir el aviso.

### 3. Notificaciones del portal (API + web)
- Migración: tabla `client_portal_notifications` (`organizationId`, `clientId`, `userId`, `type`, `title`, `body`, `scheduledServiceId`, `wasteRequestId?`, `readAt?`, `createdAt`) y columna `scheduled_services.collection_notified_at`.
- `GET /api/client-portal/notifications` (últimas 30 + `unreadCount`), `PATCH /api/client-portal/notifications/:id/read` y `PATCH /api/client-portal/notifications/read-all`, con `@Roles(['client'])` y filtrados por `userId`.
- Campana en el encabezado de `portal.tsx` (componente nuevo en `components/portal/`) con contador, lista, estado vacío y "Marcar todas como leídas".

### 4. Mis servicios (API + web)
- `GET /api/client-portal/services?tab=activos|realizados`, `GET /api/client-portal/services/:id` y `GET /api/client-portal/services/:id/collection-evidence/photos/:photoId`, con `@Roles(['client'])`.
- Rutas web `/portal/servicios` y `/portal/servicios/$serviceId`, ítem "Mis servicios" en `PortalSidebar`, breadcrumb "Servicios".

### 5. Accesibilidad y responsive
- Primero móvil: una columna a 360 px, objetivos táctiles de 44 px, campana con `aria-label` y contador anunciado ("3 notificaciones sin leer").
- Fechas en `es-CO` y hora de Colombia, igual que el resto del portal.

## Fuera de alcance
- Push del navegador, SMS o WhatsApp.
- Websockets o tiempo real (se consulta cada cierto tiempo).
- Otros tipos de notificación en la campana (cotización, cartera, etc.). La tabla tiene `type` para agregarlos después.
- Aviso al finalizar el pesaje en báscula o con el peso neto.
- Preferencias del cliente para apagar los avisos.

## Criterios de aceptación
1. Cuando el conductor registra la recolección de un servicio de **solicitud**, cada usuario del portal del cliente recibe un correo y ve una notificación nueva en la campana.
2. Cuando el conductor registra la recolección de un servicio de **ruta fija**, cada usuario del portal del cliente ve la notificación en la campana y **no** recibe correo.
3. El correo y el reporte muestran el tipo de residuo, la celda de disposición, la cantidad, la unidad de medida y la fecha y hora de recolección.
4. Al hacer clic en la notificación, esta se marca como leída y abre el detalle de la solicitud o el detalle del servicio de ruta fija, con el reporte.
5. Registrar de nuevo la misma recolección no genera un segundo aviso.
6. Si falla el correo, la recolección del conductor queda registrada igual.
7. "Mis servicios" muestra los servicios activos del cliente, de solicitud y de ruta fija, y en "Realizados" los ejecutados de los últimos 90 días.
8. Un cliente no ve servicios, notificaciones ni fotos de otro cliente (API 404).
9. El detalle de la solicitud muestra la celda de disposición de cada residuo recolectado.
10. La campana y "Mis servicios" se usan bien en un celular de 360 px.

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma` + migración
- `packages/shared/src/entities/collection-evidence.ts` y tipos nuevos (`ClientPortalNotification`, `ClientPortalService`)
- `apps/api/src/modules/route-scheduling/` (`driver-portal.service.ts`, `collection-evidence.service.ts`, puertos en `domain/ports/`, servicio de lectura de servicios por cliente)
- `apps/api/src/modules/bioger-360/scheduling-integration/adapters/` (adaptador de aviso y de celda por residuo)
- `apps/api/src/modules/bioger-360/client-portal/` (servicios y controladores de notificaciones y servicios)
- `apps/api/src/modules/mail/` (`mail.port.ts`, `mail-job.ts`, `mail-queue.adapter.ts`, `mail.processor.ts`, `nodemailer-mail.adapter.ts`, plantilla)
- `apps/web/src/routes/portal.tsx`, `routes/portal/servicios.tsx`, `routes/portal/servicios.$serviceId.tsx`, `components/portal/PortalSidebar.tsx`, componente nuevo de campana, `components/CollectionEvidenceDetails.tsx`, `lib/portal.ts`

## Pruebas esperadas
- Sin pruebas unitarias nuevas: actualizar solo las existentes que se rompan (`driver-portal.service.spec.ts`, `collection-evidence`, adaptador de correo) y verificar con `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint`.
- Verificación manual del usuario: registrar una recolección de solicitud y una de ruta fija desde el portal de conductores, y revisar el correo, la campana, el reporte y "Mis servicios" con un usuario cliente.
