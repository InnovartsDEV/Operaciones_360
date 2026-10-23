# Plan: Cierre automático de la solicitud al finalizar el pesaje

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Aviso desde route-scheduling
- [x] 1.1 Puerto `SERVICE_COMPLETION_PORT` con `onServicesCompleted`.
- [x] 1.2 Llamada desde `registerExit` y desde `confirmUnload` (viajes `ENTRADA_TARA`) cuando el viaje queda `FINALIZADO`, sin romper el flujo si falla.

## Fase 2 — Cierre en bioger-360
- [x] 2.1 `WasteRequestsService.closeForCompletedServices`: cierre condicionado a `PROGRAMADA`, motivo, `statusChangedAt` y auditoría.
- [x] 2.2 Adaptador en `scheduling-integration` y registro del puerto.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types`, `pnpm --filter api test` (actualizando las pruebas existentes afectadas) y lint de los archivos tocados sin errores.
- [ ] 3.2 Revisión manual del usuario: criterios de aceptación 1–7.
