# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Turborepo/pnpm monorepo implementing an auth module (`AuthModule` / operations360). Started from `create-turbo`; the original `docs` app and `@repo/ui` package have been stripped out. Three real packages remain:

- `apps/api` — NestJS backend, better-auth + Prisma/Postgres.
- `apps/web` — React 19 + Vite frontend, Tailwind v4 + shadcn/ui ("Blaze" palette — orange accent on a zinc neutral base, see `DESIGN.md`). Auth screens (login, register, email verification, 2FA, forgot/reset password, accept-invitation, security settings) plus an admin panel for organizations, areas, zones, disposal sites, scales, parameters, parameter types, members, roles, and an audit log, superadmin-only user management and system settings, an AI chat assistant, a vehicle-scheduling module, and the Bioger 360 waste-request business flow (clients, tariffs, treatments, waste requests, a client-facing portal, Siesa ERP sync) — see Bioger 360 business modules below.
- `packages/shared` — `@repo/shared`, Zod entities shared between api and web (built to `dist/` via `tsc`, consumed as `workspace:*`).

`PRODUCT.md` and `DESIGN.md` at the repo root document product intent and the visual design system respectively — read them before product or visual-design work.

## Commands

Root (turbo-orchestrated):
```
pnpm install
pnpm dev            # builds @repo/shared once, then runs web + api + shared --watch in parallel
pnpm build           # turbo run build (respects ^build dependency order, so shared builds first)
pnpm lint            # turbo run lint
pnpm check-types      # turbo run check-types
pnpm format           # prettier --write on the whole repo
```

`apps/api` (NestJS, cd into `apps/api` first or use `pnpm --filter api <script>`):
```
pnpm dev              # nest start --watch
pnpm build            # nest build
pnpm test             # jest (unit, rootDir: src, *.spec.ts)
pnpm test -- <name>   # run a single spec by name/pattern
pnpm test:watch
pnpm test:cov
pnpm test:e2e         # jest --config ./test/jest-e2e.json
pnpm lint             # eslint --fix
```
Prisma (schema at `apps/api/prisma/schema.prisma`, config in `apps/api/prisma.config.ts`, `DATABASE_URL` from `.env`): standard `prisma migrate dev`, `prisma generate`, `prisma studio` from `apps/api`. `.agents/skills/prisma-*` in that folder document these CLIs in detail if needed.

`apps/web` (Vite, `pnpm --filter web <script>`):
```
pnpm dev       # vite
pnpm build     # tsc -b && vite build
pnpm lint      # eslint .
pnpm preview
```

## Architecture

### Auth (better-auth)

Auth is configured in one place: `apps/api/src/lib/Auth.ts` (`createAuth`), which builds a `betterAuth()` instance with:
- `prismaAdapter` (Postgres) against the shared `PrismaService`.
- Email/password auth requiring email verification, and password reset — both delivered through `MailService` (nodemailer, `apps/api/src/modules/mail`).
- Plugins: `twoFactor` (issuer `operations360`), `username`, `admin` (global/system-level roles, see Authorization below), `organization` (org-scoped roles, `dynamicAccessControl` enabled, `creatorRole: 'admin'`).
- A custom `status` boolean field on `User`.

This is wired into Nest via `@thallesp/nestjs-better-auth`'s `AuthModule.forRootAsync` in `apps/api/src/app.module.ts`, injecting `PrismaService`, `MailService`, `ConfigService`. Better-auth's own routes are mounted under `basePath: '/api/auth'`; app-specific auth endpoints (e.g. `MeController` at `/me`, reading the session via `@Session()`) live in `apps/api/src/modules/auth`.

The frontend mirrors this in `apps/web/src/lib/auth-client.ts` (`createAuthClient` from `better-auth/react`) with the matching `twoFactorClient`/`usernameClient`/`adminClient`/`organizationClient` plugins — `onTwoFactorRedirect` sends users to `/verify-2fa`. Keep client and server plugin lists in sync when adding better-auth plugins.

### Authorization (roles & permissions)

Two independent role systems, don't confuse them:

