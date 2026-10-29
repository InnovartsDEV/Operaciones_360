# Carga de documentos de cotización desde el portal de clientes

## Historia de usuario

Cuando una solicitud está cotizada, el cliente debe adjuntar los documentos firmados (cotización, contrato y los parametrizados como requeridos para autorizar) antes de aceptar. Desde el **enlace público** de cotización (`/cotizacion/$token`) eso ya funciona, pero desde el **portal de clientes autenticado** (`/portal/$id`) el cliente no puede subir nada y puede aceptar sin documentos. Se necesita que el portal permita cargar esos documentos y que exija los obligatorios para aceptar, igual que el enlace público.

## Contexto técnico (estado actual)

- Catálogo de documentos (`packages/shared/src/const/waste-request-catalogs.ts`): cada documento tiene atributos `cuando` (`COTIZACION_OBLIGATORIO`, `COTIZACION_OPCIONAL`, `AMBOS_OPCIONAL`, …), `dondeSeVe`, `maxFiles`, `url`. `WasteRequestCatalogs` incluye `requiredQuoteDocument`, `approvalDocument`, `signableDocument`.
- **Enlace público** (`public-quotes.controller.ts` / `public-quotes.service.ts`):
  - `GET /public/quotes/:token` devuelve `quoteDocumentCatalog`, `uploadedQuoteDocuments`, `uploadedOptionalDocuments`, `missingQuoteDocumentCodes`.
  - `POST /public/quotes/:token/documents` (multer `file` + `documentKind`): solo en `COTIZADA` sin `quoteRespondedAt`; valida tipo con `catalogsService.assertQuoteDocumentKind`, MIME (`ALLOWED_QUOTE_DOCUMENT_MIME_TYPES`: PDF, JPG, PNG, Word, Excel) y `maxFiles` (si es 1 reemplaza; si no, tope).
  - `POST /public/quotes/:token/respond`: al aceptar exige todos los `requiredQuoteDocumentCodes` cargados.
- **Portal** (`client-portal.controller.ts`, `@Roles(['client'])`): `GET waste-requests/:id`, `/catalogs`, `/documents`, `/documents/:documentId` (descarga), `POST /respond`. **No hay carga**. `respond` llama `wasteRequestsService.respondAsClient` → `applyClientDecision`, **sin** validar documentos.
- UI portal: `apps/web/src/routes/portal/$id.tsx` + `components/portal/PortalDetailDesktop.tsx` / `PortalDetailMobile.tsx` / `PortalDetailParts.tsx`. Muestra `approvalDocument` (descargables) y botones aceptar/rechazar.
- UI pública: `apps/web/src/routes/cotizacion.$token.tsx` tiene `renderDocRow` (estado cargado/pendiente, "Cargar" / "Reemplazar", ver archivo).
- El personal ve los documentos en `WasteRequestDocumentsPanel.tsx`.

## Causa raíz

La lógica de documentos de autorización vive solo en `PublicQuotesService`. El portal reutiliza `applyClientDecision` pero no la validación ni la carga.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Momento | Solo mientras la solicitud está `COTIZADA` y sin respuesta, igual que el enlace público |
| Obligatorios | Se exigen al aceptar desde el portal (rechazar no los exige) |
| Reglas | Mismas que el enlace público: tipos, MIME, `maxFiles`, reemplazo |

## Decisiones adicionales (a validar si no convienen)

- **Servicio compartido**: extraer de `PublicQuotesService` un `QuoteAuthorizationDocumentsService` (en `waste-requests/application`) con: estado de documentos (catálogo, cargados, faltantes), `upload(wasteRequest, documentKind, file)` y `assertRequiredUploaded(wasteRequest)`. El enlace público y el portal lo usan; no se duplica lógica.
- **Endpoints portal** (todos `@Roles(['client'])`, dueño verificado con `findOneForClientPortal`):
  - `GET /api/client-portal/waste-requests/:id/quote-documents` → mismo shape que el bloque de documentos de la vista pública.
  - `POST /api/client-portal/waste-requests/:id/documents` (multipart `file` + `documentKind`), `@Audited('WasteRequest')`.
