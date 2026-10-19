# Plan: evidencias de recolección en el detalle de pesaje y el portal del cliente

Spec: [spec.md](./spec.md)

## Fase 1 — Shared
- [x] 1.1 Agregar la acción `viewEvidence` a `scheduledService` en `customStatement` y `adminPermissions` de `packages/shared/src/access-control.ts`.
- [x] 1.2 Crear tipos `CollectionEvidence`, `CollectionEvidencePhoto`, `WeighingTripEvidence` y el campo `collectionEvidence` en el detalle de solicitud del portal; reconstruir `packages/shared`.

## Fase 2 — API: lectura compartida
- [x] 2.1 Servicio de lectura de evidencia en `route-scheduling` (resultado + descargas + fotos por servicio, y archivo por foto), solo lectura, exportado por el módulo.
- [x] 2.2 `WeighingController`: `GET trips/:tripId/evidence` y `GET trips/:tripId/evidence/:serviceId/photos/:photoId` con `scheduledService:viewEvidence`, pertenencia viaje → servicio → foto y aislamiento por organización.
- [x] 2.3 Portal del cliente: puerto/adaptador en `scheduling-integration` (o servicio exportado) que resuelve la evidencia por `WasteRequest.scheduledServiceId`; `collectionEvidence` en `GET waste-requests/:id` y endpoint `waste-requests/:id/collection-evidence/photos/:photoId` con validación de `clientId`.

## Fase 3 — Frontend
- [x] 3.1 Crear `EvidenceGallery` (miniaturas, `Dialog` con imagen completa y botón "Descargar", `credentials: 'include'`).
- [x] 3.2 Cliente API + query hook de evidencia de viaje y helpers de URL de foto (admin y portal).
- [x] 3.3 `WeighingTab.tsx`: sección "Evidencias de recolección" por servicio en el diálogo "Ver detalle", lazy y condicionada a `can('scheduledService','viewEvidence')`; estado "Sin evidencias registradas".
- [x] 3.4 Portal del cliente: sección de evidencias en el detalle de la solicitud, solo cuando existan fotos.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` sin errores nuevos (sin specs nuevos).
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–11.
