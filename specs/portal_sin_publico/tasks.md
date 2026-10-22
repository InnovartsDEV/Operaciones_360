# Requisitos EARS por tarea — Portal sin canal público

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos compartidos

### T1.1 Prisma

- **T1.1-R1** (Ubicuo) `Client` deberá declarar `siesaVerified Boolean @default(false) @map("siesa_verified")`.
- **T1.1-R2** (Ubicuo) `WasteRequest.clientId` deberá ser obligatorio con relación a `Client`.
- **T1.1-R3** (Ubicuo) `WasteRequestChannel` deberá tener los valores `PORTAL` e `INTERNAL`, sin `PUBLIC`.
- **T1.1-R4** (Ubicuo) El esquema no deberá contener `quoteToken`, `quoteTokenExpiresAt` ni `quoteTokenTtlDays`.
- **T1.1-R5** (Ubicuo) `WasteRequestDraft` no deberá tener `token` y deberá referenciar `userId` (usuario que lo creó, en ambos canales) y `clientId`.

### T1.2 Migración SQL

- **T1.2-R1** (Evento) Cuando se aplique la migración, el sistema deberá poner `siesa_verified = true` en todos los clientes existentes.
- **T1.2-R2** (Evento) Cuando se aplique la migración, el sistema deberá borrar las solicitudes con `client_id` nulo y sus ítems, documentos y registros dependientes antes de aplicar `NOT NULL`.
- **T1.2-R3** (Evento) Cuando se aplique la migración, el sistema deberá convertir `PUBLIC` a `PORTAL` en solicitudes y drafts.
- **T1.2-R4** (Evento) Cuando se aplique la migración, el sistema deberá borrar los drafts existentes no consumidos y las columnas de token.
- **T1.2-R5** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración.

### T1.3 Shared

- **T1.3-R1** (Ubicuo) La entidad `Client` deberá exponer `siesaVerified`; los schemas de create/update de cliente no deberán aceptarlo.
- **T1.3-R2** (Ubicuo) El query de listado de clientes deberá aceptar un filtro opcional `siesaVerified`.
- **T1.3-R3** (Ubicuo) `@repo/shared` deberá exportar `clientPortalRegisterSchema` con nombre, tipo de documento, número de documento, email, teléfono y contraseña con confirmación.
- **T1.3-R4** (Ubicuo) El schema de creación interna de solicitud deberá exigir `clientId`.
- **T1.3-R5** (Ubicuo) `@repo/shared` no deberá exportar tipos de cotización pública ni `quoteTokenTtlDays`, y deberá compilar sin errores.

## Fase 2 — Backend

### T2.1 Siesa sync

- **T2.1-R1** (Evento) Cuando el sync reciba un cliente SIESA cuyo `code` existe, el sistema deberá actualizarlo y marcar `siesaVerified = true`.
- **T2.1-R2** (Evento) Cuando el `code` no exista pero haya un cliente no verificado de la org con el mismo `documentNumber` normalizado, el sistema deberá actualizar ese cliente (incluido `code`), conservando su `id`, y marcar `siesaVerified = true`.
- **T2.1-R3** (Evento) Cuando no haya match, el sistema deberá crear el cliente con `siesaVerified = true`.
- **T2.1-R4** (Evento) Cuando termine el sync, el sistema deberá revalidar (`source: 'siesa-sync'`) las solicitudes `BLOQUEADA` de los clientes que pasaron de no verificado a verificado.
- **T2.1-R5** (No deseado) Si un cliente falla al guardarse, entonces el sistema deberá omitirlo sin bloquear el resto (comportamiento actual).

### T2.2 Waste requests

- **T2.2-R1** (Ubicuo) Ninguna regla de negocio deberá depender de `clientId === null`; el criterio de cliente nuevo deberá ser `client.siesaVerified === false`.
- **T2.2-R2** (Estado) Mientras el cliente de la solicitud no esté verificado, el sistema deberá exigir los documentos obligatorios del catálogo al enviar y marcar `docsPendientes` si faltan.
- **T2.2-R3** (Evento) Cuando se llame `revalidateClient` sobre una solicitud `BLOQUEADA` de cliente no verificado, el sistema deberá re-ejecutar la cartera; en otro caso, deberá rechazar con 409.
- **T2.2-R4** (Evento) Cuando el cliente acepte una cotización, el sistema deberá pasar a `BLOQUEADA` si el cliente no está verificado y a `PROGRAMADA` si lo está.
- **T2.2-R5** (Ubicuo) La consulta de cartera deberá usar el documento del `Client` de la solicitud.
- **T2.2-R6** (No deseado) Si una creación interna llega sin `clientId` o con un cliente de otra organización, entonces el sistema deberá responder 400/404.
- **T2.2-R7** (Ubicuo) Los datos del solicitante (nombre, documento) deberán tomarse del `Client`, no del body.

### T2.3 Cotización

- **T2.3-R1** (Evento) Cuando se genere una cotización, el sistema deberá pasar a `COTIZADA` sin emitir token ni aprovisionar el portal.
- **T2.3-R2** (No deseado) Si el cliente no tiene ninguna `ClientPortalAccount`, entonces `generateQuote` deberá responder 409 sin cambiar el estado.
- **T2.3-R3** (Evento) Cuando se envíe el correo de cotización, el enlace deberá ser `${WEB_URL}/portal/${wasteRequestId}`.
- **T2.3-R4** (Ubicuo) `revalidateClient` no deberá aprovisionar cuentas de portal.
- **T2.3-R5** (Ubicuo) Los settings de notificaciones no deberán leer ni escribir TTL de cotización.

### T2.4 Endpoints del portal

