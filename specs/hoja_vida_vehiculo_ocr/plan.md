# Plan de implementación — Hoja de vida del vehículo con OCR

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Claude implementa cada tarea directamente, sin subagentes.
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes), salvo que el usuario pida ejecutar todo seguido.
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas".
- Durante la implementación solo se verifica con `tsc`. Jest, scripts y pruebas van en la fase final. No se escriben specs de test nuevos. Eslint lo corre el usuario.
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Validación con nest-zod y schemas de `@repo/shared`, nunca class-validator.

## Decisiones adicionales (plan)

- `route-scheduling` no importa `ai`. El frontend llama al OCR (`/api/ai/...`) y luego guarda en `/api/vehicles/...`.
- El adaptador de visión usa una instancia propia de `OpenAI` con la misma `OPENAI_API_KEY`/`OPENAI_BASE_URL` y su propio `AI_VISION_MODEL`. No toca `OpenAiLlmAdapter` del chat. Si falta `AI_VISION_MODEL`, el endpoint responde 503 (la API no falla al arrancar).
- `temperature: 0`, `response_format: { type: 'json_object' }`, con un fallback que extrae el primer bloque `{…}` si el proveedor ignora `response_format`. Timeout configurable con `AI_VISION_TIMEOUT_MS` (por defecto 30000).
- Orden: shared → Prisma → OCR backend → hoja de vida backend → frontend → verificación.

---

## Fase 1 — Contratos y datos

- [x] **T1.1 Schemas en `@repo/shared`**
  - `packages/shared/src/entities/vehicle-technical-sheet.ts`: `vehicleTechnicalSheetFieldsSchema` (todos opcionales/nullable, con normalización de placa y fechas ISO), `vehicleTechnicalSheetViewSchema` (campos + datos de la tarjeta + `extractedByOcr` + `updatedAt`) y `vehicleRegistrationCardOcrResultSchema` (`{ fields, warnings: string[] }`). Exportar desde el index y compilar shared.
  - Hecho cuando: `pnpm --filter @repo/shared build` pasa.
  - Notas: Repartido según la convención de shared: `const/vehicle-technical-sheet.ts` (listas de campos por tipo, etiquetas, mimes de OCR, límite de 10 MB, `normalizeVehiclePlate`), `schemas/vehicle-technical-sheet.ts` (`vehicleTechnicalSheetFieldsSchema`, `saveVehicleTechnicalSheetSchema` con `extractedByOcr`) y `entities/vehicle-technical-sheet.ts` (tipos `VehicleTechnicalSheetView` y `VehicleRegistrationCardOcrResult`; la vista y el resultado de OCR son tipos, no schemas, como el resto de entities). El resultado de OCR agrega `unreadFields` para que la UI sepa qué no se leyó. Se exportó `isRealIsoDate` de `schemas/vehicle-document.ts` para reusarla. `modelYear` acepta solo 1900–2100.

- [x] **T1.2 Modelo Prisma y migración**
  - Modelo `VehicleTechnicalSheet` (`vehicle_technical_sheets`, `id` uuidv7, `vehicleId` único con FK cascade, `organizationId`, campos de la ficha, `cardStoragePath/FileName/MimeType/UploadedAt`, `extractedByOcr`, `updatedByUserId`, timestamps) y relación `technicalSheet VehicleTechnicalSheet?` en `Vehicle`. `prisma migrate dev --name vehicle_technical_sheet` y `prisma generate`.
  - Hecho cuando: la migración aplica en local y `tsc` del api pasa.
  - Notas: Migración `20261117135314_vehicle_technical_sheet` aplicada en local; solo crea `vehicle_technical_sheets` (índice único `vehicle_id`, índice `organization_id`, FK cascade). `registrationDate`/`issueDate` como `@db.Date`. `tsc` del api limpio.

## Fase 2 — OCR (módulo `ai`)