- **Org-scoped roles** (`Member.role`, better-auth `organization` plugin): built-in code-defined roles are `admin` (full control), `member` (limited — see `memberPermissions` below), and `comercial` (`comercialPermissions` in `access-control.ts` — sales-facing: create/read/update/export waste requests plus `validateClient`/`decideCartera`/`assignMember`/`manageDocuments`, create/update clients and portal invites, read-only treatments/reports/notifications; no `delete` anywhere and no `client:creditStudy`). `BUILT_IN_ROLE_NAMES` in `apps/api/src/lib/role-permissions.ts` lists all three. No `owner` — the org creator becomes `admin` directly (`creatorRole: 'admin'` in `apps/api/src/lib/Auth.ts`). Filtering "my assigned requests" for `comercial` is a plain `assignedMemberId` query param, not server-side row-level scoping.
- **Client-portal role** (`client`, better-auth global role, distinct from both systems above): external customers invited via `POST /api/clients/:id/portal-access`; gated with `@Roles(['client'])` in `client-portal.controller.ts`, not `@MemberHasPermission`/org scoping. See Bioger 360 business modules below.
- **Global role** (`User.role`, better-auth `admin` plugin): normal users have no special global role; `superadmin` is a support/platform role with cross-organization access (see below). Named `superadmin`, not `admin`, specifically so it's never confused with the org role of the same name — they're different DB columns (`User.role` vs `Member.role`) and different guards (`@Roles(...)` vs `@MemberHasPermission(...)`/`@OrgRoles(...)`).

**Permission catalog**: `packages/shared/src/access-control.ts` (`customStatement`/`adminPermissions`/`memberPermissions`) is the single source of truth for what each org role can do on this app's own resources, merged with better-auth's built-in org statements in the `access-control.ts` twins (`apps/web/src/lib/`, `apps/api/src/lib/`). It's read by both apps — including `apps/web/src/routes/roles.tsx`'s create-role form and permission matrix, which render whatever `customStatement` contains, no hardcoded UI per permission. **To add a new permission** (not limited to create/update/delete — any action string works, e.g. `toggleActive`, `export`, `read`): see the recipe comment directly above `customStatement` in that file. `area`/`parameter`'s `toggleActive` and `auditLog`'s `read` are the worked examples to copy.

**Assigning `superadmin`**: no self-service UI on purpose (it's a support/break-glass role, not something a user should be able to grant themselves or each other). Set it directly:
```ts
// via better-auth's admin API (server-side script / REPL)
await auth.api.setRole({ body: { userId: '<id>', role: 'superadmin' } });
```
or `UPDATE users SET role = 'superadmin' WHERE id = '<id>';` directly in Postgres. Once set, the user sees a "Modo soporte" section in the sidebar's organization switcher (`apps/web/src/components/OrgSwitcher.tsx`, see Cross-module patterns) — picking an org calls `POST /api/admin/organizations/:id/access` (grants them an `admin` `Member` row in that org, upserted every time so a stale demotion doesn't stick) then switches `activeOrganizationId` via the normal `authClient.organization.setActive`. After that, every existing org-scoped screen and permission check works unmodified — there's no separate "act as" code path to maintain. `Auth.ts` also blocks a plain org `admin` from changing or removing a superadmin's own `Member` row in that org (role change/removal), so support access can't be revoked by the org it was granted in.

**UI-side gating**: the API guards above are the enforcement layer; `apps/web/src/lib/permissions.ts` mirrors them so the UI doesn't offer actions a user can't perform. `usePermissions()` resolves the active member's role(s) against `GET /api/roles` (which returns the built-in `admin`/`member` roles plus any custom dynamic roles — see Data model below) into `can(resource, action)` / `canAny(resource)`; `requirePermission(queryClient, resource, action?)` in `apps/web/src/lib/route-guards.ts` is the route-level twin, called from each admin-panel route's `beforeLoad` to redirect to `/organizations` if the active member has no access at all to that resource. Every CRUD route (`areas.tsx`, `zones.tsx`, `disposal-sites.tsx`, `scales.tsx`, `parameters.tsx`, `members.tsx`, `roles.tsx`, `audit-log.tsx`) hides its create/edit/delete/toggle controls with `can(...)` instead of relying on the API's 403 alone; `members.tsx` additionally hides the role-select and remove-member controls on the signed-in user's own row so an admin can't lock themselves out of an org. `AppLayout.tsx`'s sidebar nav uses `canAny(resource)` to hide entire links (and whole groups, if nothing in them is visible) a member has no access to. The nav's `label`/`icon`/`resource` data lives in `apps/web/src/lib/nav-links.ts` (`NAV_GROUPS`), imported by both `AppLayout.tsx` and `apps/web/src/lib/organization.ts`'s `resolvePostLoginPath` (see Frontend routing below) so the two stay in sync.