- **T2.4-R1** (Ubicuo) El sistema deberá exponer bajo `/api/client-portal/:organizationId/` catálogos, residuos activos paginados, catálogo por residuo, precheck, drafts (crear, subir/listar/borrar documentos, submit) y create.
- **T2.4-R2** (Ubicuo) Todos deberán exigir el rol global `client`.
- **T2.4-R3** (No deseado) Si el usuario no tiene `ClientPortalAccount` en `:organizationId`, entonces el sistema deberá responder 403.
- **T2.4-R4** (Ubicuo) El `clientId` de la solicitud deberá resolverse desde la cuenta del portal, ignorando cualquier valor del body.
- **T2.4-R5** (No deseado) Si un usuario usa un draft creado por otro usuario, entonces el sistema deberá responder 404.
- **T2.4-R6** (Ubicuo) Las solicitudes creadas por estos endpoints deberán tener canal `PORTAL`.

### T2.5 Auto-registro

- **T2.5-R1** (Ubicuo) El sistema deberá exponer `POST /api/client-portal/register` anónimo, con throttling y validación por `clientPortalRegisterSchema`.
- **T2.5-R2** (Ubicuo) La organización deberá resolverse por `CLIENT_PORTAL_ORG_SLUG`.
- **T2.5-R3** (No deseado) Si `CLIENT_PORTAL_ORG_SLUG` no está definida o no existe, entonces el sistema deberá responder 503.
- **T2.5-R4** (No deseado) Si el número de documento normalizado o el `document` ya existe como cliente, entonces el sistema deberá responder 409 con el mensaje de pedir invitación al comercial.
- **T2.5-R5** (No deseado) Si el email ya existe como usuario, entonces el sistema deberá responder 409.
- **T2.5-R6** (Evento) Cuando el registro sea válido, el sistema deberá crear `User` con rol `client`, `Client` con `siesaVerified = false` y `code` = documento normalizado, y `ClientPortalAccount`, y enviar la verificación de email.
- **T2.5-R7** (No deseado) Si falla la creación de `Client` o `ClientPortalAccount`, entonces el sistema no deberá dejar un `User` huérfano.

### T2.6 Eliminación de lo público

- **T2.6-R1** (Ubicuo) No deberán existir rutas `/api/public/waste-requests/...` ni `/api/public/quotes/...`.
- **T2.6-R2** (Ubicuo) No deberán existir `PublicWasteRequestsController`, `PublicQuotesController`, `PublicQuotesService`, sus DTOs ni su spec.
- **T2.6-R3** (Ubicuo) La suite existente de `apps/api` deberá pasar.

## Fase 3 — Frontend

### T3.1 Wizard

- **T3.1-R1** (Ubicuo) El wizard no deberá contener ramas por `orgSlug` ni encabezado `x-draft-token`.
- **T3.1-R2** (Opcional) Donde el wizard corra en el portal, deberá usar los endpoints `/api/client-portal/:organizationId/...` y mostrar el solicitante como solo lectura.
- **T3.1-R3** (Estado) Mientras el cliente no esté verificado, el wizard deberá mostrar el paso de documentos obligatorios.

### T3.2 Portal

- **T3.2-R1** (Ubicuo) El portal deberá tener la ruta `/portal/solicitudes/nueva` en su layout.
- **T3.2-R2** (Estado) Mientras el usuario tenga cuentas en varias organizaciones, la ruta deberá pedir la organización antes del wizard.
- **T3.2-R3** (Evento) Cuando se pulse "Nueva solicitud", el sistema deberá navegar en la misma pestaña a `/portal/solicitudes/nueva`.
- **T3.2-R4** (Evento) Cuando un usuario sin sesión abra `/portal/...`, el sistema deberá enviarlo a login y devolverlo a la URL original tras autenticarse.

### T3.3 Registro

- **T3.3-R1** (Ubicuo) La web deberá exponer `/portal/registro` con `AuthLayout` y los campos de `clientPortalRegisterSchema`.
- **T3.3-R2** (Evento) Cuando el registro termine, la página deberá indicar que se envió el correo de verificación.
- **T3.3-R3** (Evento) Cuando el API responda 409, la página deberá mostrar el mensaje traducido junto al campo correspondiente.
- **T3.3-R4** (Ubicuo) Login deberá enlazar a `/portal/registro`.

### T3.4 Solicitud interna

- **T3.4-R1** (Ubicuo) `/waste-requests/new` deberá pedir un cliente con selector buscable antes del wizard.
- **T3.4-R2** (Ubicuo) La edición de solicitudes no deberá tener ramas públicas.

### T3.5 Clientes y settings

- **T3.5-R1** (Ubicuo) `/clients` deberá mostrar un badge "Verificado SIESA" / "No verificado" y filtrar por ese estado.
- **T3.5-R2** (Ubicuo) `/waste-requests/settings` no deberá mostrar el TTL de cotización.

### T3.6 Eliminación web

- **T3.6-R1** (Ubicuo) No deberán existir las rutas `/solicitud/$orgSlug` ni `/cotizacion/$token` ni `PublicQuoteRespondDialog`.
- **T3.6-R2** (Ubicuo) `lib/waste-types.ts`, `audit-log.ts` e `i18n-errors.ts` no deberán referenciar endpoints públicos.

## Fase 4 — Verificación

### T4.1 Automática

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar.
- **T4.1-R2** (Ubicuo) `prisma migrate diff` no deberá mostrar drift.
- **T4.1-R3** (Ubicuo) El código no deberá contener `/public/waste-requests`, `/public/quotes`, `quoteToken` ni `'PUBLIC'` como canal.

### T4.2 Manual

- **T4.2-R1** (Evento) Cuando el usuario recorra auto-registro, invitación, solicitud desde portal (verificado y no verificado), cotización, respuesta en portal, sync SIESA que verifica un cliente local y solicitud interna, cada paso deberá comportarse según la spec.
