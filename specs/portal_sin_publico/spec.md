# Portal sin canal público

## Contexto

Hoy existen dos superficies públicas (sin sesión) en el flujo de solicitudes de Bioger 360:

| Superficie | Web | API |
|---|---|---|
| Formulario público de solicitud | `apps/web/src/routes/solicitud.$orgSlug.tsx` (también la abre el portal desde `NewRequestButton.tsx` en pestaña nueva) | `public-waste-requests.controller.ts` → `/api/public/waste-requests/:orgSlug` (org, `me`, catálogos, residuos, precheck, drafts con `x-draft-token`, submit, create) |
| Link público de cotización | `apps/web/src/routes/cotizacion.$token.tsx` + `components/quote/PublicQuoteRespondDialog.tsx` | `public-quotes.controller.ts` + `public-quotes.service.ts` → `/api/public/quotes/:token` (ver, descargar/subir documentos, `verify-email`, `respond`) |

Además, "cliente nuevo" se modela hoy como **solicitud sin `clientId`** (`WasteRequest.clientId === null`): eso dispara el flujo de documentos obligatorios (RUT, etc.), la revalidación (`revalidateClient` solo con `BLOQUEADA` + `clientId === null`), `docsPendientes` (`attachDocsPendientes`) y la aprovisión del portal al cotizar (`CLIENT_PORTAL_PROVISIONING_PORT`).

El correo de cotización (`waste-request-notifications.service.ts`) envía `${webUrl}/cotizacion/${quoteToken}`.

## Objetivo

1. Eliminar toda superficie pública de solicitudes y cotizaciones. El cliente crea, consulta y responde solicitudes **solo desde el portal autenticado** (`/portal`).
2. Modelar "cliente existe en SIESA" con un booleano `Client.siesaVerified` en lugar de inferirlo de `clientId === null`.

El flujo de estados de la solicitud (`PENDIENTE → BLOQUEADA → PENDIENTE_COTIZACION → COTIZADA → PROGRAMADA → CERRADA / RECHAZADA / RECHAZADA_CLIENTE`), la cartera, la cotización, la decisión del cliente y la programación **no cambian**. Solo cambia por dónde entra el cliente y cómo se sabe si es nuevo.

## Decisiones

1. **`Client.siesaVerified`** (`siesa_verified`, `Boolean`, default `false`). La migración pone `true` en todos los clientes existentes.
2. **Cuándo pasa a `true`:** solo con la sincronización manual con SIESA que ya existe (`GET /api/siesa/clients/sync`, botón actual en Clientes). No hay toggle manual nuevo.
   - Hoy `upsertFromSiesa` busca por `code` (id SIESA). Un cliente creado localmente tiene otro `code`, y `Client.document` es `@unique` global, así que el sync fallaría al crear. Nuevo orden de match: primero por `code`; si no, por `documentNumber` normalizado dentro de la org **entre clientes con `siesaVerified = false`**; si encuentra, actualiza sus campos core (incluido `code` = id SIESA) y lo marca `siesaVerified = true`. Todo cliente creado o actualizado por el sync queda `siesaVerified = true`.
   - Tras el sync, la revalidación automática actual pasa a buscar solicitudes `BLOQUEADA` cuyo cliente quedó verificado en este sync (no por `requesterDocumentNumber` + `clientId null`).
3. **Clientes creados localmente nacen `siesaVerified = false`:** auto-registro, creación manual en `/clients` (`POST /api/clients`). El formulario de cliente no expone el campo.
4. **Alta de clientes al portal — dos vías:**
   - **Invitación del comercial** (ya existe): crear Client en `/clients` + `POST /api/clients/:id/portal-access`.
   - **Auto-registro** nuevo: página pública `/portal/registro` (única excepción pública, solo crea cuenta, no solicitudes). Fija a la organización Bioger, resuelta en el servidor por la variable `CLIENT_PORTAL_ORG_SLUG` (sin slug en la URL).
     - Pide: razón social/nombre, tipo y número de documento, email, teléfono, contraseña (+ confirmación).
     - Si el número de documento normalizado ya existe como `Client` en la org (o `document` ya existe globalmente) → **rechaza** con mensaje "Ya existe un cliente con este documento; solicita la invitación a tu comercial". No vincula.
     - Si el email ya existe como `User` → rechaza.
     - Crea `User` (rol global `client`, email sin verificar), `Client` (`siesaVerified = false`, `code` = número de documento normalizado, `isActive = true`) y `ClientPortalAccount`. Usa la verificación de email de better-auth ya configurada; al verificar entra a `/portal`.
     - Endpoint `POST /api/client-portal/register` con `@AllowAnonymous`, `ThrottlerGuard` y validación Zod de `@repo/shared`.
5. **Solicitudes desde el portal:** nueva ruta autenticada `/portal/solicitudes/nueva` que reutiliza `WasteRequestWizard` dentro del layout del portal (misma pestaña). Si el usuario tiene cuentas en varias organizaciones, la ruta pide elegir organización primero (`?org=`).
   - Los datos del solicitante se toman del `Client` de la cuenta del portal (prellenado como hoy hace `me`), el documento no es editable.
   - Endpoints nuevos bajo `/api/client-portal/:organizationId/...` con `@Roles(['client'])` y verificación de que el usuario tiene `ClientPortalAccount` en esa org: catálogos, residuos (paginado, activos), catálogo por residuo, precheck, drafts (crear, subir/listar/borrar documentos, submit) y create. Reemplazan 1:1 los de `public-waste-requests.controller.ts`, sin `x-draft-token`: el draft queda ligado al `userId` + `clientId` y solo ese usuario lo usa.
   - `clientId` sale siempre de la cuenta del portal, nunca del body.