- [x] **T2.1 Puerto y adaptador de visión**
  - `ai/domain/ports/vision-extraction.port.ts` (`VISION_EXTRACTION_PORT`, `extractJson({ systemPrompt, userPrompt, image: { mimeType, base64 } }): Promise<unknown>`).
  - `ai/infrastructure/llm/openai-vision.adapter.ts`: arma la solicitud a `chat.completions.create` con `image_url` en data URL, aplica el timeout y parsea el JSON. Lanza 503 si no está configurado, si hay timeout o si falla el proveedor, y 422 si la respuesta no es JSON.
  - Hecho cuando: `tsc` pasa.
  - Notas: El puerto recibe `images[]` (frente y reverso). No se envía `response_format` para no arriesgar un 400 del proveedor experimental: el JSON se pide en el prompt y `parseJsonContent` quita los bloques de código y toma el primer `{…}`. `maxRetries: 1`. Si falta `AI_VISION_MODEL`, el 503 sale en la llamada, no al arrancar.

- [x] **T2.2 Servicio y endpoint de OCR**
  - `ai/application/ocr/vehicle-registration-card-ocr.service.ts`: prompt de licencia de tránsito colombiana (campos de la spec, `null` si no se lee, sin inventar). Valida mime (JPG/PNG/WEBP, 415 en otro caso) y tamaño (≤ 10 MB, 413). Normaliza y valida con Zod y agrega `warnings` (campos ilegibles).
  - `ai/infrastructure/http/ai-ocr.controller.ts`: `POST /api/ai/ocr/vehicle-registration-card`, `FileInterceptor('file')` en memoria con límite, `@MemberHasPermission({ permissions: { vehicle: ['update'] } })`, `@RequireActiveOrg()`. Registrar en `AiModule`.
  - Agregar `AI_VISION_MODEL` y `AI_VISION_TIMEOUT_MS` en `.env.example` y en CLAUDE.md (Env vars).
  - Hecho cuando: `tsc` pasa.
  - Notas: Endpoint con `FilesInterceptor('files', 2)` en memoria (10 MB por imagen) tras ver una tarjeta real: el reverso trae potencia, puertas, fechas y organismo. El normalizador puro vive en `ai/domain/vehicle-registration-card.ts` (prompt con las etiquetas reales de la tarjeta; valores enmascarados `******` → null; `2.494` → 2494; fechas DD/MM/AAAA → ISO; cada campo se valida con el schema de shared y, si falla, queda null con un aviso en `warnings`). Controlador propio `AiOcrController` (no hereda el `@Roles(['superadmin'])` del chat). Se agregó `ai/ocr/vehicle-registration-card` a las exclusiones de `RequestContextMiddleware` (exige JSON). No existe `.env.example`: las variables se agregaron en `apps/api/.env` local con `deepseek/deepseek-v4-flash-vision-exp` y en CLAUDE.md. Sin throttling (endpoint autenticado y con permiso).

## Fase 3 — Hoja de vida (módulo `route-scheduling/vehicles`)

- [x] **T3.1 Repositorio y servicio**
  - Puerto de repositorio (`findByVehicle`, `upsert`, `clearCard`) + adaptador Prisma.
  - `VehicleTechnicalSheetService`: verifica que el vehículo sea de la org y propio (400 si es de cliente), hace el upsert con archivo (`FileStorageService`, reemplaza y borra el anterior), `resolveCard` y `removeCard`.
  - Hecho cuando: `tsc` pasa.
  - Notas: Entidad `VehicleTechnicalSheet` + puerto `VEHICLE_TECHNICAL_SHEET_REPOSITORY` (`findByVehicle`, `upsert`, `clearCard`) + `PrismaVehicleTechnicalSheetRepository` (upsert y clearCard en transacción, devuelven la tarjeta anterior para borrarla del disco). `VehicleTechnicalSheetService`: PUT reemplaza todos los campos (los ausentes quedan null); sin archivo nuevo conserva la tarjeta actual; si falla la validación borra el archivo recién subido. La lectura (GET) no exige vehículo propio; solo el guardado (400 si tiene `clientId`).

