# Plan — Portal sin canal público

Spec: [`spec.md`](./spec.md) · Requisitos: [`tasks.md`](./tasks.md)

## Fase 1 — Datos y contratos compartidos

- [x] **T1.1** Prisma: `Client.siesaVerified`; `WasteRequest.clientId` NOT NULL; `WasteRequestChannel.PUBLIC → PORTAL`; quitar `quoteToken`/`quoteTokenExpiresAt` y `quoteTokenTtlDays`; `WasteRequestDraft` sin `token` y con `userId`/`clientId`.
- [x] **T1.2** Migración SQL: `siesa_verified = true` en existentes, borrar solicitudes sin cliente (y dependientes), renombrar valor del enum, aplicar `NOT NULL`, borrar columnas de token.
- [x] **T1.3** `@repo/shared`: `Client.siesaVerified`, filtro de clientes por verificación, canal `PORTAL`, quitar tipos de cotización pública y `quoteTokenTtlDays`, schema `clientPortalRegisterSchema`, `CreateWasteRequest` interno con `clientId` obligatorio.

## Fase 2 — Backend

- [x] **T2.1** Siesa sync: match por `code`, luego por `documentNumber` entre no verificados; marca `siesaVerified = true`; revalidación automática por clientes verificados en el sync.
- [x] **T2.2** Waste requests: reemplazar todo criterio `clientId === null` por `client.siesaVerified === false` (precheck, create/submit, `resolveStatus`, `revalidateClient`, `attachDocsPendientes`, `applyClientDecision`, cartera); canal interno exige `clientId`.
- [x] **T2.3** Cotización: `generateQuote` sin token ni aprovisionamiento, 409 si el cliente no tiene cuenta de portal; correo con link `/portal/:id`; quitar aprovisionamiento en `revalidateClient`; quitar TTL de settings.
- [x] **T2.4** Portal: endpoints `/api/client-portal/:organizationId/...` (catálogos, residuos, catálogo por residuo, precheck, drafts + documentos, submit, create) con `@Roles(['client'])` + verificación de cuenta; drafts ligados a usuario.
- [x] **T2.5** Auto-registro: `POST /api/client-portal/register` (anónimo, throttled), `CLIENT_PORTAL_ORG_SLUG`, creación de User/Client/ClientPortalAccount, rechazos por documento o email existente.
- [x] **T2.6** Eliminar controladores, servicio, DTOs y spec públicos; limpiar módulo, AI tools y specs existentes que los referencien para que la suite pase.

## Fase 3 — Frontend

- [x] **T3.1** Wizard sin modo público: quitar ramas `orgSlug`/token; recibe una "fuente" (portal por `organizationId` o interna) para catálogos, residuos, drafts y create.
- [x] **T3.2** Portal: ruta `/portal/solicitudes/nueva` (selector de org si hay varias), `NewRequestButton` navega ahí; `/portal` redirige a login con retorno.
- [x] **T3.3** Página `/portal/registro` (AuthLayout) + enlace desde login.
- [x] **T3.4** Interno: `/waste-requests/new` con selector de cliente; edición sin ramas públicas.
- [x] **T3.5** Clientes: badge "Verificado SIESA" y filtro; settings de solicitudes sin TTL de cotización.
- [x] **T3.6** Eliminar `solicitud.$orgSlug.tsx`, `cotizacion.$token.tsx`, `PublicQuoteRespondDialog.tsx`, rama pública de `lib/waste-types.ts`, entradas exclusivas en `audit-log.ts`/`i18n-errors.ts`.

## Fase 4 — Verificación

- [x] **T4.1** `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`; `prisma migrate diff` sin drift; grep sin referencias a `/public/waste-requests`, `/public/quotes`, `quoteToken`, `PUBLIC`.
- [ ] **T4.2** Revisión manual del usuario: auto-registro, invitación, crear solicitud desde portal (cliente verificado y no verificado), cotizar, responder en portal, sync SIESA que verifica un cliente local, solicitud interna eligiendo cliente.