**Editing role permissions**: custom roles (`organizationRole` rows, `isCustom: true`) are editable end-to-end via `authClient.organization.createRole`/`updateRole` (better-auth's dynamic-access-control endpoints) from `apps/web/src/components/forms/RoleForm.tsx`, gated by `ac:update`/`ac:create`. Built-in roles (`admin`/`member`) are code-defined (`adminRole`/`memberRole` in `access-control.ts`, no DB row), and better-auth's own per-org role merge is *additive only* (it can union extra permissions onto a role, never remove them) — insufficient for editing `admin`, which already has everything. Instead, `apps/api/prisma/schema.prisma`'s `RolePermissionOverride` table (`organizationId` + `role` unique) stores a full-replacement permission set per org for `admin`/`member`; `apps/api/src/lib/role-permissions.ts` (`getEffectiveRoles`) resolves the effective permission set (override if present, else the code-defined base) and is the single source both `RolesService.findAll` (so `GET /api/roles` and the UI reflect it) and `apps/api/src/lib/Auth.ts` use. `Auth.ts` wraps `auth.api.hasPermission` right after constructing the `betterAuth()` instance: if an org has any override rows, it resolves permissions itself (mirroring better-auth's own "any assigned role fully authorizes" rule) instead of delegating to the native additive merge; with no overrides, behavior is untouched. Since every `@MemberHasPermission(...)` guard across the ~28 app controllers calls that same `auth.api.hasPermission` in-process, this makes overrides enforce for real server-side without touching any of those controllers. Editing built-in permissions goes through `PATCH /api/roles/built-in/:role` (`RolesController.updateBuiltIn` → `RolesService.setBuiltInPermission`), not the better-auth role endpoints: `admin` requires the global `superadmin` role; `member` requires the `ac:update` permission (so a plain org `admin` can edit `member` and custom roles, but not `admin` itself — matches `roles.tsx`'s `canEditRole()`, which also shows an info tooltip instead of the edit icon when a non-superadmin views the `admin` row).

### Data model

Prisma schema (`apps/api/prisma/schema.prisma`), all with ULID primary keys (`@default(ulid())`):
- better-auth's own tables: `User`, `Session`, `Account`, `TwoFactor`, `Verification` (mapped to snake_case: `users`, `session`, `account`, `two_factor`, `verification`), plus `Organization`, `Member`, `Invitation`, `OrganizationRole` from the `organization` plugin (`organization`, `member`, `invitation`, `organization_role` — the last one is where `dynamicAccessControl` persists custom roles created via `/api/auth/organization/create-role`; built-in `admin`/`member` roles are code-defined, no DB row). `Member` has a `@@unique([organizationId, userId])` constraint — needed for the superadmin support-access upsert (see Authorization above).
- App-specific: `Area`, `Zone`, `DisposalSite`, `Scale` (standalone org-scoped equipment with no `DisposalSite` link — the weighing disposal cell is stored per `DisposalTripEntry`, derived from the `TratamientoTipoResiduo` waste-type + treatment pair), `ParameterType`, `Parameter` (with `ParameterTypeAttribute`, embedded — vehicle-type parameters carry a `capacidad_maxima` attribute plus its unit of measure, read by both waste-requests' trip calculation and route-scheduling's vehicle-capacity port), `SystemSettings` (single-row, superadmin-only: login-attempt/lockout/session/password policy), `AuditLog` (`audit_logs` table — see `apps/api/src/modules/audit`).
- Bioger 360 (`apps/api/prisma/schema.prisma:~376-410, ~549-728, ~781`): `Client` (org-scoped, `document`/`documentNumber`, `creditStatus`, `creditStudyStatus: APROBADO|RECHAZADO`, `creditLimit`, `creditStudyReason/At/By`), `Tariff` (`value`, `annualIncreasePercent`, optional links to vehicle type / waste type / treatment) and `ClientTariffAssignment`, `Treatment` (linked to waste types via a join), `WasteRequest` + `WasteRequestItem`/`WasteRequestDraft`/`WasteRequestDocument` (status enum `PENDIENTE → BLOQUEADA → PENDIENTE_COTIZACION → COTIZADA → PROGRAMADA → CERRADA / RECHAZADA`, plus `RECHAZADA_CLIENTE`; cartera fields `carteraHasOverdue`/`carteraCheckFailed`/`carteraCheckedAt`/`carteraOverdueApproved`). See Bioger 360 business modules below for the flow these models support.

### Cross-module patterns

- **CRUD form extraction**: every admin-panel page under `apps/web/src/routes/*.tsx` (areas, zones, disposal-sites, scales, parameters, parameter-types, roles, members, organizations) keeps its list `useQuery`, table, and delete dialog in the route file, but the create/edit form (its own `useState` + `useMutation`) lives in a sibling component under `apps/web/src/components/forms/` (`AreaForm.tsx`, etc.), rendered inside a shadcn `Dialog` the route owns (`<Dialog open={showForm}>…<DialogContent><XForm/></DialogContent></Dialog>`; the form component renders the `DialogHeader`/`DialogTitle` and footer buttons itself and calls `onDone()` to close). This is deliberate: it keeps typing in a form from re-rendering the route's table/sidebar/breadcrumb, since the parent route component only re-renders on open/close/delete-click, not per keystroke. Follow this pattern for any new CRUD page rather than colocating form state in the route component. **Exception**: the scheduling feature (vehicles, drivers, transportation companies, vehicle assignments, fixed routes) keeps its forms and shared query hooks under `apps/web/src/features/scheduling/` instead of `components/forms/` — see Scheduling module below.
- **Motion**: `motion` (`motion/react`) drives all animation. Shared variants in `apps/web/src/lib/motion.ts` (`fadeUp`, `staggerContainer`, `rowStagger`, `pageFade`); table animation via `MotionTableBody`/`MotionTableRow` from `apps/web/src/components/motion-table.tsx` (mount-only stagger). `AppLayout` wraps pages in `motion.main` keyed by pathname for the cross-route fade. Dialogs rely on their built-in tw-animate-css animation — don't add motion inside them.
- **Particles**: `apps/web/src/components/ParticleBackground.tsx` (`@tsparticles/react` v4 + `@tsparticles/slim`, `ParticlesProvider` + `loadSlim`) — used only in `AuthLayout`'s form panel, disabled under `prefers-reduced-motion`.
- **Sidebar navigation & organization switching**: `AppLayout.tsx` groups admin-panel links into collapsible `SidebarGroup`s (shadcn `Collapsible`; Operación / Administración / Plataforma), filtering both individual links (`canAny(resource)`, see Authorization above) and superadmin-only links, and dropping any group left with no visible items. Switching the active organization happens from `OrgSwitcher.tsx` in the sidebar header (shadcn team-switcher pattern) rather than a dedicated page — it lists the user's own orgs plus, for superadmins, a "Modo soporte" section of every org (`GET /api/admin/organizations`). Every org switch goes through `apps/web/src/lib/organization.ts`'s `switchOrganization()`, which calls `authClient.organization.setActive` and then clears every non-session TanStack Query cache entry (`queryClient.removeQueries`) so org-scoped data (members, areas, roles, …) can't leak between organizations. `/organizations` still exists as a full management page, reachable from the switcher's "Gestionar organizaciones" item. `NavUser.tsx` is the sidebar footer's user menu (avatar, Seguridad, Cerrar sesión).
- **AI chat assistant**: `apps/api/src/modules/ai` exposes one SSE endpoint (`POST /api/ai/chat`, `@Sse`, exempted from the `ApiResponseDto` envelope via `@SkipApiResponse`) streaming a tool-calling chat loop (`AiService.chat`) backed by an OpenAI-compatible LLM (`OPENAI_API_KEY`/`OPENAI_BASE_URL`/`AI_MODEL`/`AI_MAX_TOOL_ROUNDS`, see Env vars). Its `CompanyTools` read the active org's own data (members, areas, roles, parameters, audit log) through the same permission gates as the REST endpoints (`PermissionGate`, `apps/api/src/modules/ai/application/tools/permission-gate.ts`). `apps/web/src/components/chat/` (`ChatWidget`, `ChatPanel`, `MarkdownMessage`) renders it as a floating widget mounted once in `AppLayout.tsx`.
- **Audit log**: `apps/api/src/modules/audit` writes an entry (via the `@Audited('EntityName')` decorator + a global interceptor) on any mutating endpoint that opts in — already applied broadly (areas, zones, disposal sites, scales, parameters, parameter types, members, roles, users, system settings, the superadmin support-access endpoint). `GET /api/audit-logs` (gated by the `auditLog:read` permission) and `apps/web/src/routes/audit-log.tsx` expose it read-only, org-scoped like everything else.
- **Superadmin cross-org**: `apps/api/src/modules/organizations` is the only module that operates outside `activeOrganizationId` scoping — `GET /api/admin/organizations` (list every org) and `POST /api/admin/organizations/:id/access` (grant support access), both gated by the global `superadmin` role via `@Roles(['superadmin'])`, not `@MemberHasPermission`. See Authorization above for the full flow.
- **Scheduling module** (`apps/api/src/modules/route-scheduling`): a self-contained, in-principle-extractable bounded context covering vehicles, drivers, transportation companies, vehicle assignments, fixed routes, the weekly route-schedule view, and vehicle-capacity availability (`RouteSchedulingModule` → `VehiclesModule` / `FixedRoutesModule` / `FleetsModule` / `AvailabilityModule`; see `route-scheduling/README.md`). It never imports `bioger-360` code; instead it declares host ports in `route-scheduling/domain/ports/` (`EXCLUSIVE_DEMAND_PORT`, `CLIENT_DIRECTORY_PORT`, `VEHICLE_CAPACITY_PORT`) that `apps/api/src/modules/bioger-360/scheduling-integration/` (a `@Global()` module) binds to waste-request-backed adapters. `waste-requests.service.ts` consumes the module's public exports (`VehiclesService`, `VehicleAvailabilityService`) the other way — the only direction allowed. On the frontend, the mirror is `apps/web/src/features/scheduling/` (`api/hooks.ts` + `query-keys.ts`, `components/`, `integration/client-reference.ts` for the one host dependency) — `WasteRequestScheduleForm.tsx` (bioger-360 side) is the frontend integration surface, consuming `useActiveVehicles`/`useVehicleAssignments`/`useDrivers` from that feature rather than duplicating fetch logic.

### Bioger 360 business modules (waste requests)

`apps/api/src/modules/bioger-360` is a hexagonal (domain/application/infrastructure per submodule) bounded context implementing the waste-collection request lifecycle for the "Bioger 360" line, integrated with the **Siesa ERP** for client master data and accounts-receivable ("cartera") checks. Unlike `route-scheduling`, its frontend does **not** use the `features/` convention — routes/components sit flat under `apps/web/src/routes/` (`clients.tsx`, `tariffs.tsx`, `treatments.tsx`, `waste-requests.tsx`, `waste-requests_.$id.edit.tsx`, `waste-requests_.new.tsx`, `waste-requests_.settings.tsx`) and `apps/web/src/components/` (`waste-request-status-badge.tsx`, `waste-request-wizard/`, `WasteRequestDocumentsPanel.tsx`).

- **`waste-requests`** (core submodule): a request carries requester/classification/transport/pickup/payment fields, a `clientId` once matched to a Siesa client, cartera fields, quote fields (`quotedValue`, `quoteToken`, TTL from notification settings), and a scheduling link. Status transitions are enforced via `WASTE_REQUEST_STATUS_TRANSITIONS` in `@repo/shared`; `PROGRAMADA`/`COTIZADA` are system/client-only, not settable through the manual `changeStatus` endpoint.
  - **Cartera check / new-client flow**: `precheck`/`create`/`submit` call `CarteraCheckPort` with the requester's document number. No matching Siesa client → forces the draft flow (required documents, e.g. RUT). `resolveStatus`: overdue or check-failed → `BLOQUEADA` (distinct `statusReason` for "Siesa unreachable" vs "confirmed overdue"); otherwise `PENDIENTE`.
  - **Revalidation** (`revalidateClient`, only `BLOQUEADA` + no `clientId`): re-runs a fresh cartera check; if already quoted and now clear, jumps straight to `PROGRAMADA` + provisions a client-portal account; otherwise recomputes status. Runs manually or automatically after a Siesa client sync (`source: 'siesa-sync'`).
  - **Cartera decision** (`decideCartera`, only `BLOQUEADA` with a confirmed overdue): approve → `PENDIENTE_COTIZACION` (+`carteraOverdueApproved`), reject → `RECHAZADA`.
  - **Quote flow** (`generateQuote`, only from `PENDIENTE_COTIZACION`, requires an uploaded `COTIZACION` document): issues a public `quoteToken`, provisions the client portal, emails the quote (includes credit-study status when `paymentTerms === CREDITO`).
  - **Client decision** (`applyClientDecision`, shared by the authenticated client portal and the public quote link): from `COTIZADA` → accept (new client → `BLOQUEADA` pending Siesa client creation; existing client → `PROGRAMADA` pending scheduling) or reject with reason → `RECHAZADA`.
  - **Scheduling** (`confirmScheduling`, only `PROGRAMADA` + pending scheduling): re-checks cartera, computes load, calls `route-scheduling`'s `ScheduledServicesService.scheduleAdHoc`.
  - **Trip/tariff calc**: if trips aren't given manually, `tripsCount = ceil(totalQty / vehicleCapacity)` reads `capacidad_maxima` off the vehicle-type `Parameter`; `tariffValue = tripsCount * Σ item.tariffValue`. Per-item disposal site is derived from the `DisposalSiteWasteType` link (client value must match or the request is rejected with 400); treatment must belong to the item's waste type (`treatmentsService.findByWasteType`).
  - Public, unauthenticated endpoints (`public-waste-requests.controller.ts`, `public-quotes.controller.ts`) drive the same flow via draft tokens for anonymous submitters.
- **`clients`**: org-scoped `Client` CRUD, active toggle, portal invite (`POST :id/portal-access`, perm `client:invitePortal`), and credit study (`PATCH :id/credit-study`, perm `client:creditStudy`, admin/superadmin only — not granted to `comercial`).
- **`tariffs`**: `Tariff` CRUD + status toggle, plus `client-tariffs.controller.ts` for per-client tariff assignment/negotiated value. `findSelectable(ByTreatments)` filters which tariffs a waste-request item can use.
- **`treatments`**: CRUD + active toggle + waste-type association (`assign-treatment-waste-type`), which is what drives treatment preselection on a waste-request item.
- **`siesa`**: external ERP integration — `GET /siesa/clients/sync` (perm `siesa:sync`, audited) pulls/upserts clients and can trigger waste-request revalidation; `GET /siesa/clients/:id/account-statement` (perm `siesa:read`) fetches cartera data. `local-cartera-check.adapter.ts` implements `CarteraCheckPort` against locally synced data (with a `{ fresh: true }` option to force a live Siesa read).
- **`client-portal`**: separate authenticated area for external clients (see the `client` role above) to view their own requests/documents and respond to quotes (`POST .../respond`, same `applyClientDecision` as the public flow). `client-portal-provisioning.service.ts` creates the portal account and sends the invite.
- **`scheduling-integration`**: adapters implementing `route-scheduling`'s host ports so scheduling stays decoupled from bioger-360 (`client-directory.adapter.ts`, `waste-request-demand.adapter.ts`/`-recurring-demand`, `waste-request-service-location.adapter.ts`, `waste-request-client-final-destination.adapter.ts`, `parameter-vehicle-capacity.adapter.ts`, `mail-scheduling-notification.adapter.ts`) — see Scheduling module above for the port-binding pattern this follows.

### Deployment (nginx / Docker)

`apps/web/nginx.conf` reverse-proxies `/api/` to the `api` service inside the Docker Compose network and forwards `X-Forwarded-Proto`, preferring an incoming header when present (so the app sees `https` correctly behind a TLS-terminating proxy).

### API response shape

Every Nest response is normalized through a global interceptor/filter pair registered in `apps/api/src/main.ts`:
- `ResponseInterceptor` wraps any controller return value in `ApiResponseDto.ok(data)` unless it's already an `ApiResponseDto`.
- `HttpExceptionFilter` catches `HttpException`s and returns `ApiResponseDto.fail(message, error, status)`.

Shape: `{ success, statusCode, message?, data?, error?, meta? }` (`apps/api/src/common/res/response.ts`). New controllers don't need to wrap responses manually — just return the payload (or throw) and the interceptor/filter handle the envelope.

`main.ts` also sets: global prefix `api` (so routes are `/api/...`, better-auth is `/api/auth/...`), a global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), `cookieParser`, and CORS with `credentials: true` restricted to `TRUSTED_ORIGINS` (comma-separated env var, defaults to the Vite dev origins).