- [x] **T3.2 Endpoints**
  - En `vehicles.controller.ts`: `GET :id/technical-sheet`, `PUT :id/technical-sheet` (multipart, `FileInterceptor('card')` con la config de disco existente, campos en `data` JSON validados con Zod, `@Audited('VehicleTechnicalSheet')`, `vehicle:update`), `GET :id/technical-sheet/card` (`StreamableFile`, `@SkipApiResponse`) y `DELETE :id/technical-sheet/card`.
  - Hecho cuando: `tsc` pasa.
  - Notas: Los campos viajan en el campo multipart `data` (JSON) y el archivo en `card`; se validan con `saveVehicleTechnicalSheetSchema` vía `safeParse` en el servicio (mismo patrón que la subida de documentos, no hay DTO nest-zod para multipart). `@Audited('VehicleTechnicalSheet', { model: null })` porque `:id` es del vehículo y el snapshot buscaría una ficha con ese id. `PUT vehicles/:id/technical-sheet` agregado a las exclusiones de `RequestContextMiddleware`. `tsc` limpio.

## Fase 4 — Interfaz

- [x] **T4.1 Hooks**
  - `features/scheduling/api/hooks.ts` + `query-keys.ts`: `useVehicleTechnicalSheet(id)`, `useSaveVehicleTechnicalSheet()` (invalida la ficha), `useScanVehicleRegistrationCard()` (mutation multipart a `/api/ai/ocr/...`).
  - Hecho cuando: `tsc -b` pasa.
  - Notas: `useVehicleTechnicalSheet`, `useSaveVehicleTechnicalSheet` (multipart `data` + `card`; escribe la respuesta en la caché en lugar de invalidar), `useScanVehicleRegistrationCard` (envía 1–2 imágenes en `files`) y `vehicleTechnicalSheetCardUrl`. Se agregó `apiClient.putForm` (`requestForm` ahora recibe el método). Query key `['vehicles', id, 'technical-sheet']`.

- [x] **T4.2 Formulario `VehicleTechnicalSheetForm`**
  - Diálogo con botón de escaneo (`accept="image/jpeg,image/png,image/webp"`, `capture="environment"`), estado de carga, campos agrupados (Identificación, Características, Propietario, Matrícula), marca visual en los campos llenados por IA, aviso de placa distinta y errores del OCR con toast. Guardar envía los campos + el archivo escaneado (o uno adjuntado a mano, incluido PDF).
  - Hecho cuando: `tsc -b` pasa.
  - Notas: No es un diálogo aparte sino un modo de edición dentro del detalle del vehículo, para no anidar diálogos. Dos selectores de foto (frente obligatorio, reverso opcional, `capture="environment"`) y el botón "Leer tarjeta con IA". Los campos llenados se marcan con "IA" y la marca se quita al editarlos. Los campos que vuelven null no se borran. Si el frente es JPG/PNG se propone como archivo de soporte; WEBP no, porque el almacenamiento solo acepta PDF/JPG/PNG. Se valida con `saveVehicleTechnicalSheetSchema` antes de enviar. Los grupos de campos están en `apps/web/src/lib/vehicle-technical-sheet.ts`.

- [x] **T4.3 Sección "Hoja de vida" en el detalle**
  - `VehicleDetailDialog.tsx`: solo si `clientId === null`. Muestra la ficha en solo lectura (estado vacío con CTA), la descarga de la tarjeta y el botón Editar con `can('vehicle','update')`.
  - Hecho cuando: `tsc -b` pasa.
  - Notas: `VehicleTechnicalSheetSection` se renderiza en `VehicleDetailDialog` solo si `clientId === null`, con `canEdit` = `can('vehicle','update')` (la misma prop `canManageDocuments`). Muestra solo los campos con valor, el badge "Leída con IA" y el enlace a la tarjeta. Sin ficha: estado vacío con CTA "Escanear tarjeta de propiedad". No se expuso en la UI el endpoint que quita la tarjeta (se puede reemplazar). `tsc -b` limpio.

## Fase 5 — Verificación

- [x] **T5.1 Verificación final**: `tsc` de api y web, jest del api (suite existente) y build de shared. El usuario corre eslint.
  - Notas: 2026-11-17: build de shared OK, `tsc` api limpio, `tsc -b` web limpio, jest api 80/80 suites y 993/993 tests. El error "smtp down" del log es esperado (spec de notificaciones). Eslint pendiente del usuario.
- [ ] **T5.2 Revisión manual del usuario** con una tarjeta real (criterios de aceptación de la spec).
  - Notas:
