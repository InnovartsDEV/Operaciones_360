# Hoja de vida del vehículo propio con OCR de la tarjeta de propiedad

## Historia de usuario

Al registrar un vehículo propio de la empresa, hoy solo se guardan placa, nombre, código RUNT, tipo, configuración de ejes y tara. Los datos de la tarjeta de propiedad (licencia de tránsito) se teclean a mano o no se registran. Se necesita una **hoja de vida** del vehículo con la ficha técnica de la tarjeta de propiedad. Al **escanear la tarjeta** (foto o archivo), el backend extrae los datos con IA, el formulario se llena solo y el usuario revisa y confirma antes de guardar. La imagen de la tarjeta queda guardada como soporte.

## Contexto técnico (estado actual)

- `Vehicle` (`apps/api/prisma/schema.prisma`, tabla `vehicles`): `plate`, `name`, `codigoRunt`, `vehicleTypeId`, `axleConfigurationId`, `tareWeight`, `documents` (JSON), `clientId` (null = vehículo propio de la empresa, no null = flota de cliente).
- `documents` guarda SOAT, técnico-mecánica y póliza ambiental (`VEHICLE_DOCUMENT_TYPES` en `packages/shared/src/const/vehicle-documents.ts`). Cada documento **exige** `expiresAt` y entra al semáforo (`computeVehicleDocumentStatus`). La tarjeta de propiedad no vence, así que no encaja ahí.
- Subida de archivos: `FileStorageService` (`apps/api/src/common/storage/file-storage.service.ts`), `ALLOWED_DOCUMENT_MIME_TYPES` = PDF, JPG, PNG. Patrón de subida y descarga en `VehicleDocumentsService` y `vehicles.controller.ts` (`POST/GET/DELETE :id/documents/:type`).
- Módulo `ai` (`apps/api/src/modules/ai`): `LLM_PORT` → `OpenAiLlmAdapter` (SDK `openai` ^7.3, compatible con OpenAI y OpenRouter vía `OPENAI_BASE_URL`). Hoy solo hace chat por streaming con tools. `AI_MODEL` actual (`nvidia/nemotron-3-ultra-550b-a55b:free`) es **solo texto**: no procesa imágenes.
- `route-scheduling` es un contexto aislado: no importa otros módulos de negocio. El módulo `ai` sí importa `RouteSchedulingModule`.
- Frontend de vehículos: `apps/web/src/features/scheduling/components/` (`VehicleForm.tsx`, `VehicleDetailDialog.tsx`, `VehicleCard.tsx`) y `api/hooks.ts`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Qué es la hoja de vida | Ficha técnica de la tarjeta de propiedad guardada en el vehículo. Sin historial de mantenimientos ni novedades |
| Flujo OCR | Prellenar y confirmar: el backend extrae, el frontend llena el formulario, el usuario revisa y guarda |
| Motor OCR | LLM con visión por el mismo cliente OpenAI-compatible, con un modelo aparte configurable (`AI_VISION_MODEL`). Modelo elegido: `deepseek/deepseek-v4-flash-vision-exp` (OpenRouter, misma API key) |
| PDF en OCR | No en esta versión (confirmado) |
| Frente y reverso | El frente trae licencia, placa, marca, línea, modelo, cilindrada, color, servicio, clase, carrocería, combustible, capacidad, motor, VIN, serie, chasis, propietario e identificación. Potencia, puertas, fechas y organismo de tránsito están en el reverso. El OCR acepta 1 o 2 imágenes (frente y opcionalmente reverso) en una sola llamada (campo `files`) |
| Archivo de la tarjeta | Se guarda como soporte de la hoja de vida, sin vencimiento y fuera del semáforo de documentos |
| Alcance | Solo vehículos propios de la empresa (`clientId === null`) |

## Decisiones adicionales (a validar si no convienen)

- **Tabla propia 1:1** `VehicleTechnicalSheet` (`vehicle_technical_sheets`, `vehicleId` único) en lugar de columnas nuevas en `vehicles`. Así `Vehicle` y todas sus consultas actuales no cambian.
- **La tarjeta no se agrega a `VEHICLE_DOCUMENT_TYPES`**: sus datos de archivo (`cardStoragePath`, `cardFileName`, `cardMimeType`, `cardUploadedAt`) viven en la hoja de vida. Así el semáforo y la salida del conductor no cambian.
- **Endpoint de OCR en el módulo `ai`**, sin guardar nada: `POST /api/ai/ocr/vehicle-registration-card` (multipart) devuelve los campos extraídos. Guardar va por `route-scheduling` (`PUT /api/vehicles/:id/technical-sheet`). Así `route-scheduling` no depende de `ai`.
- **Formatos de OCR**: JPG, PNG y WEBP. PDF se acepta para guardar como soporte, pero el OCR responde 415 con PDF en esta versión (no todos los modelos de visión por OpenRouter aceptan PDF). El tamaño máximo es 10 MB.
- **Salida estructurada**: se pide JSON al modelo y se valida con un schema Zod de `@repo/shared`. Un campo que no se lee o no pasa la validación vuelve `null`, nunca inventado. Fechas en `YYYY-MM-DD`, placa en mayúsculas y sin espacios ni guiones.
- **Placa distinta**: si la placa leída no coincide con la del vehículo, el formulario muestra un aviso, pero no bloquea ni cambia la placa del vehículo.
- **Permisos**: el OCR y el guardado de la hoja de vida exigen `vehicle:update`. La lectura va con el detalle del vehículo, con los permisos actuales.
- **Errores del OCR**: un proveedor caído, un timeout o una respuesta ilegible responden 503 o 422 con un mensaje claro. El usuario siempre puede llenar a mano.
- **Auditoría**: guardar la hoja de vida usa `@Audited('VehicleTechnicalSheet')`. El OCR no se audita porque no guarda nada.
- **Privacidad**: la imagen (con nombre y cédula/NIT del propietario) se envía al proveedor de LLM configurado. Con modelos `:free` de OpenRouter el proveedor puede retener los datos. Se recomienda un modelo de pago sin retención para producción.

