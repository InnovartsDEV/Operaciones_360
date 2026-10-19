# Evidencias fotográficas de recolección en el detalle de pesaje y el portal del cliente

## Historia de usuario

El conductor ya registra hasta 5 fotografías como evidencia de la recolección (`specs/evidencias_recoleccion`), pero solo él puede verlas en el portal del conductor. El líder logístico y los usuarios autorizados necesitan consultar esas fotos desde el **detalle del viaje de pesaje**, y el cliente desde el **detalle de su solicitud** en el portal, siempre relacionadas con el servicio, el cliente, la fecha y el registro de recolección. Las evidencias no se pierden: el historial se conserva.

## Contexto técnico (estado actual)

- Persistencia: `ScheduledServiceResult` (1:1 con `ScheduledService`, `onDelete: Restrict`) con `executionResult`, `servicesAttendedCount`, `manifestNumber`, `recordedAt`, `recordedByMemberId`; `ScheduledServiceDischarge` (residuo, cantidad, unidad) y `ScheduledServiceResultPhoto` (`storagePath`, `mimeType`, `position`, `onDelete: Restrict`). El resultado no tiene campo de observaciones libres.
- Lectura de fotos: solo `GET /api/driver-portal/services/:id/collection/photos/:photoId` (rol conductor, valida que el servicio sea suyo) vía `DriverPortalService.getCollectionPhoto`. `FileStorageService` entrega la ruta absoluta.
- Pesaje: `WeighingTab.tsx` abre el diálogo "Ver detalle" (`detailTrip: DisposalTrip`); cada `DisposalTripEntry` trae `scheduledServiceId`, `clientId`, `clientName`, `manifestNumber`. Un viaje agrupa varios servicios.
- Permisos: `packages/shared/src/access-control.ts` es el catálogo único (receta sobre `customStatement`). Existen `scheduledService: [..., 'recordResult']` y `weighing: ['read','registerEntry','registerExit']`. El rol "líder logístico" es un rol personalizado de la organización; los roles integrados son `admin`, `member`, `comercial` y `bascula`.
- Portal del cliente: `client-portal.controller.ts` (`@Roles(['client'])`), con `GET waste-requests/:id`. `WasteRequest.scheduledServiceId` enlaza solicitud y servicio programado.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Ubicación administración | Solo el diálogo "Ver detalle" de `WeighingTab` |
| Agrupación | Por entrada/servicio del viaje: bajo cada servicio van sus datos y sus miniaturas |
| Permiso | Permiso nuevo en el catálogo compartido, asignable a roles personalizados |
| Cliente | Sí, en el detalle de su solicitud del portal (vía `WasteRequest.scheduledServiceId`), solo lectura |
| Metadatos | Cliente y servicio, fecha/hora de recolección, observaciones/cantidad |
| Visor | Miniatura abre la imagen completa en diálogo, con botón de descarga |
| Historial | Solo conservar: las evidencias no se editan ni se borran; sin auditoría de consulta ni notificaciones nuevas |

## Decisiones adicionales (a validar si no convienen)

- **Permiso**: nueva acción `viewEvidence` en el recurso existente `scheduledService` (`scheduledService:viewEvidence`), siguiendo la receta del catálogo. Se otorga a `admin` por defecto; `member`, `comercial` y `bascula` no la reciben (el líder logístico la obtiene editando su rol personalizado). El permiso solo gobierna el endpoint de evidencias; `weighing:read` sigue gobernando el resto del detalle.
- **Carga**: las evidencias no se agregan al payload de `weighing:read`. El diálogo de detalle consulta un endpoint propio al abrirse y solo si el usuario tiene `scheduledService:viewEvidence`; sin el permiso, la sección no se renderiza.
- **Endpoints administración** (org-scoped, `@MemberHasPermission({ scheduledService: ['viewEvidence'] })`):
  - `GET /api/weighing/trips/:tripId/evidence` → una lista por entrada del viaje.
  - `GET /api/weighing/trips/:tripId/evidence/:serviceId/photos/:photoId` → binario de la imagen; valida que `serviceId` pertenezca a una entrada del viaje y la foto al resultado de ese servicio.
