# Plan: carga de documentos de cotización desde el portal

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — API
- [x] 1.1 Extraer `QuoteAuthorizationDocumentsService` (estado, carga, faltantes) de `PublicQuotesService` y reusarlo ahí sin cambiar comportamiento.
- [x] 1.2 Portal: `GET waste-requests/:id/quote-documents` y `POST waste-requests/:id/documents` (multipart, dueño verificado, auditado).
- [x] 1.3 Portal: `respond` valida documentos obligatorios al aceptar.
- [x] 1.4 Specs unitarios del servicio compartido y del portal.

## Fase 2 — Frontend
- [x] 2.1 Extraer la fila de documento de `cotizacion.$token.tsx` a componente compartido en `components/quote/`.
- [x] 2.2 Portal: sección "Documentos para autorizar" (desktop y móvil), mutación de carga e invalidaciones.
- [x] 2.3 Portal: "Aceptar cotización" deshabilitado con aviso hasta completar obligatorios.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [x] 3.2 Revisión manual del usuario: criterios de aceptación 1–9.