6. **Documentos obligatorios de cliente nuevo** se siguen pidiendo **por solicitud** en el wizard del portal cuando `client.siesaVerified = false` (mismo catálogo `requiredDocumentCodes`), ya no cuando no hay `clientId`.
7. **`WasteRequest.clientId` pasa a `NOT NULL`.** Toda regla basada en `clientId === null` pasa a `client.siesaVerified === false`:
   - `revalidateClient`: aplica a `BLOQUEADA` con cliente no verificado.
   - `attachDocsPendientes`: solicitudes de clientes no verificados.
   - Decisión del cliente al aceptar cotización: cliente no verificado → `BLOQUEADA` (pendiente creación en SIESA); verificado → `PROGRAMADA` (igual que hoy, cambia solo el criterio).
   - Cartera (`CarteraCheckPort`): se consulta con el documento del `Client`. Cliente no verificado se trata como hoy "sin match en SIESA".
8. **Canal interno** (`/waste-requests/new`, comercial): se mantiene, pero ahora **elige un `Client` existente** (verificado o no) con un selector; el documento y datos del solicitante salen del cliente. Ya no se crean solicitudes por número de documento suelto.
9. **Canal:** `WasteRequestChannel.PUBLIC` se renombra a `PORTAL`. La migración convierte filas existentes. Drafts igual.
10. **Cotización solo por portal:**
    - Se eliminan `quoteToken`, `quoteTokenExpiresAt` (`WasteRequest`) y `quoteTokenTtlDays` (settings de notificaciones) junto con su campo en `/waste-requests/settings`.
    - `generateQuote` deja de emitir token y deja de aprovisionar el portal (el cliente ya tiene cuenta). Si el cliente no tiene ninguna `ClientPortalAccount` activa, `generateQuote` responde 409 "El cliente no tiene acceso al portal; envíale la invitación".
    - El correo de cotización enlaza a `${webUrl}/portal/${wasteRequestId}`; sin sesión, `/portal` manda a login y vuelve (`redirect`).
    - La respuesta del cliente sigue por `POST /api/client-portal/waste-requests/:id/respond` (ya existe). Desaparece `verify-email`.
    - `revalidateClient` que hoy aprovisiona portal al pasar a `PROGRAMADA` deja de hacerlo.
11. **Se elimina** (API): `public-waste-requests.controller.ts`, `public-quotes.controller.ts`, `public-quotes.service.ts` (+ spec), DTOs `public-quote-*`, el token de drafts (`WasteRequestDraft.token`) y la lógica `channel: 'PUBLIC'` en servicios. `CLIENT_PORTAL_PROVISIONING_PORT` se conserva solo para la invitación desde Clientes.
12. **Se elimina** (web): `routes/solicitud.$orgSlug.tsx`, `routes/cotizacion.$token.tsx`, `components/quote/PublicQuoteRespondDialog.tsx`, la rama pública de `lib/waste-types.ts`, ramas `orgSlug`/público en el wizard (`useWasteRequestWizard`, `RequesterStep`, `WasteDetailStep`, `waste-request-validation`, `useWasteRequestDraft`, `useWasteRequestPrecheck`), `WasteTypeSelect`, `WasteRequestEditForm` y entradas de `audit-log.ts`/`i18n-errors.ts` exclusivas del flujo público. `NewRequestButton` navega a `/portal/solicitudes/nueva`.
13. **Clientes (admin):** columna/badge "Verificado SIESA" en `/clients` y filtro por `siesaVerified`. Entidad `Client` de `@repo/shared` incluye `siesaVerified` (solo lectura, no en schemas de create/update).
14. **Datos legacy:** ambiente sin producción. La migración borra solicitudes con `clientId` nulo (y sus ítems/documentos/drafts dependientes) antes de aplicar `NOT NULL`.

## Fuera de alcance

- Cambios en estados, cartera, tarifas, programación o rutas.
- Multi-organización en el auto-registro (queda fijo a Bioger).
- Toggle manual de `siesaVerified`.
- Crear el cliente en SIESA desde la app.

## Criterios de aceptación

- No existe ninguna ruta `/api/public/...` de solicitudes ni cotizaciones; `/solicitud/:slug` y `/cotizacion/:token` no existen en la web.
- Un cliente invitado o auto-registrado crea solicitudes desde `/portal/solicitudes/nueva`, sube documentos obligatorios si su cliente no está verificado y responde cotizaciones en `/portal/:id`.
- El auto-registro rechaza documentos o emails ya existentes.
- Un cliente local se marca `siesaVerified = true` al sincronizar con SIESA si su documento coincide, conservando su id, y sus solicitudes `BLOQUEADA` se revalidan.
- El comercial crea solicitudes internas eligiendo un cliente.
- El correo de cotización lleva al detalle en el portal.
- `pnpm check-types`, `pnpm lint` y la suite existente de `apps/api` pasan; `prisma migrate diff` sin drift.
