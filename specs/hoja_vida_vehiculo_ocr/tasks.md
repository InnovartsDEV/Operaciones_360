# Requisitos EARS por tarea — Hoja de vida del vehículo con OCR

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Plantillas: **Ubicuo** (El sistema deberá …), **Evento** (Cuando …), **Estado** (Mientras …), **No deseado** (Si …, entonces …), **Opcional** (Donde …).

---

## Fase 1 — Contratos y datos

### T1.1 Schemas en `@repo/shared`
- **T1.1-R1** (Ubicuo) El schema de la ficha deberá aceptar todos los campos de la spec como opcionales y nullable.
- **T1.1-R2** (Ubicuo) El schema deberá normalizar la placa a mayúsculas sin espacios ni guiones y aceptar fechas solo en `YYYY-MM-DD`.
- **T1.1-R3** (Ubicuo) `modelYear`, `engineDisplacementCc`, `powerHp` y `doors` deberán ser enteros positivos o null.
- **T1.1-R4** (Ubicuo) El build de `@repo/shared` deberá pasar.

### T1.2 Modelo Prisma
- **T1.2-R1** (Ubicuo) Cada vehículo deberá tener como máximo una hoja de vida (`vehicleId` único).
- **T1.2-R2** (Evento) Cuando se borre físicamente un vehículo, el sistema deberá borrar su hoja de vida (cascade).
- **T1.2-R3** (Ubicuo) La tabla `vehicles` y su JSON `documents` no deberán cambiar.

## Fase 2 — OCR

### T2.1 Puerto y adaptador de visión
- **T2.1-R1** (Ubicuo) El adaptador deberá usar `AI_VISION_MODEL` con la misma `OPENAI_API_KEY`/`OPENAI_BASE_URL`, sin afectar el chat.
- **T2.1-R2** (No deseado) Si `AI_VISION_MODEL` no está configurado, entonces el sistema deberá responder 503 al usar el OCR, sin impedir el arranque de la API.
- **T2.1-R3** (No deseado) Si el proveedor falla o excede `AI_VISION_TIMEOUT_MS`, entonces el sistema deberá responder 503.
- **T2.1-R4** (No deseado) Si la respuesta del modelo no contiene JSON parseable, entonces el sistema deberá responder 422.

### T2.2 Servicio y endpoint de OCR
- **T2.2-R1** (Evento) Cuando un usuario con `vehicle:update` envíe una imagen JPG/PNG/WEBP de hasta 10 MB, el sistema deberá devolver `{ fields, warnings }` sin guardar nada.
- **T2.2-R2** (No deseado) Si el archivo es PDF u otro tipo, entonces el sistema deberá responder 415.
- **T2.2-R3** (No deseado) Si el archivo supera 10 MB, entonces el sistema deberá responder 413.
- **T2.2-R4** (No deseado) Si un campo extraído no pasa la validación, entonces el sistema deberá devolverlo `null` y agregarlo a `warnings`.
- **T2.2-R5** (No deseado) Si el usuario no tiene `vehicle:update`, entonces el sistema deberá responder 403.

## Fase 3 — Hoja de vida

### T3.1 Repositorio y servicio
- **T3.1-R1** (No deseado) Si el vehículo no pertenece a la organización activa, entonces el sistema deberá responder 404.
- **T3.1-R2** (No deseado) Si el vehículo tiene `clientId`, entonces el sistema deberá rechazar el guardado con 400.
- **T3.1-R3** (Evento) Cuando se guarde con una tarjeta nueva, el sistema deberá reemplazar el archivo anterior y borrarlo del disco.
- **T3.1-R4** (Ubicuo) El sistema deberá aceptar PDF, JPG y PNG como soporte de la tarjeta (`ALLOWED_DOCUMENT_MIME_TYPES`).

### T3.2 Endpoints
- **T3.2-R1** (Ubicuo) `GET :id/technical-sheet` deberá devolver la ficha o `null`.
- **T3.2-R2** (Evento) Cuando se haga `PUT :id/technical-sheet`, el sistema deberá hacer upsert, registrar `updatedByUserId` y escribir una entrada de auditoría.
- **T3.2-R3** (Ubicuo) `GET :id/technical-sheet/card` deberá descargar el archivo con su `Content-Disposition`, fuera del envelope `ApiResponseDto`.
- **T3.2-R4** (Ubicuo) Las escrituras deberán exigir `vehicle:update`.

## Fase 4 — Interfaz

### T4.1 Hooks
- **T4.1-R1** (Evento) Cuando se guarde la ficha, el sistema deberá invalidar la consulta de la hoja de vida de ese vehículo.

### T4.2 Formulario
- **T4.2-R1** (Evento) Cuando el OCR responda, el formulario deberá llenar los campos devueltos no nulos y marcarlos como leídos por IA, sin borrar lo que ya escribió el usuario en campos que vuelvan `null`.
- **T4.2-R2** (Evento) Cuando la placa leída difiera de la del vehículo, el formulario deberá mostrar un aviso sin bloquear el guardado.
- **T4.2-R3** (Estado) Mientras el OCR esté en curso, el formulario deberá mostrar el estado de carga y deshabilitar Guardar y Escanear.
- **T4.2-R4** (No deseado) Si el OCR falla, entonces el formulario deberá mostrar el mensaje del error y seguir permitiendo la edición manual.
- **T4.2-R5** (Ubicuo) El formulario deberá ser usable en móvil y permitir abrir la cámara trasera.

### T4.3 Sección en el detalle
- **T4.3-R1** (Estado) Mientras el vehículo sea de cliente, el detalle no deberá mostrar la sección "Hoja de vida".
- **T4.3-R2** (Opcional) Donde el usuario tenga `vehicle:update`, el detalle deberá mostrar el botón "Editar hoja de vida".
- **T4.3-R3** (Estado) Mientras no exista ficha, la sección deberá mostrar un estado vacío con la acción para escanear.

## Fase 5 — Verificación
- **T5.1-R1** (Ubicuo) `tsc` de api y web, jest del api y el build de shared deberán pasar.
- **T5.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación de la spec con una tarjeta real.
