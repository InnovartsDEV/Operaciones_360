# Plan: cartera de la solicitud siempre actualizada

Spec: [spec.md](./spec.md)

## Fase 1 — Backend: refresco de la foto
- [x] 1.1 Crear en `waste-requests.service.ts` el método que consulta cartera (`fresh: true`) y guarda `carteraHasOverdue`, `carteraCheckFailed` y `carteraCheckedAt` sin tocar estado ni motivo; respeta las reglas de falla, sin `clientId` y estado final.
- [x] 1.2 Exponer `POST :id/refresh-cartera` (permiso `wasteRequest:update`) que devuelve la solicitud actualizada.
- [x] 1.3 Hacer que `checkCarteraForScheduling` y `confirmScheduling` guarden su resultado con el mismo método (en `confirmScheduling`, antes del 409).

## Fase 2 — Frontend: pestaña Historial
- [x] 2.1 Rediseñar la sección "Cartera" con los estados Vencida / Al día / No se pudo verificar y la fila "Última verificación".
- [x] 2.2 Agregar el botón "Verificar ahora" (con `can('wasteRequest', 'update')`) y la invalidación de las consultas de solicitudes tras el refresco.
- [x] 2.3 Disparar el refresco automático una vez al abrir el detalle y mostrar la alerta cuando hay cartera vencida y la solicitud no está `BLOQUEADA`.

## Fase 3 — Pruebas
- [x] 3.1 Pruebas unitarias del servicio (refresco y write-through).

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–12.
