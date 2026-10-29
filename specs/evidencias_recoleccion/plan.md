# Plan: múltiples evidencias y WebP en recolección

Spec: [spec.md](./spec.md)

## Fase 1 — Datos
- [x] 1.1 Agregar `ScheduledServiceResultPhoto` al esquema Prisma y migración con backfill de la foto existente y baja de `photoStoragePath`/`photoMimeType`.
- [x] 1.2 Adaptar entidad, puertos y repos Prisma de resultado y de `completeWithResult` a lista de fotos.

## Fase 2 — API
- [x] 2.1 Actualizar `DriverServiceCollection` en `packages/shared` (`photos` en lugar de `hasPhoto`) y reconstruir.
- [x] 2.2 `DriverPortalService.recordCollection`: 1–5 archivos, WebP permitido, limpieza de archivos ante error.
- [x] 2.3 `DriverPortalController`: `FilesInterceptor('photos', 5)` y endpoint `collection/photos/:photoId`; mapeo de `collection.photos` y `getCollectionPhoto`.
- [x] 2.4 Actualizar specs existentes (`driver-portal.service.spec.ts`, `prisma-scheduled-service-result.repository.spec.ts`) y cubrir WebP, múltiples y límites.

## Fase 3 — Frontend
- [x] 3.1 Crear `EvidenceUploader` en `apps/web/src/components/driver-portal/` (selector mejorado, miniaturas, quitar, contador, errores).
- [x] 3.2 `driver-portal.ts`: `photos: File[]`, `FormData` con `photos`, `collectionPhotoUrl(serviceId, photoId)`.
- [x] 3.3 `CollectionRecordDialog`: usar `EvidenceUploader`, `canSubmit` con ≥ 1.
- [x] 3.4 `ServiceStatus.tsx`: mostrar todas las evidencias.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` sin errores nuevos.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–10.