- **Validación en `respond` del portal**: antes de `applyClientDecision` con `ACEPTADA_CLIENTE`, `assertRequiredUploaded`; mismo mensaje 400 que el público.
- **Sin borrado**: igual que el público, no se eliminan archivos; `maxFiles = 1` reemplaza, `maxFiles > 1` exige no exceder el tope.
- **Archivo rechazado**: si la validación falla, el archivo temporal de multer se borra (mismo patrón actual).
- **UI**: sección "Documentos para autorizar" en el detalle del portal (desktop y móvil), visible solo en `COTIZADA` sin respuesta, con filas por documento (obligatorio/opcional, plantilla descargable si tiene `url`, estado cargado, "Cargar"/"Reemplazar", ver archivo). El botón "Aceptar cotización" queda deshabilitado con aviso hasta completar obligatorios. Se extrae la fila de documento de `cotizacion.$token.tsx` a un componente compartido en `components/quote/` para usarla en ambas pantallas.
- **Invalidación**: tras cargar, se refrescan `quote-documents` y `documents` del portal.
- **Personal**: sin cambios; los documentos cargados desde el portal ya aparecen en `WasteRequestDocumentsPanel` porque se guardan como `WasteRequestDocument` de la solicitud.

## Alcance funcional

### 1. API
- `QuoteAuthorizationDocumentsService` extraído y usado por `PublicQuotesService` (sin cambio de comportamiento público).
- Endpoints de portal `GET quote-documents` y `POST documents`.
- `ClientPortalService.respond`: valida obligatorios al aceptar.

### 2. UI
- Componente compartido de fila de documento de autorización.
- Sección de carga en `PortalDetailDesktop` / `PortalDetailMobile` y bloqueo de "Aceptar" hasta completar.

## Fuera de alcance
- Carga de documentos en estados distintos de `COTIZADA` (después de aceptar, programada, etc.).
- Eliminar documentos cargados.
- Cambiar el catálogo de documentos o sus atributos.
- Notificación nueva al personal por carga de documento.

## Criterios de aceptación
1. Un cliente con una solicitud `COTIZADA` ve en el portal la lista de documentos requeridos/opcionales para autorizar, con su estado.
2. El cliente puede cargar cada documento; un tipo con `maxFiles = 1` se reemplaza al volver a cargar.
3. Archivos con formato no permitido, de tipo no válido o que superen `maxFiles` se rechazan con el mismo mensaje que el enlace público.
4. "Aceptar cotización" está deshabilitado hasta cargar todos los obligatorios; si se llama el endpoint sin ellos, responde 400.
5. Rechazar la cotización no exige documentos.
6. En cualquier estado distinto de `COTIZADA` sin respuesta, la sección no se muestra y la carga responde 400.
7. Un cliente no puede cargar documentos en solicitudes de otro cliente (404).
8. Los documentos cargados desde el portal aparecen en el panel de documentos de la solicitud para el personal.
9. El enlace público sigue funcionando igual.

## Archivos impactados (referencia)
- `apps/api/src/modules/bioger-360/waste-requests/application/public-quotes.service.ts` (+ nuevo servicio compartido y spec)
- `apps/api/src/modules/bioger-360/waste-requests/waste-requests.module.ts` (exportar el servicio)
- `apps/api/src/modules/bioger-360/client-portal/` (controller, service, módulo)
- `apps/web/src/routes/portal/$id.tsx`, `apps/web/src/components/portal/PortalDetail*.tsx`
- `apps/web/src/routes/cotizacion.$token.tsx`, nuevo componente en `apps/web/src/components/quote/`

## Pruebas esperadas
- Unit: servicio compartido (estado, carga con reemplazo/tope/MIME, faltantes), `respond` del portal con y sin obligatorios, propiedad de la solicitud, specs públicos existentes intactos.
- `pnpm check-types`, lint web/api, `pnpm --filter api test`.
- Revisión manual del usuario.
