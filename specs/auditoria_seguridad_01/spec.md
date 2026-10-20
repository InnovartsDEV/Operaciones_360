# Auditoría de seguridad 01 — Toma de cuentas entre organizaciones y ciclo de sesión en el cliente

Fecha: 2026-10-20 · Origen: auditoría de seguridad del proyecto (hallazgo crítico #1) + requerimiento de recarga en login/logout.

Plan: [`plan.md`](./plan.md) · Requisitos: [`tasks.md`](./tasks.md)

## 1. Contexto

Un usuario (`User`) puede pertenecer a varias organizaciones (`Member`), tener cuenta en el portal de clientes (`ClientPortalAccount`) o estar vinculado a conductores (`drivers.userId`) de una o varias organizaciones. Hoy, varios endpoints de una organización permiten modificar credenciales de usuarios que **no pertenecen exclusivamente** a esa organización, lo que permite la toma de cuentas entre tenants.

### 1.1 Cadena de ataque — miembros (crítico)

1. `GET /api/members/search?q=` (`members.controller.ts`, `prisma-member.repository.ts:47`) busca por email en **todos** los usuarios de la plataforma, sin filtrar por organización. Permite enumerar emails de staff de otras organizaciones, clientes del portal y conductores.
2. `POST /api/members { userId, role }` (`members.service.ts:47`) agrega cualquier usuario existente a la organización llamando `addMember` del lado servidor: sin invitación ni consentimiento.
3. `POST /api/members/:id/password` y `PATCH /api/members/:id/user` (`members.service.ts:126-204`) cambian la contraseña o el email del usuario. `resolveTargetUser` (`members.service.ts:209`) solo protege a `superadmin`.

Resultado: un admin de la organización A (o cualquier rol con `member:create` + `member:setPassword`/`member:updateUser`) puede tomar la cuenta de un admin de la organización B. El 2FA de la víctima es la única mitigación.

La UI ya no usa los pasos 1 y 2: la pestaña "Usuarios existentes" de `AddMemberForm.tsx` está comentada. Siguen activos en la UI **"Crear cuenta nueva"** (`CreateMemberAccountForm` → `POST /api/members/account`, que falla si el email ya existe) e **"Invitar miembro"** (`InviteMemberForm` → `authClient.organization.inviteMember`, que exige aceptación del usuario). Ninguno de los dos se ve afectado por este spec.

### 1.2 Cadena de ataque — conductores (alto)

`DriverPortalProvisioningService.resolveDriverUser` (`driver-portal-provisioning.service.ts:133`) reutiliza cualquier usuario existente con rol `driver` cuyo email coincida. La organización B puede crear un conductor con el email de un conductor de la organización A, y después `POST /api/drivers/:id/portal-access/password` le cambia la contraseña a esa cuenta compartida.

Decisión: **se permite compartir** el usuario conductor entre organizaciones, pero **no se permite fijar contraseña** cuando el usuario no es exclusivo de la organización que hace la operación. El envío de enlace de acceso/restablecimiento (`POST :id/portal-access`) sigue permitido, porque la credencial la define el dueño del correo.

### 1.3 Redirección abierta / XSS en login

`login.tsx`, `register.tsx` y `verify-email.tsx` aceptan `?redirect=` sin validar. `login.tsx` ejecuta `window.location.assign(redirect ?? destination)` tras autenticarse:

- `?redirect=https://sitio-falso.com` → redirección abierta (phishing post-login).
- `?redirect=javascript:...` → ejecución de JS en el origen de la app con la sesión recién creada.

### 1.4 Recarga completa en el ciclo de sesión

Requerimiento del usuario: al hacer login y logout, la página debe recargarse por completo para no dejar en memoria el estado de la sesión anterior (caché de TanStack Query, estado de componentes, historial de peticiones de la pestaña).

Estado actual:

| Momento | Hoy | Objetivo |
|---|---|---|
| Login (`login.tsx`) | `window.location.assign` (recarga completa) | Mantener, con `redirect` validado |
| Verificación 2FA (`verify-2fa.tsx`) | `window.location.assign` (recarga completa) | Mantener |
| Sesión expirada / 401 (`api-client.ts:44`) | `window.location.href = '/login'` tras limpiar el persister | Mantener |
| Logout (`NavUser.tsx`, `DriverSidebar.tsx`, `PortalSidebar.tsx`) | `navigate({ to: '/login' })` (navegación SPA, sin recarga) | Recarga completa con `window.location.replace('/login')` |

Nota: la recarga limpia la memoria JS. El panel *Network* de DevTools solo se vacía si "Preserve log" está desactivado; esa opción la controla el navegador, no la app.

## 2. Objetivos

- O1. Ninguna organización puede agregar sin consentimiento a un usuario existente.
- O2. Ninguna organización puede enumerar usuarios de otras organizaciones.
- O3. Una organización solo puede fijar la contraseña o cambiar el email/username de cuentas **exclusivas** suyas.
- O4. Los conductores pueden compartir usuario entre organizaciones, pero solo se puede fijar la contraseña si el usuario es exclusivo de la organización que la fija.
- O5. El parámetro `redirect` solo acepta rutas internas.
- O6. Logout, login, 2FA y 401 terminan con recarga completa del documento.

## 3. Definiciones

**Cuenta exclusiva de la organización X**: usuario que cumple todo lo siguiente:

- No tiene rol global `superadmin`.
- Sus `Member` pertenecen únicamente a X (cero o una fila, siempre de X).
- No tiene filas `ClientPortalAccount` en ninguna organización.
- Todos los `drivers` no eliminados con `userId` igual a ese usuario pertenecen a X.

## 4. Alcance

### Dentro

- API `members`: eliminar `GET /api/members/search` y `POST /api/members` con su servicio, puerto, repositorio y DTO.
- `@repo/shared`: eliminar `searchUsersSchema`/`SearchUsers` y `createMemberSchema`/`CreateMember`.
- Web: eliminar el código comentado de "Usuarios existentes" en `AddMemberForm.tsx`, conservando la pestaña "Crear cuenta nueva".
- API `members`: `setMemberPassword` y `updateMemberUser` exigen cuenta exclusiva.
- API `drivers`: `setPassword` exige cuenta exclusiva; `grantAccess` y la vinculación compartida se mantienen.
- Helper compartido en API para evaluar "cuenta exclusiva".
- Web: validación de `redirect` en `login`, `register` y `verify-email`.
- Web: logout con recarga completa en los tres sidebars.

### Fuera (specs posteriores de la auditoría)

- Endpoints públicos que filtran cartera y tarifas (#2).
- Verificación de email, signup abierto, `revokeSessionsOnPasswordReset` (#3).
- Guard de membresía para endpoints con solo `@RequireActiveOrg` y sesiones de exmiembros (#4).
- Headers de seguridad, `trust proxy`, throttler, lockout, uploads públicos (#5–#8).
- Pantallas nuevas en la UI. Los errores 403 se muestran con el mecanismo de errores existente.

## 5. Comportamiento esperado

### 5.1 Miembros

- `GET /api/members/search` y `POST /api/members` responden 404 (la ruta ya no existe).
- `POST /api/members/account` e invitaciones: sin cambios.
- `POST /api/members/:id/password` y `PATCH /api/members/:id/user`:
  - Objetivo `superadmin` → 403 `No puedes modificar la cuenta de un superadministrador.` (sin cambio).
  - Objetivo no exclusivo → 403 `Esta cuenta también pertenece a otra organización o portal. Solo su titular puede cambiar sus credenciales; envíale un enlace de restablecimiento.`
  - Objetivo exclusivo → comportamiento actual.

### 5.2 Conductores

- `POST /api/drivers/:id/portal-access`: sin cambios (puede vincular un usuario `driver` existente y envía un enlace).
- `POST /api/drivers/:id/portal-access/password`:
  - Usuario vinculado o resuelto no exclusivo de la organización → 403 `Este conductor comparte su cuenta con otra organización. Envía un enlace de acceso para que el conductor defina su contraseña.`, sin vincular ni modificar nada.
  - Usuario exclusivo o recién creado → comportamiento actual.

### 5.3 Redirect

- Se acepta solo si es string, empieza con `/`, no empieza con `//` ni `/\`, y al resolverlo contra `window.location.origin` mantiene el mismo origen.
- Si no es válido, se ignora y se usa el destino por defecto.

### 5.4 Recarga

- Logout: `signOut` → `queryClient.clear()` → `clearPersistedQueries()` → `window.location.replace('/login')`. Si `signOut` falla (por ejemplo, sin conexión), se limpia igual y se recarga.
- Login, 2FA y 401: se mantienen con recarga completa.

### 5.5 Caché HTTP

- Toda respuesta `/api/*` lleva `Cache-Control: no-store` + `Pragma: no-cache`: el navegador no guarda en disco JSON con datos de clientes, cartera o miembros que sobreviva al logout.
- No se usa `Clear-Site-Data`: `"storage"` des-registra el service worker y borra IndexedDB/localStorage; `"cache"` vacía Cache Storage (precache y tiles del mapa). La PWA y el modo offline quedan intactos; los datos offline de TanStack (IndexedDB) ya se borran en el logout.
- Excepción conocida: las fotos de evidencia (`client-portal.controller.ts:61`, `weighing.controller.ts:140`) fijan `Cache-Control: private` explícitamente y conservan ese comportamiento.

## 6. Riesgos y consideraciones

- Algún admin podría depender de fijar la contraseña de usuarios compartidos. Mitigación: el mensaje 403 indica el camino alternativo (enlace de restablecimiento o de acceso).
- Las cuentas de staff creadas con `CreateMemberAccount` y que solo están en una organización siguen siendo gestionables.
- `window.location.replace` evita que "atrás" vuelva a una pantalla autenticada.
