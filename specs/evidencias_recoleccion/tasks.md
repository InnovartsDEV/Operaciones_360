# Requisitos EARS por tarea — Múltiples evidencias y WebP en recolección

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos

### T1.1. Tabla de evidencias y migración

- **T1.1-R1** (Ubicuo) El esquema deberá incluir `ScheduledServiceResultPhoto` con `scheduledServiceResultId`, `storagePath`, `mimeType` y `position`, relacionada con `ScheduledServiceResult`.
- **T1.1-R2** (Ubicuo) La migración deberá copiar la foto existente de cada resultado como una fila con `position = 0` antes de eliminar `photoStoragePath` y `photoMimeType`.
- **T1.1-R3** (No deseado) Si un resultado no tenía foto, entonces la migración no deberá crear fila de evidencia para él.
- **T1.1-R4** (Ubicuo) Los campos deberán usar `@map` snake_case y el índice por resultado, igual que el resto del esquema.

### T1.2. Entidad, puertos y repos

- **T1.2-R1** (Ubicuo) La entidad del resultado deberá exponer una lista de evidencias en lugar de `photoStoragePath`/`photoMimeType`.
- **T1.2-R2** (Evento) Cuando se complete un servicio con resultado, el repositorio deberá persistir todas las evidencias recibidas, en orden, dentro de la misma transacción que el resultado.
- **T1.2-R3** (Evento) Cuando se haga upsert de un resultado sin evidencias nuevas, el repositorio deberá conservar las evidencias existentes.
- **T1.2-R4** (Ubicuo) Ningún otro consumidor de las columnas eliminadas deberá quedar sin actualizar.

---

## Fase 2 — API

### T2.1. Tipo compartido

- **T2.1-R1** (Ubicuo) `DriverServiceCollection` deberá exponer `photos: { id: string; mimeType: string }[]` y dejar de exponer `hasPhoto`.
- **T2.1-R2** (Ubicuo) `packages/shared` deberá compilar y ser consumido por api y web sin errores de tipos.

### T2.2. Registro de recolección

- **T2.2-R1** (Ubicuo) El sistema deberá aceptar `image/jpeg`, `image/png` e `image/webp` como evidencias de recolección.
- **T2.2-R2** (No deseado) Si no se adjunta ninguna evidencia, entonces el sistema deberá responder 400 con un mensaje indicando que debe adjuntar al menos una.
- **T2.2-R3** (No deseado) Si se adjuntan más de 5 evidencias, entonces el sistema deberá responder 400.
- **T2.2-R4** (No deseado) Si alguna evidencia tiene un tipo no permitido, entonces el sistema deberá responder 400 con el mensaje "Las evidencias deben ser imágenes JPG, PNG o WebP." y no registrar nada.
- **T2.2-R5** (No deseado) Si el registro falla por cualquier causa, entonces el sistema deberá eliminar del disco todos los archivos subidos en esa petición.
- **T2.2-R6** (Ubicuo) El sistema no deberá modificar `ALLOWED_DOCUMENT_MIME_TYPES` ni las validaciones de otros módulos.
- **T2.2-R7** (Ubicuo) El estado resultante (`PENDIENTE_INGRESO`/`EJECUTADO`) y la creación del viaje de disposición deberán mantenerse igual.

### T2.3. Controlador y lectura

- **T2.3-R1** (Ubicuo) `POST /api/driver-portal/services/:id/collection` deberá recibir las evidencias en el campo multipart `photos`.
- **T2.3-R2** (Ubicuo) `GET /api/driver-portal/services/:id/collection/photos/:photoId` deberá servir la imagen con su `Content-Type` guardado.
- **T2.3-R3** (No deseado) Si la evidencia no existe o pertenece a un servicio que no es del conductor, entonces el sistema deberá responder 404 (o el error de propiedad actual).
- **T2.3-R4** (Ubicuo) El detalle de servicio deberá incluir `collection.photos` ordenadas por `position`.
- **T2.3-R5** (Ubicuo) El endpoint `collection/photo` anterior deberá eliminarse.

