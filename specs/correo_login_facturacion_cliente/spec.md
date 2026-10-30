# Correo de inicio de sesión y correo de facturación del cliente

## Historia de usuario

Hoy `Client.email` cumple dos funciones: es el correo de facturación (llega de Siesa y sale como `correo` en la cotización/contrato) y también el correo con el que se crea el usuario del portal al invitar o al auto-registrarse. Son datos distintos: el de facturación lo administra Siesa y no debe servir para entrar al portal; el de acceso lo define el cliente o el comercial. Hay que separarlos: el correo actual pasa a ser el **correo de facturación** y se agrega un nuevo campo **email** que es el único con el que el cliente inicia sesión.

## Contexto técnico (estado actual)

- `Client.email String?` (`schema.prisma`, modelo `Client`) sin índice único.
- Usos como **facturación**: `quote-template-payloads.ts` (campo `correo` del payload y validación de datos faltantes → 422), `QuoteContractFields.tsx` (aviso de datos faltantes), `siesa-clients-sync.service.ts` (escribe `payload.email` de Siesa).
- Usos como **acceso**: `clients.service.ts#invitePortalAccess` (exige `client.email` y lo pasa a `ClientPortalProvisioningService.ensureAccountAndInvite`, que crea/reutiliza el `User` con ese correo), `client-portal-registration.service.ts` (crea `User` + `Client` con el mismo `email`).
- Usos para **prellenar el solicitante**: `waste-requests.service.ts` (`existingClient.email` del precheck), `client-portal-requests.service.ts`, `WasteRequestForm.tsx`, `portal/solicitudes.nueva.tsx` (`requesterEmail`).
- Herramienta de IA `client-tools.ts` lista/crea/edita clientes a través de `ClientsService`.
- El login real es `User.email` (better-auth, único global). `ClientPortalAccount` une `Client` ↔ `User`; un cliente puede tener varias cuentas.
- Patrón de unicidad con soft delete: `@@unique([organizationId, documentNumber], where: { deletedAt: null })` (preview `partialIndexes`).
- Proyecto sin producción: datos desechables, se permite migración directa sin fases de transición.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Correo actual | Se renombra a `billingEmail` (columna `billing_email`), conserva sus datos. Viene de Siesa |
| Nuevo `email` | Correo de inicio de sesión. Se usa para invitar al portal y para iniciar sesión |
| Facturación y login | `billingEmail` **nunca** sirve para iniciar sesión ni para invitar |
| Obligatoriedad / unicidad | `email` opcional; si tiene valor, único por organización entre clientes no eliminados |
| Edición del `email` | Si el cliente tiene usuario de portal con ese correo, se actualiza también `User.email` |
| Registro en portal | Solo pide `email` (login). `billingEmail` queda vacío hasta la sincronización con Siesa |
| Correo de facturación con varias direcciones | Siesa puede traer varias separadas por `;`, `,` o espacios (ej. `a@x.co;b@x.co`). Se guarda tal cual; cotización, contrato y prellenado usan solo la primera (2026-10-30) |
| Migración | Script SQL que renombra, agrega la columna, copia el `User.email` del portal a `Client.email` y crea el índice único |

## Decisiones adicionales (a validar si no convienen)

- **Correo en cotización/contrato**: `correo` = `billingEmail`, y si está vacío, `email`. Así un cliente auto-registrado (aún sin Siesa) se puede cotizar. La validación de faltantes (422) solo falla si ambos están vacíos.
- **Prellenado del solicitante** (`requesterEmail`): `billingEmail ?? email`.
- **Normalización**: `email` se guarda con `trim` y en minúsculas, validado como correo. `billingEmail` se guarda como llega (Siesa puede traer formatos no estándar), con `trim`.
- **Usuario vinculado**: es el `User` de una `ClientPortalAccount` del cliente cuyo correo coincide con el `email` anterior del cliente. Si el cliente tiene cuentas pero ninguna coincide (caso heredado), solo se actualiza el cliente.
- **Correo ocupado al editar**: si otro `User` ya usa el nuevo correo → 409 `Ya existe un usuario con el correo "<correo>".` Si otro cliente de la organización ya lo usa → 409 `Ya existe un cliente con el correo de inicio de sesión "<correo>".`
- **Quitar el correo**: si el cliente tiene usuario vinculado, no se puede dejar `email` vacío → 400 `No se puede quitar el correo de inicio de sesión de un cliente con acceso al portal.`
- **Migración con varias cuentas**: si un cliente tiene varias cuentas de portal, se toma la primera invitada (`invited_at` más antigua). Si tras copiar quedan correos repetidos en una organización, la migración aborta listándolos (no hay resolución automática).
- **Registro**: si ya existe un cliente de la organización del portal con ese `email`, el registro responde 409 (además del chequeo actual contra `User`).

## Alcance funcional