### Frontend routing

`apps/web` uses TanStack Router with file-based routes in `apps/web/src/routes/*.tsx`: `index` (redirects to `/organizations` or `/login`), `login`, `register`, `forgot-password`, `reset-password`, `verify-email`, `verify-2fa`, `accept-invitation`, `settings.security`, `organizations`, `areas`, `zones`, `disposal-sites`, `scales`, `parameters`, `members`, `roles`, `audit-log`, `clients`, `tariffs`, `treatments`, `waste-requests` (+ `waste-requests_.$id.edit`, `waste-requests_.new`, `waste-requests_.settings` — see Bioger 360 business modules above), plus superadmin-only `users` and `system-settings`, plus `__root`. `apps/web/src/routeTree.gen.ts` is **generated** by the `tanstackRouter` Vite plugin (`vite.config.ts`) from that directory — never hand-edit it, add/rename files under `routes/` instead and let the dev server or build regenerate it. TanStack Query (`src/lib/query-client.ts`) provides data fetching/caching alongside the router.

After login/2FA verification (`login.tsx`, `verify-2fa.tsx`), non-client accounts land via `resolvePostLoginPath` (`apps/web/src/lib/organization.ts`): if the user belongs to exactly one organization, it's set active and they're sent to `/clients` if permitted, else the first `NAV_GROUPS`-ordered link they have permission for, else `/organizations`; belonging to zero or several orgs always falls back to `/organizations` so they pick.

