# Plan de implementación — Revisión de la cotización antes de enviarla

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Claude implementa cada tarea directamente (sin subagentes).
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes).
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas".
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Validación con nest-zod + schemas de `@repo/shared` (nunca class-validator).
- Tras cambiar `packages/shared`: rebuild y, si web no refleja, borrar `apps/web/node_modules/.vite`.
- Sin pruebas unitarias nuevas; ajustar las existentes que rompan.
- Template Engine no se modifica.

---

## Fase 1 — Contratos compartidos

- [x] **T1.1 Shared: tipo de respuesta y permiso**
  - `packages/shared`: tipo `QuotePreviewDocument = { templateCode: SystemTemplateCode; label: string; templateId: string; versionNumber: number; payload: Record<string, unknown> }`.
  - `access-control.ts`: `plantillas: ['read']` en `comercialPermissions`.
  - Rebuild de `@repo/shared`.
  - Notas: tipo en `entities/quote.ts` (ya exportado desde el index). Build OK.

---

## Fase 2 — API

- [x] **T2.1 Extraer la preparación de `generateQuote`**
  - `WasteRequestsService`: método privado `prepareQuote(id, organizationId, dto, actorUserId)` con todo lo previo a la generación (estado, acceso al portal, `resolveQuotePricing`, valor/IVA/observaciones, cliente + catálogos, `resolveQuoteContract`, `projectQuote`, breakdown, `billingUnitNames`). `generateQuote` lo usa y su comportamiento no cambia.
  - Verificar que `resolveQuotePricing` no persiste nada (solo lee); si persistiera algo, separarlo para que el preview no escriba.
  - Notas: `prepareQuote` devuelve pricing/valores/cliente/catálogos/contrato + `input` de generación. `resolveQuotePricing` y `resolveQuoteContract` solo leen.

- [x] **T2.2 Payloads del preview**
  - `QuoteDocumentGenerationService.buildPreview(input)`: `templateCodesFor` + `assertClientData` + por código `templateEngine.resolveByCode` (id + `versionNumber`) y `QUOTE_TEMPLATE_PAYLOAD_BUILDERS[code]` con `quoteNumber: QUOTE_PREVIEW_NUMBER` (`POR ASIGNAR`). Sin `requestDocument`.
  - Errores del TE con `toHttpError` (503); `versionNumber` nulo → 503.
  - Notas: payloads en paralelo por código; `label` "Cotización"/"Contrato" se arma aquí.

- [x] **T2.3 Endpoint `POST /api/waste-requests/:id/quote/preview`**
  - Controller: `@MemberHasPermission({ wasteRequest: ['update'] })`, cuerpo `GenerateQuoteDto`, sin `@Audited` (no muta).
  - `WasteRequestsService.previewQuote` → `prepareQuote` + `buildPreview`; devuelve `QuotePreviewDocument[]` con `label` "Cotización" / "Contrato".
  - Notas: sin `@Audited` (no muta).

---

## Fase 3 — Web

- [x] **T3.1 Cliente de plantillas-api**
  - `apps/web/src/lib/plantillas-client.ts`: `previewTemplatePdf(templateId, versionNumber, payload): Promise<Blob>` → `POST /plantillas-api/plantillas/:id/versiones/:numero/preview-pdf` con `credentials: 'include'`, `X-Dependencia-Id` desde `VITE_PLANTILLAS_DEPENDENCIA_ID`, mensajes claros para 401/403/422/503 (leer el envelope de error del TE).
  - Notas: `previewTemplatePdfs` en `lib/plantillas-client.ts`. `X-Dependencia-Id` sale de `GET /plantillas-api/auth/me` (`dependenciaActivaId`), sin variable de entorno; CLAUDE.md sin cambio de env.

- [x] **T3.2 Diálogo de cotizar en dos pasos**
  - `WasteRequestQuoteForm.tsx`: el botón principal pasa a "Previsualizar"; arma el mismo `GenerateQuote` de hoy (extraer `buildBody()`), llama `quote/preview`, luego `previewTemplatePdf` por documento (en paralelo) y pasa al paso `review` con los blobs (`URL.createObjectURL`, revocar al salir).
  - El estudio de crédito (`PATCH /clients/:id/credit-study`) se mueve al envío, no al preview.
  - El diálogo de la ruta (`waste-requests.tsx`) se ensancha en `review`.
  - Notas: el formulario sigue montado durante la revisión (estado conservado); campos deshabilitados con `fieldset` mientras prepara. Diálogo ya era `wide`, no se tocó la ruta.

- [x] **T3.3 Paso de revisión con visor**
  - Pestañas (shadcn `Tabs`) Cotización / Contrato con el PDF embebido (renderer de `DocumentViewerDialog` o `iframe` del blob) y botón descargar; aviso "Vista previa — el consecutivo se asigna al enviar".
  - Pie: "Volver a editar" (regresa a `form` con lo escrito) y "Enviar al cliente" (estudio de crédito si aplica + `PATCH :id/quote` con el mismo cuerpo; toast "Cotización enviada al cliente."; invalidaciones actuales; `onDone()`).
  - Error en el envío: mostrar mensaje del API y quedarse en `review`.
  - Notas: `WasteRequestQuoteReview.tsx`, visor = `iframe` del blob (visor nativo) + Abrir/Descargar. URLs revocadas al volver o desmontar.

---

## Fase 4 — Verificación

- [x] **T4.1 Checks automáticos**: `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
  - Notas: api tsc + eslint OK; web `tsc -b` OK; jest 80 suites / 994 tests OK. `pnpm lint` de web falla con 23 errores previos en archivos no tocados (maps, DocumentViewerDialog, DocumentNumberInput, user-preferences, parameters, waste-requests.tsx, dev-dist); los archivos nuevos/modificados pasan eslint.
- [ ] **T4.2 Revisión manual del usuario**: previsualizar → volver → corregir → previsualizar → enviar; el correo llega solo al enviar; usuario comercial registrado en plantillas ve el preview; usuario no registrado ve el 403 explicado.