### T2.4. Pruebas

- **T2.4-R1** (Ubicuo) Las pruebas deberán cubrir: WebP aceptado, varias evidencias, 0 evidencias, más del máximo, tipo inválido y limpieza de archivos.
- **T2.4-R2** (Ubicuo) `pnpm --filter api test` deberá pasar sin fallos nuevos.

---

## Fase 3 — Frontend

### T3.1. `EvidenceUploader`

- **T3.1-R1** (Ubicuo) El componente deberá vivir en `apps/web/src/components/driver-portal/EvidenceUploader.tsx`, compuesto con primitivos de `components/ui/` existentes y sin dependencias nuevas.
- **T3.1-R2** (Ubicuo) El componente deberá respetar el tema claro/oscuro y los tokens del diseño "Blaze".
- **T3.1-R3** (Ubicuo) El componente deberá ofrecer una zona de selección táctil de tamaño cómodo en móvil, accesible por teclado y con `Label` asociado.
- **T3.1-R4** (Ubicuo) El componente deberá mostrar el contador de evidencias "n/5" y una cuadrícula de miniaturas con botón accesible para quitar cada una.
- **T3.1-R5** (Ubicuo) El componente deberá liberar las URLs de vista previa al quitar un archivo y al desmontarse.

### T3.2. Capa de datos web

- **T3.2-R1** (Ubicuo) `CollectionInput` deberá recibir `photos: File[]` y enviar cada archivo en el campo `photos` del `FormData`.
- **T3.2-R2** (Ubicuo) `collectionPhotoUrl` deberá recibir `serviceId` y `photoId`.

### T3.3. Diálogo de registro

- **T3.3-R1** (Ubicuo) El diálogo deberá reemplazar el `Input type="file"` por `EvidenceUploader` con selección múltiple.
- **T3.3-R2** (Ubicuo) El componente deberá aceptar solo JPG, PNG y WebP.
- **T3.3-R3** (Evento) Cuando el conductor agregue un archivo, el sistema deberá mostrar una vista previa y permitir quitarlo.
- **T3.3-R4** (No deseado) Si un archivo tiene tipo no permitido o supera 10 MB, entonces el sistema deberá mostrar un mensaje claro y no agregarlo a la lista.
- **T3.3-R5** (No deseado) Si se alcanza el máximo de 5 evidencias, entonces el sistema deberá impedir agregar más e informarlo.
- **T3.3-R6** (Estado) Mientras no haya al menos una evidencia, el botón "Confirmar recolección" deberá estar deshabilitado.
- **T3.3-R7** (Donde) Donde el dispositivo sea móvil, el sistema deberá permitir elegir de la galería o tomar la foto con la cámara.
- **T3.3-R8** (Ubicuo) Los campos de residuos, cantidad, unidad y manifiesto deberán permanecer sin cambios.

### T3.4. Detalle del servicio

- **T3.4-R1** (Ubicuo) El detalle deberá mostrar una miniatura por cada evidencia de `collection.photos`.
- **T3.4-R2** (Evento) Cuando el conductor toque una miniatura, el sistema deberá abrir la imagen completa en una pestaña nueva.
- **T3.4-R3** (Estado) Mientras `collection.photos` esté vacío, el sistema no deberá mostrar el bloque de miniaturas.

---

## Fase 4 — Verificación

### T4.1. Calidad estática

- **T4.1-R1** (Ubicuo) `pnpm check-types` y `pnpm lint` deberán terminar sin errores nuevos.
- **T4.1-R2** (Ubicuo) El cambio no deberá modificar archivos fuera del alcance listado en el spec.

### T4.2. Revisión manual

- **T4.2-R1** (Ubicuo) El usuario deberá confirmar los criterios de aceptación 1–10 del spec.
