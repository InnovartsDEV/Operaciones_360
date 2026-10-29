# Plan: Aprobación de la programación de entregas del cliente

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contratos compartidos
- [x] 1.1 Migración: enums `DeliveryProposalKind`/`DeliveryProposalStatus`, tablas de propuesta, viajes, residuos y contador, relaciones inversas, índice único parcial de "una pendiente a la vez", backfill de solicitudes `BLOQUEADA` con datos de entrega y borrado de `delivery_driver_id` y `delivery_time` (`delivery_date` se conserva como fecha estimada).
- [x] 1.2 `@repo/shared`: `schemas/delivery-proposal.ts` (propuesta, viaje con máximo 1, residuos, ajustes de aprobación, rechazo, cancelación, reemplazo, respuestas de lista/detalle/contador).
- [x] 1.3 `@repo/shared`: permiso `deliveryProposal` (`read`, `approve`) en el catálogo, `admin` y `comercial`.

## Fase 2 — API: núcleo de propuestas
- [x] 2.1 Submódulo `bioger-360/delivery-proposals`: creación (folio, validaciones de flota, contrato, residuos y una pendiente a la vez), lectura y cancelación.
- [x] 2.2 Aprobación por tipo (entrega de solicitud, adicional, recurrente) con ajustes, revalidación, actualización condicionada y auditoría; rechazo con motivo.
- [x] 2.3 Aprobación de reemplazos: actualizar servicio (entrega de solicitud y adicional) y terminar/crear ruta recurrente en `route-scheduling`, con 409 si ya no se puede cambiar.
- [x] 2.4 API interna `/api/delivery-proposals` (lista con filtros y paginación, contador, detalle con "Actual", aprobar, rechazar).

## Fase 3 — API: integración con los flujos actuales
- [x] 3.1 Aceptación de la cotización y revalidación: `applyClientDecision` crea propuesta `ENTREGA_SOLICITUD`; la revalidación ya no programa sola; "Proponer entrega" tras un rechazo.
- [x] 3.2 Portal: entregas adicionales y recurrentes crean propuestas; reemplazos; lista y cancelación de propuestas del cliente; pausar/reanudar/terminar con correo al comercial.
- [x] 3.3 Cancelación automática de propuestas pendientes al rechazar o cerrar la solicitud.
- [x] 3.4 Avisos: métodos nuevos de `MailPort` y plantillas (propuesta nueva, cancelada por el cliente, cambio de estado de recurrente, aprobada/rechazada al cliente) y campana del portal.
- [x] 3.5 Detalle de la solicitud (interno y portal) expone la propuesta vigente en lugar de `deliveryDriverId/Date/Time`.

## Fase 4 — Web interna
- [x] 4.1 Página `/delivery-proposals` (pestañas, filtros, tabla) con `requirePermission`, enlace en el menú COMERCIAL y contador de pendientes.
- [x] 4.2 `DeliveryProposalReviewForm`: datos, Actual/Propuesto, ajustes, aprobar y rechazar, solo lectura sin `approve`.
- [x] 4.3 Bloque "Programaciones del cliente" en el detalle de la solicitud.

## Fase 5 — Portal
- [x] 5.1 Aceptación y "Proponer entrega": textos nuevos y diálogo reutilizado.
- [x] 5.2 "Programaciones enviadas" en Entregas en planta (estados, motivo, aprobada con cambios, cancelar) y toasts de envío a aprobación.
- [x] 5.3 "Solicitar cambio" en servicios de entrega y rutas recurrentes, con insignia "Cambio en revisión".
- [x] 5.4 Detalle de la solicitud y línea de tiempo: "Esperando aprobación de Bioger." / rechazo con motivo.

## Fase 6 — Verificación
- [x] 6.1 `pnpm check-types`, `pnpm --filter api test` (actualizando solo las pruebas existentes afectadas) y lint de los archivos tocados sin errores.
- [ ] 6.2 Revisión manual del usuario: criterios de aceptación 1–11.
