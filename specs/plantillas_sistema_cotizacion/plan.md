# Plan — Plantillas de sistema para la cotización

Spec: [`spec.md`](./spec.md) · Requisitos: [`tasks.md`](./tasks.md)

Repo de cada tarea entre corchetes: **[Ops360]** = `AuthModule`, **[TE]** = `Template-engine`.

## Fase 1 — Enum compartido

- [x] **T1.1** [Ops360] `packages/shared/src/const/system-templates.ts` (categorías, plantillas, operación, serie, tipo `SystemTemplateCode`) + export JSON en build.
- [x] **T1.2** [TE] Espejo `api/src/lib/constants/plantillas-sistema.const.ts` + test de igualdad contra el JSON de shared; `definiciones.ts` usa los códigos del espejo.

## Fase 2 — Seeder idempotente (TE)

- [x] **T2.1** [TE] Prisma: `Categoria.sistema`, `Plantilla.sistema`, `Entidad.externalOrganizationSlug` (único) + migraciones.
- [x] **T2.2** [TE] `prisma/seed-plantillas-sistema.ts`: entidad, dependencia, categorías, activos, cargos, bloques, plantillas, series, aplicación externa + API key, asociaciones.
- [x] **T2.3** [TE] Publicación directa solo en la carga inicial (sin versión publicada), revisión registrada por actor sistema, recuperación de estados intermedios; `--nueva-version` deja borrador.
- [x] **T2.4** [TE] Integrar en `prisma/seed.ts` y script `db:seed:plantillas`; retirar la carga HTTP de `plantillas-bioger.ts` (dejar `--dry-run`).

## Fase 3 — Visibilidad y capacidades (TE)

- [x] **T3.1** [TE] `SesionUsuario.esSuperAdminOps360` desde la sesión better-auth; enlace del ID de organización por slug en el primer ingreso.
- [x] **T3.2** [TE] Filtros `sistema = false` en listados/detalles (categorías, plantillas, versiones, documentos, series) para no superadmin; 404 por id.
- [x] **T3.3** [TE] Reglas de escritura sobre recursos de sistema: superadmin crea versión, edita el borrador, envía, aprueba y publica; 403 `PLANTILLA_SISTEMA` en crear plantilla/categoría, editar metadatos, inactivar, eliminar, asociar.
- [x] **T3.4** [TE] `GET /external/plantillas/por-codigo/:codigo`.

## Fase 4 — Cotización (Ops360)

- [x] **T4.1** [Ops360] `TemplateEnginePort` + adaptador HTTP (`TEMPLATE_ENGINE_URL`, `TEMPLATE_ENGINE_API_KEY`).
- [x] **T4.2** [Ops360] Payloads por plantilla (`quote-template-payloads.ts`) desde solicitud, cliente y desglose; lista de campos sin fuente resuelta con el usuario.
- [x] **T4.3** [Ops360] `generateQuote` genera cotización + contrato según `requiresTransport`, guarda `WasteRequestDocument` (`externalDocumentId`, `templateCode`) y obtiene el PDF; 503 si TE falla.
- [x] **T4.4** [Ops360] UI: quitar la exigencia de subir COTIZACION; el contrato generado pasa a ser el firmable que el cliente descarga, firma y sube en el portal; la cotización generada se muestra solo lectura.

## Fase 5 — Verificación

- [ ] **T5.1** Type-check, lint y suites de ambos repos; seeder ejecutado dos veces sin cambios.
- [ ] **T5.2** Revisión manual del usuario: visibilidad por rol, versionado por superadmin, cotización con documentos generados.
