# Plan: Notificación de recolección al cliente y servicios en el portal

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos
- [x] 1.1 Migración: tabla `client_portal_notifications` y columna `scheduled_services.collection_notified_at`.
- [x] 1.2 Tipos compartidos: `disposalCellName` en `CollectionEvidenceDischarge`, `ClientPortalNotification`, `ClientPortalNotificationList` y `ClientPortalService`.

## Fase 2 — Celda de disposición en el reporte (API + web)
- [x] 2.1 Puerto de `route-scheduling` para la celda por residuo de un servicio, con su adaptador en `bioger-360` (ítem de la solicitud) y respaldo con la celda de la ruta fija.
- [x] 2.2 `CollectionEvidenceService` llena `disposalCellName`; `CollectionEvidenceDetails` lo muestra.

## Fase 3 — Aviso al registrar la recolección (API)
- [x] 3.1 Correo `sendCollectionRecordedEmail` en el módulo de correo (puerto, job, cola, processor, adaptador nodemailer y plantilla).
- [x] 3.2 Puerto de aviso de recolección en `route-scheduling` y llamada desde `recordCollection`, una sola vez por servicio y sin romper el registro si falla.
- [x] 3.3 Adaptador en `bioger-360`: destinatarios del portal, notificación por usuario y correo solo para servicios de solicitud.

## Fase 4 — Notificaciones del portal
- [x] 4.1 API: listar, marcar una como leída y marcar todas como leídas.
- [x] 4.2 Web: campana en el encabezado del portal con contador, lista y navegación al reporte.

## Fase 5 — Mis servicios
- [x] 5.1 API: servicio de lectura en `route-scheduling` y endpoints del portal (lista por pestaña, detalle y foto de evidencia).
- [x] 5.2 Web: `/portal/servicios`, `/portal/servicios/$serviceId`, ítem en el menú y breadcrumb.

## Fase 6 — Verificación
- [x] 6.1 `pnpm check-types`, `pnpm --filter api test` (actualizando las pruebas existentes afectadas) y `pnpm --filter web lint` sin errores.
- [x] 6.2 Revisión manual del usuario: criterios de aceptación 1–10.