## Ficha técnica (campos)

Todos son opcionales en el guardado y tienen el nombre en inglés en el código:

| Campo tarjeta | Campo |
|---|---|
| Número de licencia de tránsito | `licenseNumber` |
| Placa (leída) | `plate` |
| Marca | `brand` |
| Línea | `line` |
| Modelo (año) | `modelYear` (entero) |
| Cilindraje (cc) | `engineDisplacementCc` (entero) |
| Color | `color` |
| Servicio (particular/público/oficial) | `serviceType` |
| Clase de vehículo | `vehicleClass` |
| Tipo de carrocería | `bodyType` |
| Combustible | `fuelType` |
| Capacidad (kg / pasajeros) | `capacity` (texto tal cual) |
| Número de motor | `engineNumber` |
| VIN | `vin` |
| Número de serie | `serialNumber` |
| Número de chasis | `chassisNumber` |
| Potencia (HP) | `powerHp` (entero) |
| Número de puertas | `doors` (entero) |
| Propietario | `ownerName` |
| Identificación del propietario | `ownerIdentification` |
| Fecha de matrícula | `registrationDate` (fecha) |
| Fecha de expedición | `issueDate` (fecha) |
| Organismo de tránsito | `transitAuthority` |

## Alcance funcional

### 1. Datos
- Modelo Prisma `VehicleTechnicalSheet` con los campos de la ficha, los datos del archivo de la tarjeta, `extractedByOcr` (bool), `updatedByUserId` y timestamps, en relación 1:1 con `Vehicle` (`onDelete: Cascade`).
- Schemas Zod en `@repo/shared`: ficha técnica (guardar/leer) y resultado de OCR (mismos campos, todos nullable).

### 2. OCR (módulo `ai`)
- Puerto `VISION_EXTRACTION_PORT` y adaptador OpenAI-compatible que envía la imagen en base64 (`image_url` data URL) con `AI_VISION_MODEL` y un prompt de extracción de licencia de tránsito colombiana.
- `VehicleRegistrationCardOcrService`: valida el tipo y el tamaño, llama al puerto, parsea y normaliza la respuesta y la valida con Zod.
- `POST /api/ai/ocr/vehicle-registration-card` → `{ fields, warnings }`.

### 3. Hoja de vida (módulo `route-scheduling/vehicles`)
- `GET /api/vehicles/:id/technical-sheet` devuelve la ficha o `null`.
- `PUT /api/vehicles/:id/technical-sheet` (multipart: campos + `card` opcional) hace upsert. Un archivo nuevo reemplaza al anterior y borra el viejo del disco.
- `GET /api/vehicles/:id/technical-sheet/card` descarga la tarjeta.
- `DELETE /api/vehicles/:id/technical-sheet/card` quita el archivo.
- Si el vehículo es de cliente, responde 400 (hoja de vida solo para vehículos propios).

### 4. Interfaz
- En el detalle de un vehículo propio, nueva sección "Hoja de vida" con la ficha técnica (solo lectura), el enlace a la tarjeta y el botón "Editar hoja de vida" (con `can('vehicle','update')`).
- Diálogo `VehicleTechnicalSheetForm` (patrón de formularios del feature scheduling): botón "Escanear tarjeta de propiedad" (archivo o cámara en móvil, `accept="image/*"` + `capture`), estado de carga, campos prellenados y resaltados como "leído por IA", aviso de placa distinta, y Guardar/Cancelar. El archivo escaneado viaja con el guardado.

## Fuera de alcance
- Historial de mantenimientos, novedades o kilometraje.
- Hoja de vida para vehículos de flota de cliente.
- OCR de SOAT, técnico-mecánica u otros documentos.
- Prellenar el formulario de crear vehículo (placa, tipo) desde la tarjeta.
- OCR de PDF.
- Exponer el OCR como tool del chat de IA.

## Criterios de aceptación
1. En un vehículo propio, "Editar hoja de vida" → "Escanear tarjeta de propiedad" con una foto legible llena los campos de la ficha en segundos, y el usuario puede corregirlos antes de guardar.
2. Al guardar, la ficha y la imagen quedan persistidas. Al reabrir el detalle se ven los datos y se puede descargar la tarjeta.
3. Un campo que no se lee queda vacío, no inventado.
4. Si la placa leída difiere de la del vehículo, se muestra un aviso sin bloquear.
5. Sin `AI_VISION_MODEL`, o con el proveedor caído, el OCR responde un error claro y el formulario sigue permitiendo llenar a mano.
6. Un PDF o un archivo de más de 10 MB en el OCR responde un error de validación.
7. Un vehículo de cliente no muestra la sección ni acepta `PUT` de hoja de vida.
8. El semáforo de documentos, la salida del conductor y el listado de vehículos no cambian.