- **Contrato de evidencia por servicio** (`CollectionEvidence`, en `@repo/shared`): `scheduledServiceId`, `serviceNumber`, `clientName`, `executionResult`, `recordedAt`, `servicesAttendedCount`, `manifestNumber`, `discharges` (residuo, cantidad, unidad) y `photos: { id; mimeType }[]`. Un servicio sin resultado devuelve `collection: null`.
- **Portal cliente**: `GET /api/client-portal/waste-requests/:id` incorpora `collectionEvidence: CollectionEvidence | null` (null si no hay servicio, resultado ni fotos) y se agrega `GET /api/client-portal/waste-requests/:id/collection-evidence/photos/:photoId`. El cliente solo ve fotos de solicitudes de su propio `clientId`; el contrato del portal omite datos internos (miembro que registró, rutas de disco).
- **Servicio de lectura compartido**: una única función en el módulo de scheduling lee resultado + fotos + archivo (reutilizando `FileStorageService`), consumida por el endpoint admin y, vía puerto/adaptador de `scheduling-integration` o servicio exportado, por el portal del cliente, respetando que `route-scheduling` nunca importa `bioger-360`.
- **Visor**: componente reutilizable `EvidenceGallery` (miniaturas + `Dialog` con imagen completa y botón "Descargar"), usado por el detalle de pesaje y por el portal del cliente. Imágenes cargadas con `credentials: 'include'` desde las URLs de los endpoints.
- **Sin evidencia**: si el servicio no tiene fotos, se muestra "Sin evidencias registradas" bajo ese servicio (no oculta el servicio).
- **Observaciones**: el resultado no guarda texto libre; "observaciones/cantidad" se cubre con resultado de ejecución, servicios atendidos, manifiesto y descargas (residuo + cantidad + unidad).

## Alcance funcional

### Shared
- Acción `viewEvidence` en `scheduledService` (`customStatement` y `adminPermissions`).
- Tipos `CollectionEvidence`, `CollectionEvidencePhoto` y `WeighingTripEvidence` (lista por servicio del viaje); campo `collectionEvidence` en el tipo del detalle de solicitud del portal. Reconstruir `packages/shared`.

### Backend
- Lectura de evidencia por servicio (resultado, descargas, fotos) y de archivo por foto, sin escritura.
- `WeighingController`: los dos endpoints de administración, con validación de pertenencia viaje → servicio → foto y aislamiento por organización.
- `ClientPortalController`/servicio: `collectionEvidence` en el detalle y el endpoint de foto, validando que la solicitud pertenezca al cliente.
- Respuesta de imagen con el `mimeType` guardado y `Cache-Control: private`.

### Frontend
- `EvidenceGallery` (miniaturas, visor ampliado, descarga).
- `WeighingTab`: sección "Evidencias de recolección" por servicio en el diálogo de detalle, con cliente, servicio, fecha/hora, manifiesto, cantidades y galería; consulta lazy y condicionada a `can('scheduledService','viewEvidence')`.
- Portal del cliente: sección de evidencias en el detalle de la solicitud con la misma galería, solo cuando existan fotos.
- `permissions.ts`/matriz de roles: la nueva acción aparece automáticamente en el formulario de roles (renderiza `customStatement`).

## Fuera de alcance
- Subir, editar, reordenar o borrar evidencias desde administración o portal cliente.
- Auditoría de consultas de evidencia y notificaciones al cliente (el "historial" se limita a conservar las fotos).
- Evidencias en el detalle de servicio programado, de rutas o de solicitudes de administración.
- Descarga masiva (ZIP) de evidencias, compresión o conversión de imágenes.
- Interruptor por cliente/servicio para ocultar evidencias al cliente.
- Cambios en el flujo de registro de recolección del conductor, pesaje, báscula o tiquete.

## Criterios de aceptación
1. Un usuario con `scheduledService:viewEvidence` ve en "Ver detalle" de un viaje, por cada servicio, sus evidencias con cliente, servicio, fecha/hora de recolección, manifiesto y cantidades.
2. Un usuario sin ese permiso no ve la sección ni puede llamar los endpoints (403).
3. Cada miniatura abre la imagen completa en un diálogo con botón de descarga que baja el archivo.
4. Un servicio sin resultado o sin fotos muestra "Sin evidencias registradas" y no rompe el detalle.
5. Un viaje con varios servicios muestra las evidencias agrupadas por servicio, sin mezclar fotos de otro servicio.
6. Pedir una foto con un `serviceId` que no pertenece al viaje, o un `photoId` que no pertenece a ese servicio, devuelve 404; un viaje de otra organización devuelve 404.
7. Un cliente ve las evidencias del servicio de su solicitud en el detalle del portal; no puede obtener fotos de solicitudes de otro cliente (404/403).
8. El portal del cliente no expone rutas de almacenamiento ni datos del miembro que registró.
9. Las evidencias de recolecciones ya registradas (incluidas las migradas con una sola foto) se muestran sin pasos adicionales.
10. El nuevo permiso aparece en la matriz de permisos de roles y puede asignarse a un rol personalizado de líder logístico; solo `admin` lo tiene por defecto.
11. Ninguna operación de esta funcionalidad crea, modifica ni elimina evidencias.