Every authenticated route renders inside `AppLayout` (`apps/web/src/components/AppLayout.tsx`: shadcn `Sidebar` with grouped, permission-filtered collapsible nav — see Cross-module patterns — + breadcrumb, each page passes its own `breadcrumbs` array); the pre-session auth screens use `AuthLayout` instead — a split screen (orange gradient + logo panel left on desktop, particle-backed form panel right). UI primitives are shadcn/ui components under `apps/web/src/components/ui/` (generated via `pnpm dlx shadcn@latest add <name>` from that directory — don't hand-write these, add via the CLI so they stay consistent with `components.json`). See "CRUD form extraction" above for the `components/forms/` convention.

### Env vars

`apps/api/.env` (not committed): `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `WEB_URL`, `TRUSTED_ORIGINS`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `PORT`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `AI_MODEL`, `AI_MAX_TOOL_ROUNDS` (AI chat assistant, see Cross-module patterns), `REDIS_URL` (backs the mail queue, see Mail below). `apps/web/.env`: `VITE_API_URL` (points at the Nest API, default `http://localhost:3000`).

### Mail

All `MailPort` methods (`apps/api/src/modules/mail/domain/ports/mail.port.ts`) are queued, not sent inline: `MAIL_PORT` resolves to `MailQueueAdapter`, which pushes a typed `MailJob` (`apps/api/src/modules/mail/domain/mail-job.ts`) onto a BullMQ `mail` queue (Redis, `REDIS_URL`) and returns immediately — this is what keeps HTTP responses fast regardless of SMTP latency. `MailProcessor` (`infrastructure/processors/mail.processor.ts`, concurrency 5, 3 retries with exponential backoff) consumes the queue and calls the matching method on `NodemailerMailAdapter`, which does the actual SMTP send (pooled transporter, `pool: true`/`maxConnections: 5`, explicit 10s connect/greeting/socket timeouts). Callers (`Auth.ts`, `waste-request-notifications.service.ts`, the scheduling mail adapter) are unaffected by this — they still just call `mailer.sendX(...)` against the unchanged `MailPort` interface.

don't write comments where you are coding