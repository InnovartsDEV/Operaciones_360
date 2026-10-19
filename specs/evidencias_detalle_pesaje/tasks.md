# Requisitos EARS por tarea — Evidencias de recolección en el detalle de pesaje y el portal del cliente

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Shared

### T1.1. Permiso `viewEvidence`

- **T1.1-R1** (Ubicuo) `customStatement.scheduledService` deberá incluir la acción `viewEvidence`.
- **T1.1-R2** (Ubicuo) `adminPermissions` deberá incluir `scheduledService:viewEvidence`.
- **T1.1-R3** (Ubicuo) `memberPermissions`, `comercialPermissions` y los permisos de `bascula` no deberán incluir `viewEvidence`.
- **T1.1-R4** (Ubicuo) La matriz y el formulario de roles deberán mostrar la acción sin cambios de UI.

### T1.2. Tipos compartidos

- **T1.2-R1** (Ubicuo) `CollectionEvidence` deberá exponer `scheduledServiceId`, `serviceNumber`, `clientName`, `executionResult`, `recordedAt`, `servicesAttendedCount`, `manifestNumber`, `discharges` (residuo, cantidad, unidad) y `photos: { id; mimeType }[]`.
- **T1.2-R2** (Ubicuo) `WeighingTripEvidence` deberá representar una entrada por servicio del viaje con `collection: CollectionEvidence | null`.
- **T1.2-R3** (Ubicuo) El detalle de solicitud del portal deberá incluir `collectionEvidence: CollectionEvidence | null`.
- **T1.2-R4** (Ubicuo) Los tipos del portal no deberán incluir miembro que registró ni rutas de almacenamiento.
- **T1.2-R5** (Ubicuo) `packages/shared` deberá compilar y ser consumido por api y web sin errores de tipos.

---

## Fase 2 — API: lectura compartida

### T2.1. Servicio de lectura de evidencia

- **T2.1-R1** (Ubicuo) El servicio deberá devolver resultado, descargas y fotos ordenadas por `position` para un servicio programado.
- **T2.1-R2** (Ubicuo) El servicio deberá devolver la ruta absoluta y el `mimeType` de una foto vía `FileStorageService`.
- **T2.1-R3** (No deseado) Si el servicio no tiene resultado, entonces el servicio deberá devolver `null` sin lanzar error.
- **T2.1-R4** (No deseado) Si la foto no pertenece al resultado del servicio, entonces el servicio deberá lanzar 404.
- **T2.1-R5** (Ubicuo) El servicio no deberá crear, modificar ni eliminar resultados, fotos ni archivos.
- **T2.1-R6** (Ubicuo) `route-scheduling` no deberá importar código de `bioger-360`.

### T2.2. Endpoints de administración

- **T2.2-R1** (Ubicuo) `GET /api/weighing/trips/:tripId/evidence` deberá devolver una evidencia por cada entrada/servicio del viaje, sin mezclar fotos entre servicios.
- **T2.2-R2** (Ubicuo) `GET /api/weighing/trips/:tripId/evidence/:serviceId/photos/:photoId` deberá servir la imagen con el `mimeType` guardado y `Cache-Control: private`.
- **T2.2-R3** (No deseado) Si el usuario no tiene `scheduledService:viewEvidence`, entonces ambos endpoints deberán responder 403.
- **T2.2-R4** (No deseado) Si el viaje es de otra organización o no existe, entonces los endpoints deberán responder 404.
- **T2.2-R5** (No deseado) Si `serviceId` no pertenece a una entrada del viaje, o `photoId` no pertenece a ese servicio, entonces el endpoint de foto deberá responder 404.
- **T2.2-R6** (Evento) Cuando un servicio del viaje no tenga resultado o fotos, el sistema deberá devolverlo con `collection: null` o `photos: []` sin fallar.
- **T2.2-R7** (Ubicuo) `weighing:read` y el payload del detalle del viaje no deberán cambiar.

### T2.3. Portal del cliente

