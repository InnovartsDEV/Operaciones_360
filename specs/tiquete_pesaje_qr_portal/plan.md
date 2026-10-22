# Plan: QR del tiquete de pesaje hacia el portal de clientes

Spec: [spec.md](./spec.md)

## Fase 1 — QR en el tiquete (API)
- [x] 1.1 Agregar `verificationUrl` a `TicketData` y armarla en `DisposalTripTicketService` con `WEB_URL` + `/portal/pesajes/<tripId>`.
- [x] 1.2 Instalar la librería de QR y dibujar el QR con su texto guía en `PdfkitTicketRenderer`, en entrada y salida, ajustando el alto.

## Fase 2 — Resumen para el cliente (API)
- [x] 2.1 Esquema compartido `ClientPortalWeighing` en `@repo/shared`.
- [x] 2.2 Método de solo lectura exportado por `route-scheduling` que devuelve el viaje con sus entries y los nombres resueltos (vehículo, conductor, residuo, origen, tratamiento, sitio).
- [x] 2.3 Servicio y endpoint `GET /api/client-portal/weighings/:tripId` con filtro por cuentas del cliente, `sharedTrip`, solicitudes asociadas, evidencia de recogida por servicio y 404.
- [x] 2.4 Endpoint de foto `GET /api/client-portal/weighings/:tripId/services/:scheduledServiceId/photos/:photoId` con validación de pertenencia.

## Fase 3 — Página del portal (web)
- [x] 3.1 Ruta `/portal/pesajes/$tripId` con el resumen, el aviso de viaje compartido, los enlaces a solicitudes y los estados de carga, error y no encontrado.
- [x] 3.2 Evidencias de la recolección por servicio reutilizando `CollectionEvidenceDetails` con la URL de foto del pesaje.
- [x] 3.3 Breadcrumb "Pesaje" en `portal.tsx` y verificación del regreso tras el login con `redirect`.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter api test` (actualizando las pruebas existentes afectadas) y `pnpm --filter web lint` sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–11, escaneando el tiquete impreso.
