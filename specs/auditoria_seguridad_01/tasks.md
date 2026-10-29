# Requisitos EARS por tarea — Auditoría de seguridad 01

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando se cumplen todos sus requisitos.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Shared

### T1. Eliminar schemas de búsqueda/alta de miembro existente

- **T1-R1** (Ubicuo) `@repo/shared` no deberá exportar `searchUsersSchema`, `SearchUsers`, `createMemberSchema` ni `CreateMember`.
- **T1-R2** (Ubicuo) `@repo/shared` deberá seguir exportando `createMemberAccountSchema`, `setMemberPasswordSchema`, `updateMemberUserSchema` y el resto de schemas de miembro.
- **T1-R3** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2. Eliminar búsqueda global y alta sin consentimiento

- **T2-R1** (Evento) Cuando se llame `GET /api/members/search`, el sistema deberá responder 404.
- **T2-R2** (Evento) Cuando se llame `POST /api/members`, el sistema deberá responder 404.
- **T2-R3** (Ubicuo) El código de la API no deberá contener `searchUsers`, `UserSearchResult`, `SearchUsersDto`, `CreateMemberDto` ni `MembersService.createMember`.
- **T2-R4** (Evento) Cuando se llame `POST /api/members/account` con un email nuevo, el sistema deberá crear la cuenta y el miembro igual que antes.
- **T2-R5** (Evento) Cuando se invite a un miembro por `authClient.organization.inviteMember`, el sistema deberá comportarse igual que antes.

### T3. Helper de cuenta exclusiva

- **T3-R1** (Ubicuo) El sistema deberá exponer en `apps/api/src/lib/` una función que, dado `userId` y `organizationId`, determine si la cuenta es exclusiva según el spec §3.
- **T3-R2** (No deseado) Si el usuario tiene rol global `superadmin`, entonces la función deberá considerarlo no exclusivo.
- **T3-R3** (No deseado) Si el usuario tiene al menos un `Member` en una organización distinta, entonces la función deberá considerarlo no exclusivo.
- **T3-R4** (No deseado) Si el usuario tiene al menos una fila `ClientPortalAccount`, entonces la función deberá considerarlo no exclusivo.
- **T3-R5** (No deseado) Si existe un conductor no eliminado de otra organización con `userId` igual al del usuario, entonces la función deberá considerarlo no exclusivo.
- **T3-R6** (Evento) Cuando no se cumpla ninguna condición de T3-R2 a T3-R5, la función deberá considerar la cuenta exclusiva.
- **T3-R7** (Ubicuo) La función deberá resolver todas las consultas sin cargar filas completas innecesarias (`count`/`select` mínimo).

### T4. Miembros: credenciales solo de cuentas exclusivas

- **T4-R1** (No deseado) Si el objetivo de `POST /api/members/:id/password` no es una cuenta exclusiva de la organización activa, entonces el sistema deberá responder 403 con `Esta cuenta también pertenece a otra organización o portal. Solo su titular puede cambiar sus credenciales; envíale un enlace de restablecimiento.` y no modificar contraseña, sesiones ni contadores de bloqueo.
- **T4-R2** (No deseado) Si el objetivo de `PATCH /api/members/:id/user` no es una cuenta exclusiva de la organización activa, entonces el sistema deberá responder 403 con el mismo mensaje y no modificar nombre, email ni username.
- **T4-R3** (Estado) Mientras el objetivo sea `superadmin`, el sistema deberá seguir respondiendo 403 con `No puedes modificar la cuenta de un superadministrador.`.
- **T4-R4** (Evento) Cuando el objetivo sea una cuenta exclusiva, el sistema deberá fijar la contraseña o actualizar los datos igual que antes.
- **T4-R5** (Estado) Mientras el actor intente cambiar su propia contraseña por este endpoint, el sistema deberá seguir respondiendo 403 con `Cambia tu propia contraseña desde Seguridad.`.

### T5. Conductores: contraseña solo en cuentas exclusivas

- **T5-R1** (No deseado) Si el usuario vinculado al conductor, o el que se resolvería por email, no es exclusivo de la organización activa, entonces `POST /api/drivers/:id/portal-access/password` deberá responder 403 con `Este conductor comparte su cuenta con otra organización. Envía un enlace de acceso para que el conductor defina su contraseña.`.
- **T5-R2** (No deseado) Si se responde el 403 de T5-R1, entonces el sistema no deberá vincular `drivers.userId`, cambiar la contraseña ni borrar sesiones.
- **T5-R3** (Evento) Cuando el usuario sea exclusivo o se cree en esa misma operación, el sistema deberá fijar la contraseña igual que antes.
- **T5-R4** (Evento) Cuando se llame `POST /api/drivers/:id/portal-access` con un email de un usuario `driver` de otra organización, el sistema deberá seguir vinculándolo y enviando el enlace de acceso.
- **T5-R5** (Estado) Mientras el email pertenezca a un usuario sin rol `driver`, el sistema deberá seguir respondiendo 409 como hoy.