- **T2.3-R1** (Ubicuo) `GET /api/client-portal/waste-requests/:id` deberá incluir `collectionEvidence`, resuelto por `WasteRequest.scheduledServiceId`.
- **T2.3-R2** (Evento) Cuando la solicitud no tenga servicio, resultado ni fotos, el sistema deberá devolver `collectionEvidence: null`.
- **T2.3-R3** (Ubicuo) `GET /api/client-portal/waste-requests/:id/collection-evidence/photos/:photoId` deberá servir la imagen con su `mimeType` y `Cache-Control: private`, bajo `@Roles(['client'])`.
- **T2.3-R4** (No deseado) Si la solicitud pertenece a otro `clientId`, entonces ambos accesos deberán responder 404 o 403.
- **T2.3-R5** (Ubicuo) La respuesta del portal no deberá exponer rutas de almacenamiento ni el miembro que registró.
- **T2.3-R6** (Ubicuo) La integración deberá realizarse por puerto/adaptador de `scheduling-integration` o servicio exportado, sin que `route-scheduling` importe `bioger-360`.
- **T2.3-R7** (Ubicuo) Las evidencias de recolecciones ya registradas (incluidas las migradas con una sola foto) deberán mostrarse sin pasos adicionales.

---

## Fase 3 — Frontend

### T3.1. `EvidenceGallery`

- **T3.1-R1** (Ubicuo) El componente deberá renderizar una miniatura por foto recibida.
- **T3.1-R2** (Evento) Cuando el usuario haga clic en una miniatura, el sistema deberá abrir la imagen completa en un `Dialog`.
- **T3.1-R3** (Evento) Cuando el usuario pulse "Descargar", el sistema deberá descargar el archivo de la imagen.
- **T3.1-R4** (Ubicuo) Las imágenes deberán cargarse con `credentials: 'include'` desde la URL provista por el consumidor.
- **T3.1-R5** (Ubicuo) El componente no deberá ofrecer acciones de subir, editar, reordenar ni borrar.
- **T3.1-R6** (Ubicuo) El componente deberá ser reutilizable por pesaje y portal del cliente sin dependencias de ninguno.

### T3.2. Cliente API y hooks

- **T3.2-R1** (Ubicuo) Deberá existir un hook de consulta de evidencia de viaje que solo se ejecute cuando se habilite explícitamente.
- **T3.2-R2** (Ubicuo) Deberán existir helpers de URL de foto para administración (`tripId`, `serviceId`, `photoId`) y para portal (`requestId`, `photoId`).
- **T3.2-R3** (Ubicuo) Las claves de query deberán seguir la convención existente y limpiarse al cambiar de organización.

### T3.3. `WeighingTab`

- **T3.3-R1** (Estado) Mientras el usuario tenga `can('scheduledService','viewEvidence')`, el diálogo "Ver detalle" deberá mostrar la sección "Evidencias de recolección" con un bloque por servicio.
- **T3.3-R2** (Ubicuo) Cada bloque deberá mostrar cliente, servicio, fecha/hora de recolección, manifiesto, servicios atendidos, descargas (residuo, cantidad, unidad) y la galería.
- **T3.3-R3** (No deseado) Si el usuario no tiene el permiso, entonces el sistema no deberá renderizar la sección ni consultar el endpoint.
- **T3.3-R4** (Evento) Cuando se abra el diálogo, el sistema deberá consultar la evidencia una sola vez y no en el listado de viajes.
- **T3.3-R5** (No deseado) Si un servicio no tiene resultado o fotos, entonces el sistema deberá mostrar "Sin evidencias registradas" bajo ese servicio sin ocultarlo.
- **T3.3-R6** (Estado) Mientras la consulta esté en curso o falle, el diálogo deberá mostrar estado de carga o error en la sección sin romper el resto del detalle.

### T3.4. Portal del cliente

- **T3.4-R1** (Evento) Cuando `collectionEvidence` tenga fotos, el detalle de la solicitud deberá mostrar la sección de evidencias con `EvidenceGallery` y los metadatos permitidos.
- **T3.4-R2** (No deseado) Si `collectionEvidence` es `null` o no tiene fotos, entonces el sistema no deberá mostrar la sección.
- **T3.4-R3** (Ubicuo) La sección deberá ser de solo lectura.

---

## Fase 4 — Verificación

### T4.1. Calidad estática

- **T4.1-R1** (Ubicuo) `pnpm check-types` deberá pasar sin errores nuevos.
- **T4.1-R2** (Ubicuo) `pnpm lint` deberá pasar sin errores nuevos.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar sin fallos nuevos.
- **T4.1-R4** (Ubicuo) No deberán agregarse specs de pruebas nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Ubicuo) El usuario deberá confirmar los criterios de aceptación 1–11 de `spec.md`.
