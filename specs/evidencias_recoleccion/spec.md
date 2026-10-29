# Múltiples evidencias y formato WebP en el registro de recolección

## Historia de usuario

En el registro de recolección del portal del conductor (`CollectionRecordDialog`) hoy solo se puede subir **una** foto, y solo en JPG o PNG. El conductor necesita adjuntar **varias evidencias** de la recolección y poder usar imágenes **WebP**. La subida debe usar un componente de subida de archivos de estilo shadcn en lugar del `<input type="file">` plano.

## Contexto técnico (estado actual)

- Frontend: `apps/web/src/components/driver-portal/CollectionRecordDialog.tsx` guarda `photo: File | null` y renderiza un `Input type="file" accept="image/*" capture="environment"`. `canSubmit` exige `photo !== null`.
- Frontend: `apps/web/src/lib/driver-portal.ts` — `CollectionInput.photo: File`, `useRecordCollection` envía `FormData` con el campo `photo`; `collectionPhotoUrl(serviceId)` apunta a `GET /api/driver-portal/services/:id/collection/photo`.
- Frontend: `apps/web/src/components/driver-portal/ServiceStatus.tsx` muestra una sola miniatura si `collection.hasPhoto`.
- Shared: `packages/shared/src/entities/driver-portal.ts` — `DriverServiceCollection.hasPhoto: boolean`.
- Backend: `DriverPortalController.collection` usa `FileInterceptor('photo')`; `DriverPortalService.recordCollection` exige la foto y valida contra `ALLOWED_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png']` (mensaje "La foto debe ser una imagen JPG o PNG."); `getCollectionPhoto` devuelve la única foto.
- Persistencia: `ScheduledServiceResult.photoStoragePath` / `photoMimeType` (una foto por resultado). Consumen esas columnas `scheduled-service-result.entity.ts`, los puertos `scheduled-service-result.repository.port.ts` y `scheduled-service.repository.port.ts` (`CompleteWithResultInput`), y sus repos Prisma (`prisma-scheduled-service-result.repository.ts`, `prisma-scheduled-service.repository.ts`).
- Almacenamiento: `FileStorageService` (disco, nombre UUID + extensión original); `DriverPortalModule` registra Multer con `limits.fileSize = MAX_DOCUMENT_SIZE_BYTES` (10 MB). `ALLOWED_DOCUMENT_MIME_TYPES` (compartido con documentos de solicitudes y vehículo) **no** incluye WebP y no se toca.
- `apps/web/src/components/ui/` no tiene componente de subida de archivos y el registro oficial de shadcn tampoco trae uno.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Formatos de imagen | Se agrega WebP (`image/webp`) a los ya permitidos JPG y PNG |
| Cantidad | Múltiples evidencias por registro de recolección |
| UI de subida | Selector de imágenes mejorado (componente propio, sin componente shadcn externo) |
| Límites | Mínimo 1, máximo 5 evidencias por registro; 10 MB por archivo |
| Endpoint viejo | `GET .../collection/photo` se reemplaza por `.../collection/photos/:photoId` |

## Decisiones adicionales (a validar si no convienen)

- **Selector de imágenes**: shadcn oficial no trae componente de subida, así que se mejora la UI del selector con un componente propio `EvidenceUploader` en `apps/web/src/components/driver-portal/`, compuesto con `Button`, `Label` y primitivos existentes (zona de selección táctil grande, cuadrícula de miniaturas con botón de quitar, contador "n/5", errores por archivo). No se agrega nada de registros externos ni se escribe en `components/ui/`.
- **Modelo de datos**: tabla nueva `ScheduledServiceResultPhoto` (`scheduledServiceResultId`, `storagePath`, `mimeType`, `position`) en lugar de arreglos en columnas. Migración que copia la foto existente de cada resultado como fila con `position = 0` y luego elimina `photoStoragePath`/`photoMimeType`.
- **Contrato multipart**: el campo pasa de `photo` a `photos` (múltiples archivos, mismo nombre de campo).
- **Contrato de lectura**: `DriverServiceCollection.hasPhoto` se reemplaza por `photos: { id: string; mimeType: string }[]`; la imagen se sirve por `GET /api/driver-portal/services/:id/collection/photos/:photoId`. El endpoint viejo `collection/photo` se elimina (frontend y backend se despliegan juntos).
- **Atomicidad**: o se guardan todas las evidencias junto al resultado, o ninguna; ante error, se borran del disco todos los archivos subidos (hoy ya se hace con la única foto).
- **Validación en servidor**: cada archivo se valida por `mimetype` contra JPG/PNG/WebP; un archivo inválido rechaza todo el registro.
- **Cámara**: se conserva la opción de tomar foto con la cámara en móvil (`capture`), además de elegir de la galería.

## Alcance funcional

### Backend
- Esquema Prisma + migración de `ScheduledServiceResultPhoto` y backfill.
- Entidad, puertos y repos de resultado/servicio programado: pasar de una foto a lista de fotos.
- `DriverPortalController`: `FilesInterceptor('photos', 5)`; nuevo endpoint de lectura por `photoId`.
- `DriverPortalService`: validar 1–5 archivos, WebP permitido, limpieza de archivos ante error, `getCollectionPhoto(userId, serviceId, photoId)`.
- Mapeo del detalle de servicio: `collection.photos`.

### Shared
- `DriverServiceCollection.photos` en lugar de `hasPhoto`; reconstruir `packages/shared`.

### Frontend
- Crear `EvidenceUploader` (selector mejorado, miniaturas, quitar, contador, errores por archivo).
- `CollectionRecordDialog`: usar `EvidenceUploader`, validación de tipo/tamaño/cantidad, `canSubmit` exige ≥ 1.
- `driver-portal.ts`: `CollectionInput.photos: File[]`, `FormData` con `photos` repetido, `collectionPhotoUrl(serviceId, photoId)`.
- `ServiceStatus.tsx`: mostrar todas las evidencias (miniaturas que abren la imagen completa).

## Fuera de alcance
- Cambiar `ALLOWED_DOCUMENT_MIME_TYPES` ni la subida de documentos de vehículo, solicitudes o cotizaciones.
- Soportar HEIC/HEIF, PDF u otros formatos; compresión o conversión de imágenes en cliente o servidor.
- Editar, agregar o borrar evidencias después de confirmar la recolección.
- Vista de evidencias para administración o clientes (hoy solo existe en el portal del conductor).
- Cambios en `specs/servicios_atrasados/` ni en los archivos de programación semanal, `route-schedule.tsx`, `schedule-labels.ts` u otros que toquen otros agentes en paralelo.
- Cambios al flujo de pesaje, báscula o tiquete.

## Criterios de aceptación
1. El conductor puede adjuntar entre 1 y 5 evidencias en el registro de recolección.
2. Archivos JPG, PNG y WebP se aceptan; cualquier otro tipo se rechaza con mensaje claro, en cliente y en servidor.
3. Un archivo de más de 10 MB se rechaza con mensaje claro.
4. No se puede confirmar la recolección sin al menos una evidencia.
5. Se puede quitar una evidencia antes de confirmar.
6. Tras confirmar, el detalle del servicio muestra todas las evidencias y cada una abre la imagen completa.
7. Si el registro falla en el servidor, no quedan archivos huérfanos en disco ni filas de evidencia.
8. Las recolecciones ya registradas con una sola foto siguen mostrándola tras la migración.
9. Descarga de una evidencia de un servicio ajeno devuelve 404/403 como hoy.
10. El flujo de avance a `PENDIENTE_INGRESO`/`EJECUTADO` y la creación del viaje de disposición no cambian.