---

## Fase 3 — Web

### T6. Limpiar AddMemberForm

- **T6-R1** (Ubicuo) `AddMemberForm.tsx` no deberá contener código comentado de búsqueda ni de alta de usuarios existentes.
- **T6-R2** (Ubicuo) `AddMemberForm.tsx` deberá seguir mostrando la pestaña "Crear cuenta nueva" con `CreateMemberAccountForm`.
- **T6-R3** (Ubicuo) `apps/web` no deberá contener referencias a `/api/members/search` ni a `POST /api/members`.

### T7. Redirect seguro

- **T7-R1** (Ubicuo) `apps/web/src/lib/` deberá exponer `safeRedirect(value: unknown): string | undefined`.
- **T7-R2** (Evento) Cuando `value` sea una ruta interna que empieza con `/` y resuelve al mismo origen, `safeRedirect` deberá devolverla sin cambios.
- **T7-R3** (No deseado) Si `value` no es string, no empieza con `/`, empieza con `//` o `/\`, o resuelve a otro origen, entonces `safeRedirect` deberá devolver `undefined`.
- **T7-R4** (No deseado) Si `value` usa un esquema como `javascript:`, `data:` o `http(s):`, entonces `safeRedirect` deberá devolver `undefined`.
- **T7-R5** (Ubicuo) `validateSearch` de `login.tsx`, `register.tsx` y `verify-email.tsx` deberá usar `safeRedirect`.
- **T7-R6** (Evento) Cuando el redirect sea inválido, el login deberá navegar al destino por defecto (`externalHomePath` / `resolvePostLoginPath`).
- **T7-R7** (Evento) Cuando se llegue desde `accept-invitation` con `redirect=/accept-invitation?id=…`, el flujo deberá seguir funcionando.

### T8. Logout con recarga completa

- **T8-R1** (Ubicuo) El sistema deberá tener un único helper de logout reutilizado por `NavUser.tsx`, `DriverSidebar.tsx` y `PortalSidebar.tsx`.
- **T8-R2** (Evento) Cuando el usuario cierre sesión, el sistema deberá ejecutar `signOut`, `queryClient.clear()` y `clearPersistedQueries()`, y luego `window.location.replace('/login')`.
- **T8-R3** (No deseado) Si `signOut` falla, entonces el sistema deberá limpiar igualmente la caché en memoria y la persistida, y recargar a `/login`.
- **T8-R4** (Evento) Cuando el usuario pulse "atrás" tras el logout, el navegador no deberá volver a la pantalla autenticada previa (sin entrada en el historial).

### T9. Login, 2FA y 401 con recarga completa

- **T9-R1** (Evento) Cuando el login sea exitoso, el sistema deberá navegar con `window.location.assign` (recarga completa) al redirect seguro o al destino por defecto.
- **T9-R2** (Evento) Cuando la verificación 2FA sea exitosa, el sistema deberá navegar con recarga completa.
- **T9-R3** (Evento) Cuando la API responda 401 fuera de `/login`, el sistema deberá limpiar la caché persistida y recargar a `/login`.

---

## Fase 3b — Caché HTTP

### T11. Respuestas de API sin caché en disco

- **T11-R1** (Ubicuo) Toda respuesta bajo `/api/*` deberá incluir `Cache-Control: no-store` y `Pragma: no-cache`, salvo que el endpoint fije explícitamente otro `Cache-Control`.
- **T11-R2** (Ubicuo) Las rutas fuera de `/api` (`/public`, assets servidos por nginx) no deberán verse afectadas.
- **T11-R3** (No deseado) Si se cierra sesión, entonces el navegador no deberá conservar en la caché HTTP respuestas JSON de la API.
- **T11-R4** (Ubicuo) El sistema no deberá enviar `Clear-Site-Data`, para preservar el service worker, el precache y los tiles offline de la PWA.

---

## Fase 4 — Verificación

### T10. Verificación final

- **T10-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T10-R2** (Ubicuo) `pnpm lint` deberá terminar sin errores nuevos.
- **T10-R3** (Ubicuo) La suite existente de `apps/api` deberá pasar; las specs que cubran código eliminado se ajustan o eliminan, sin escribir pruebas nuevas.
- **T10-R4** (Evento) Cuando el usuario haga la revisión manual (crear cuenta, invitar, header `Cache-Control: no-store` en `/api` desde DevTools, fijar contraseña de una cuenta exclusiva y de una compartida, acceso de conductor compartido, logout/login, `?redirect=javascript:alert(1)`), cada caso deberá comportarse según el spec.
