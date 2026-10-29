# Plan — Auditoría de seguridad 01

Spec: [`spec.md`](./spec.md) · Requisitos: [`tasks.md`](./tasks.md)

## Fase 1 — Shared

- [x] **T1.** Eliminar `searchUsersSchema`/`SearchUsers` y `createMemberSchema`/`CreateMember` de `packages/shared/src/schemas/member.ts` y recompilar `@repo/shared`.

## Fase 2 — API

- [x] **T2.** Eliminar `GET /api/members/search` y `POST /api/members`: métodos del controller, `MembersService.searchUsers`/`createMember`, `MemberRepositoryPort.searchUsers` + `UserSearchResult`, implementación Prisma y los DTO `search-users.dto.ts`/`create-member.dto.ts`.
- [x] **T3.** Helper `assertExclusiveAccount(prisma, userId, organizationId)` / `isExclusiveAccount` en `apps/api/src/lib/` que implemente la definición de cuenta exclusiva (spec §3).
- [x] **T4.** `MembersService.resolveTargetUser`: aplicar la regla de cuenta exclusiva en `setMemberPassword` y `updateMemberUser` (403 con el mensaje del spec §5.1).
- [x] **T5.** `DriverPortalProvisioningService.setPassword`: resolver el usuario sin persistir el vínculo, validar exclusividad y solo después vincular y fijar la contraseña (403 del spec §5.2). `grantAccess` sin cambios.

## Fase 3 — Web

- [x] **T6.** Eliminar el código comentado de "Usuarios existentes" en `AddMemberForm.tsx` y los imports sin uso; conservar la pestaña "Crear cuenta nueva".
- [x] **T7.** Helper `safeRedirect(value)` en `apps/web/src/lib/` y aplicarlo en `validateSearch` (y en el uso) de `login.tsx`, `register.tsx` y `verify-email.tsx`.
- [x] **T8.** Logout con recarga completa en `NavUser.tsx`, `DriverSidebar.tsx` y `PortalSidebar.tsx` (helper compartido `signOutAndReload`).
- [x] **T9.** Revisar que login, 2FA y 401 sigan con recarga completa (`window.location.*`) y que el login use `safeRedirect`.

## Fase 3b — Caché HTTP

- [x] **T11.** Middleware global en `apps/api/src/main.ts`: `Cache-Control: no-store` + `Pragma: no-cache` en toda respuesta `/api/*`. Sin `Clear-Site-Data` (rompería service worker, precache y tiles offline de la PWA).

## Fase 4 — Verificación

- [ ] **T10.** `pnpm check-types`, `pnpm lint`, la suite existente de `apps/api` (`pnpm --filter api test`) y la revisión manual del usuario. _(automática OK: tsc sin errores nuevos, lint limpio en archivos tocados, 893/893 tests; pendiente: revisión manual)_