### 1. Modelo y migración
- `Client.billingEmail String? @map("billing_email")` (renombre de la columna actual, sin pérdida de datos).
- `Client.email String?` nuevo, `@@unique([organizationId, email], where: { deletedAt: null })`.
- Migración: renombrar → agregar → copiar `lower(User.email)` desde `client_portal_accounts` → pre-chequeo de duplicados → índice.

### 2. Contratos compartidos
- `entities/client.ts`: `billingEmail: string | null` y `email: string | null`.
- `createClientSchema`/`updateClientSchema`: `email` opcional, nullable, formato correo, `trim` + minúsculas; `billingEmail` opcional, nullable, string.
- `clientPortalRegisterSchema` sin cambios (su `email` ya es el de login).

### 3. API
- Repositorio y entidad de clientes persisten/exponen ambos campos.
- `ClientsService.create/update`: unicidad de `email` por organización (409); en `update`, sincronización con `User.email` y bloqueo de vaciado según decisiones.
- `invitePortalAccess`: usa `email`; mensaje si falta: `El cliente no tiene correo de inicio de sesión registrado.`
- `ClientPortalRegistrationService`: guarda `email` (login), `billingEmail` nulo; 409 si el correo ya está en un cliente de la organización.
- Sync Siesa: escribe `billingEmail`; nunca toca `email`.
- Payload de cotización/contrato y precheck/portal: correo de facturación con respaldo al de login.
- Herramienta de IA: lista ambos correos; crear/editar acepta `email` (login) y `billingEmail`.

### 4. Web
- `ClientForm.tsx`: dos campos, "Correo de inicio de sesión" y "Correo de facturación", con ayuda breve (el de facturación viene de Siesa y no sirve para entrar).
- `clients.tsx`: la opción "Invitar al portal" y el texto de confirmación siguen usando `email` (sin cambio funcional).
- `QuoteContractFields.tsx`: aviso de correo faltante solo si faltan ambos.
- `WasteRequestForm.tsx`, `portal/solicitudes.nueva.tsx`: `requesterEmail` = `billingEmail ?? email`.
- `/portal/registro` sin cambios.

## Fuera de alcance
- Varios correos de acceso por cliente o administración de usuarios del portal desde la ficha del cliente.
- Reenviar verificación al cambiar `User.email` (se mantiene `emailVerified = true`, igual que la invitación).
- Cerrar sesiones activas del usuario al cambiar su correo.
- Cambios en notificaciones (ya usan `User.email` del portal) o en el Template Engine.

## Criterios de aceptación
1. Tras la migración, el correo que tenían los clientes aparece como correo de facturación y los clientes con cuenta de portal tienen como `email` el correo con el que ya inician sesión.
2. Invitar al portal usa solo `email`; un cliente con solo `billingEmail` no se puede invitar (400).
3. Iniciar sesión con el `billingEmail` falla (no existe `User` con ese correo, salvo que coincida con el login).
4. Dos clientes de la misma organización no pueden tener el mismo `email` (409); en otra organización sí; un cliente eliminado no bloquea.
5. Editar el `email` de un cliente con acceso al portal cambia el correo con el que inicia sesión; si el correo ya es de otro usuario → 409.
6. La sincronización con Siesa actualiza `billingEmail` y no altera `email`.
7. La cotización usa `billingEmail`; si falta, usa `email`; si faltan ambos → 422.
8. El auto-registro guarda el correo como `email` y deja `billingEmail` vacío.

## Archivos impactados
- `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261030120000_client_login_billing_email/migration.sql`
- `packages/shared/src/entities/client.ts`, `packages/shared/src/schemas/client.ts`
- `apps/api/src/modules/bioger-360/clients/{domain/entities/client.entity.ts,infrastructure/persistence/prisma-client.repository.ts,application/clients.service.ts,application/clients.service.spec.ts}`
- `apps/api/src/modules/bioger-360/client-portal/application/{client-portal-registration.service.ts,client-portal-requests.service.ts}`
- `apps/api/src/modules/bioger-360/siesa/application/{siesa-clients-sync.service.ts,siesa-clients-sync.service.spec.ts}`
- `apps/api/src/modules/bioger-360/waste-requests/{domain/quote-template-payloads.ts,application/waste-requests.service.ts}`
- `apps/api/src/modules/ai/application/tools/client-tools.ts`
- `apps/api/scripts/seed-etapa2.ts`
- `apps/web/src/components/forms/{ClientForm.tsx,QuoteContractFields.tsx,WasteRequestForm.tsx}`, `apps/web/src/routes/portal/solicitudes.nueva.tsx`
- `CLAUDE.md` (modelo `Client`)

## Verificación
- Sin specs nuevos; se ajustan los fixtures existentes.
- `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
- Migración contra BD local: con clientes con y sin cuenta de portal, y con un duplicado sembrado (debe abortar).
- Revisión manual: invitar, iniciar sesión, editar correo de login, sincronizar Siesa, cotizar cliente auto-registrado.
