# Conexión Operations 360 ↔ Template-engine: contexto único, enrolamiento por identidad externa y precedencia de sesión

Toca dos repos: **Ops360** (`Operations360-estandar`) y **TE** (`Template-engine`).

## Contexto

La conexión entre ambos sistemas tiene dos planos:

- **Ops360 API → TE** (generación de PDFs de cotización/contrato): `x-api-key` por organización (`organizationIntegration`). Correcto, no se toca en este spec.
- **Navegador → TE** (`/plantillas-api` detrás de nginx de Ops360): TE valida la cookie better-auth de Ops360. Hoy funciona así (`Template-engine/api/src/modules/auth/services/auth.service.ts`, `session.guard.ts`):
  - `GET {AUTH_API_URL}/api/auth/get-session` (cache 15 s en memoria por hash de cookie).
  - `POST {AUTH_API_URL}/api/permissions/check` con **26 checks** (`CODIGOS_OPS360`), cache 15 s aparte. En Ops360 `checkMany` ejecuta `hasPermission` 26 veces; cada una, en el override de `apps/api/src/lib/Auth.ts`, hace `getSession`, módulos, overrides, member y roles.
  - Busca `Entidad` por `externalOrganizationId`; si no existe, consulta el slug de la org en Ops360 (`get-full-organization`) y enlaza la entidad que tenga ese slug (`externalOrganizationSlug`) — el slug nunca cambia, esta regla se conserva.
  - Busca `Usuario` en TE **por email**. Si no es miembro de la entidad y tiene ≥1 permiso concedido, **crea `Usuario` + `UsuarioEntidad` dentro del guard** (`enrolarUsuarioExterno`), con username generado y `nombre = email`.
  - Permisos efectivos = permisos locales de roles TE (excluyendo los 26 que gobierna Ops360) ∪ permisos concedidos por Ops360. `esSuperAdminOps360` sale de parsear el string `user.role` de better-auth.
  - En TE hay además login local con cookie `sid` (12 h, path `/`). `SessionGuard` revisa **primero `sid`**; solo si no hay `sid` válido mira better-auth.

Problemas concretos:

1. **Cálculo de permisos caro**: 2 HTTP + 26 `hasPermission` completos por cache miss de 15 s.
2. **Enrolamiento frágil**: identidad por email (cambiar correo en Ops360 rompe el acceso), creación silenciosa en el guard, no refleja la baja de la organización ni sincroniza nombre/correo, deja filas huérfanas.
3. **Doble sesión**: un `sid` local viejo gana sobre la cookie de Ops360; cambiar de usuario/empresa en Ops360 no cambia la identidad en TE y el logout de Ops360 no revoca `sid`.
4. **Catálogo duplicado a mano**: los 26 permisos que Ops360 gobierna están en `Template-engine/.../permisos-ops360.const.ts` y en `packages/shared/src/access-control.ts`; un permiso nuevo no llega a TE hasta editarlo a mano.

## Objetivo (quick wins)

1. Un solo endpoint de contexto en Ops360 que devuelva identidad + organización + member + permisos efectivos; TE hace 1 llamada por cache miss.
2. Enrolamiento con identidad externa estable usando la tabla `identidades_externas` que TE ya tiene (sin migración de esquema).
3. Precedencia de sesión: si hay cookie de Ops360, manda Ops360; el login local de TE queda solo para despliegues standalone (`AUTH_API_URL` vacío).
4. Un solo contrato de permisos en `@repo/shared` con test espejo en TE.

## Decisiones

### 1. Endpoint de contexto (Ops360)

`GET /api/integrations/template-engine/context`, con sesión better-auth + `@RequireActiveOrg()` (mismo patrón que `permissions.controller.ts`), sin permiso extra: TE lo necesita aunque el usuario no tenga permisos.

Respuesta (envelope normal):

```ts
type TemplateEngineContext = {
  user: {
    id: string;            // ULID de User en Ops360
    email: string;
    name: string;
    emailVerified: boolean;
    isSuperAdmin: boolean; // user.role incluye 'superadmin' (misma regla que web/src/lib/roles.ts)
  };
  organization: { id: string; slug: string; name: string };
  member: { id: string; role: string } | null;
  permissions: string[];   // "plantillas:read", "documentos:manageSeries", ...
};
```

- Si no hay `Member` activo para (org activa, usuario): `member: null`, `permissions: []`. El superadmin sin member no obtiene permisos por esta vía (misma regla que `hasPermission`; el acceso de soporte existente crea el `Member`).
- `permissions` = unión de los permisos de los roles asignados en `member.role` (separados por coma), con la misma resolución que el override de `hasPermission`:
  - `getEffectiveRoles(prisma, orgId, customRoles, overrides)`: built-in (`admin`, `member`, `comercial`, `bascula`) con `RolePermissionOverride` si existe; custom desde `organizationRole`.
  - `resolveGrantedPermissions(effectiveRoles, member.role)` de `@repo/shared`.
  - `filterGrantedByModules(granted, await getEnabledModules(prisma, orgId))`. Hoy los 6 recursos (`plantillas`, `documentos`, `fragmentos`, `bloques`, `cargos`, `categorias`) no están en `RESOURCE_MODULE`, así que el filtro es no-op; se aplica igual por consistencia.
- **Resolver compartido**: extraer en `apps/api/src/lib/role-permissions.ts` un helper `getEffectiveMemberRoles(prisma, orgId, memberRole)` (carga overrides + `organizationRole` + roles efectivos + asignados). Lo usan el override de `hasPermission` en `Auth.ts` (conserva su semántica por rol con `ac.newRole(...).authorize(requested)` y el atajo a nativo cuando no hay overrides) y el servicio de contexto. Sin dos implementaciones.
- Servicio nuevo `template-engine-context.service.ts` + controller `template-engine-context.controller.ts` en `apps/api/src/modules/integrations/template-engine/`, en un módulo `template-engine-context.module.ts` importado por `app.module.ts`. El controller de settings existente no se mueve.

### 2. Contrato de permisos único (`@repo/shared`)

`packages/shared/src/template-engine-permissions.ts`:

```ts
export const TEMPLATE_ENGINE_PERMISSION_MAP = {
  'plantillas:read': 'plantillas.leer',
  'plantillas:create': 'plantillas.crear',
  'plantillas:update': 'plantillas.editar',
  'plantillas:approve': 'plantillas.aprobar',
  'plantillas:publish': 'plantillas.publicar',
  'plantillas:manageAssets': 'plantillas.activos',
  'plantillas:delete': 'plantillas.eliminar',
  'documentos:generate': 'documentos.generar',
  'documentos:read': 'documentos.leer',
  'documentos:void': 'documentos.anular',
  'documentos:manageSeries': 'documentos.gestionar_series',
  'fragmentos:read': 'fragmentos.leer',
  'fragmentos:create': 'fragmentos.crear',
  'fragmentos:publish': 'fragmentos.publicar',
  'bloques:read': 'bloques.leer',
  'bloques:create': 'bloques.crear',
  'bloques:publish': 'bloques.publicar',
  'cargos:read': 'cargos.leer',
  'cargos:create': 'cargos.crear',
  'cargos:update': 'cargos.editar',
  'cargos:delete': 'cargos.eliminar',
  'categorias:read': 'categorias.leer',
  'categorias:create': 'categorias.crear',
  'categorias:update': 'categorias.editar',
  'categorias:delete': 'categorias.eliminar',
  'categorias:associateTemplates': 'categorias.asociar_plantillas',
} as const;
```

- `packages/shared/scripts/export-template-engine-permissions.cjs` emite `packages/shared/template-engine-permissions.json` en el build de shared (mismo patrón que `export-system-templates.cjs`).
- Ops360: test que valida que las claves del mapa son exactamente las acciones de los 6 recursos en `customStatement` (26).
- TE: `permisos-ops360.const.ts` se mantiene (código TE → `{ resource, action }`) y se le agrega el mapa inverso; test espejo `permisos-ops360.const.spec.ts` lee el JSON exportado (`OPS360_TEMPLATE_ENGINE_PERMISSIONS_JSON` o ruta hermana `Operations360-estandar/packages/shared/template-engine-permissions.json`) y falla si divergen; también valida que cada código TE existe en `PERMISOS`.

### 3. TE consume el contexto

- Nuevo `OpsContextService` (`Template-engine/api/src/modules/auth/services/ops-context.service.ts`), reemplaza a `OpsPermissionsService` (se elimina con su spec):
  - `GET {AUTH_API_URL}/api/integrations/template-engine/context` con la cookie de better-auth, timeout 3 s.
  - Cache en memoria 15 s por `hash(cookieValue)`, máximo 500 entradas (misma política actual).
  - 401/403 de Ops360 → `UnauthorizedException`/`ForbiddenException`; 5xx, red o cuerpo inválido → `ServiceUnavailableException`.
  - Devuelve `{ user, organization, member, permisos: PermisoCodigo[] }` (mapea `permissions` con el contrato).
- `validarSesionExterna(contexto, dependenciaSolicitada, exigirDependencia)`:
  - `emailVerified === false` → 401 `Correo no verificado`.
  - Sin organización activa → 403.
  - `member === null` → 403 `No pertenece a esa entidad`.
  - `Entidad` por `externalOrganizationId = organization.id`; si no existe, enlazar por slug con el `organization.slug` que trae el contexto (`enlazarEntidadPorSlug` deja de llamar a `get-full-organization`). Requiere `entidad.estado`.
  - Resuelve el usuario con el servicio de provisioning (decisión 4) y arma la sesión igual que hoy: permisos locales de roles TE que no sean `esPermisoOps360` ∪ `contexto.permisos`; `esSuperAdminOps360 = contexto.user.isSuperAdmin`; `origen: 'BETTER_AUTH'`.
- `BetterAuthService`: se eliminan `getSession`, `slugDeOrganizacion` y su cache. Se conservan `extractCookie`, `hasCookie`, `cookiesDeSesion`, `cerrarSesion`, `habilitado`.
- `AuthService`: se eliminan `enrolarUsuarioExterno`, `crearUsuarioYMembresia`, `usernameDesdeCorreo`, `usernameDisponible` y sus dependencias de `BetterAuthService`/`OpsPermissionsService`.

### 4. Enrolamiento por identidad externa

Sin migración de esquema: usar `IdentidadExterna` de TE (`usuario_id`, `issuer`, `externalId`, `metadata`, único `(issuer, externalId)`).

- Nuevo `ExternalUserProvisioningService` (`api/src/modules/auth/services/external-user-provisioning.service.ts`), invocado por `validarSesionExterna`; único lugar que crea o vincula usuarios. `USUARIO_CON_ACCESOS` y `UsuarioConAccesos` pasan a `api/src/modules/auth/services/usuario-accesos.ts`.
- Clave: `issuer = 'ops360'`, `externalId = contexto.user.id`. El email deja de ser la clave de identidad.
- Reglas de `resolverUsuario(contexto, entidadId)`:
  1. Busca `IdentidadExterna(ops360, userId)` con su `Usuario` y accesos.
  2. **Transición** (no hay identidad): busca `Usuario` por email en minúsculas.
     - Si existe y no tiene identidad `ops360` → crea la fila `IdentidadExterna` (auditada con `usuario.identidad_vinculada`, `origen: 'ENROLAMIENTO_OPS360'`) y continúa.
     - Si existe pero ya está atada a otro `externalId` de `ops360` → 403.
     - Si no existe → alta (regla 4).
  3. Usuario encontrado: `estado === false` → 403 (TE puede desactivar un usuario). Si Ops360 tiene member activo y `UsuarioEntidad` falta o está inactiva → upsert activo (auditado). Sincroniza `nombre` y `email` si cambiaron (si el email nuevo choca con otro usuario TE → 409 con mensaje claro).
  4. Alta nueva: solo si `contexto.member != null` y `contexto.permisos.length > 0` (misma condición de hoy); si no → 403 `Usuario no registrado en plantillas`. Crea en una transacción: `Usuario` (`nombre = contexto.user.name || email`, `email`, `username` único generado como hoy), `UsuarioEntidad` activa, `IdentidadExterna`, auditoría `usuario.creado` + `usuario.membresia_agregada` con `origen: 'ENROLAMIENTO_OPS360'`.
  5. Idempotente ante carrera: ante `P2002` (identidad, email o username) re-lee la identidad/email y continúa o responde el error definido.
- Si Ops360 quita al miembro de la organización, en el siguiente request `contexto.member === null` → 403 aunque queden filas locales en TE. El vínculo `UsuarioEntidad` de TE no manda en modo federado.
- Añadir `USUARIO_IDENTIDAD_VINCULADA: 'usuario.identidad_vinculada'` en `acciones.const.ts` de TE.

### 5. Precedencia de sesión y login local

- `SessionGuard`:
  - Si `betterAuth.habilitado && betterAuth.hasCookie(cookieHeader)` → ruta federada (`OpsContextService` + `validarSesionExterna`). **No** se consulta `sid` local ni se cae a él si la validación externa falla.
  - Si no hay cookie de Ops360 → ruta local actual (`sid` + `validateSession`).
- Config `LOCAL_LOGIN_ENABLED`: default `false` si `AUTH_API_URL` está definido, `true` si está vacío; el valor explícito de la env manda.
  - `POST /auth/login` con login local deshabilitado → 403 `El inicio de sesión local está deshabilitado. Ingrese desde Operations 360.`
  - Nuevo `@Public() GET /auth/config` → `{ loginLocalHabilitado: boolean }`.
- TE web (`web/src/pages/login.tsx`): consultar `/auth/config`; si `loginLocalHabilitado` es falso, mostrar el aviso de ingreso por Operations 360 en vez del formulario.
- Logout federado sin cambios: limpia `sid` si existe y llama a `POST {AUTH_API_URL}/api/auth/sign-out` cuando hay cookie de Ops360.
- Despliegue standalone de TE (sin `AUTH_API_URL`) no cambia.

### 6. Mensaje de error en Ops360 web

`apps/web/src/features/pom/orders/lib/plantillas-client.ts`: el 401/403 deja de decir "Pide que registren tu usuario en plantillas con el mismo correo" y pasa a un mensaje por permisos ("Tu rol no tiene permiso para usar el motor de plantillas. Pide a un administrador que te asigne el permiso de plantillas.").

## Archivos

### Ops360 (`Operations360-estandar`)

| Archivo | Acción |
|---|---|
| `apps/api/src/lib/role-permissions.ts` | + `getEffectiveMemberRoles` y `isSuperAdminRole` |
| `apps/api/src/lib/Auth.ts` | Usar `getEffectiveMemberRoles` en el override de `hasPermission` (misma semántica) |
| `apps/api/src/modules/integrations/template-engine/infrastructure/template-engine-context.service.ts` | Nuevo |
| `apps/api/src/modules/integrations/template-engine/infrastructure/http/template-engine-context.controller.ts` | Nuevo (`GET /api/integrations/template-engine/context`) |
| `apps/api/src/modules/integrations/template-engine/template-engine-context.module.ts` | Nuevo; importar en `apps/api/src/app.module.ts` |
| `packages/shared/src/template-engine-permissions.ts` | Nuevo (mapa + tipo `TemplateEngineContext`); exportar en `packages/shared/src/index.ts` |
| `packages/shared/scripts/export-template-engine-permissions.cjs` + `packages/shared/package.json` | Nuevo script, encadenado al `build` de shared |
| `apps/web/src/features/pom/orders/lib/plantillas-client.ts` | Mensaje 403 |

### Template-engine

| Archivo | Acción |
|---|---|
| `api/src/modules/auth/services/ops-context.service.ts` | Nuevo |
| `api/src/modules/auth/services/ops-permissions.service.ts` + spec | Eliminar |
| `api/src/modules/auth/services/external-user-provisioning.service.ts` | Nuevo |
| `api/src/modules/auth/services/usuario-accesos.ts` | Nuevo (mover `USUARIO_CON_ACCESOS`/`UsuarioConAccesos`) |
| `api/src/modules/auth/services/auth.service.ts` | `validarSesionExterna` por contexto; quitar métodos de enrolamiento |
| `api/src/modules/auth/services/better-auth.service.ts` + spec | Quitar `getSession`, `slugDeOrganizacion` |
| `api/src/modules/auth/auth.module.ts` | Providers de los servicios nuevos; fuera `OpsPermissionsService` |
| `api/src/lib/guards/session.guard.ts` | Precedencia Ops360 → federado; si no, local |
| `api/src/modules/auth/controllers/auth.controller.ts` | `LOCAL_LOGIN_ENABLED`, `GET /auth/config` |
| `api/src/lib/constants/permisos-ops360.const.ts` | Mapa inverso desde el contrato |
| `api/src/modules/auditoria/models/acciones.const.ts` | + `USUARIO_IDENTIDAD_VINCULADA` |
| `web/src/pages/login.tsx` | Aviso cuando el login local está deshabilitado |

## Pruebas

- **Ops360**: `role-permissions.spec.ts` (built-in, override, custom, unión entre roles, sin member, flag superadmin) y paridad del listado de contexto contra `hasPermission` para los 26 checks; test de contrato (26 claves = acciones de los 6 recursos de `customStatement`); `template-engine-context.service.spec.ts`.
- **TE**: `ops-context.service.spec.ts` (mapeo, cache, 401/403/5xx), `external-user-provisioning.service.spec.ts` (alta nueva, existente por identidad, transición por email, email en conflicto, usuario desactivado, sync nombre/email, membresía reactivada, alta sin permisos rechazada), `auth.service.spec.ts` actualizado (fusión de permisos, member null → 403, email no verificado → 401), `session.guard.spec.ts` (ambas cookies → federado; solo `sid` → local; cookie Ops360 inválida no cae a `sid`), `permisos-ops360.const.spec.ts` (espejo del contrato).
- **Manual**: login Ops360 → preview de plantilla; rol `comercial` (solo `plantillas:read`); usuario sin permiso → 403 con mensaje nuevo; quitar member en Ops360 → 403 al siguiente request; `sid` viejo de otro usuario + cookie Ops360 → manda Ops360; cambio de correo en Ops360 → sigue entrando y TE actualiza el email; `POST /auth/login` en embebido → 403.

## Orden de despliegue

1. Ops360 (additivo: contexto + contrato + resolver compartido). No rompe la integración actual.
2. TE (empieza a consumir `/context`, precedencia, provisioning). Si TE sale antes que Ops360, `/context` responde 404 y TE rechaza sesiones externas.

## Fuera de alcance

- Sesión federada propia de TE (cookie/TTL, revocación por back-channel) — etapa 2.
- Eliminar `POST /api/permissions/check`.
- Permisos TE que Ops360 no gobierna (`usuarios.*`, `roles.*`, `auditoria.leer`, `dependencias.*`, `aplicaciones_externas.*`).
- Cambiar el enlace por slug (el slug nunca cambia; la regla actual se conserva).
- Polling síncrono de generación de PDFs / cola de documentos.

## Criterios de aceptación

- TE hace 1 sola llamada HTTP a Ops360 por cache miss para validar sesión y obtener permisos (antes: 2 HTTP + 26 `hasPermission`).
- `GET /api/integrations/template-engine/context` devuelve permisos idénticos a lo que autoriza `hasPermission` para los 26 checks, incluidos overrides y roles custom.
- Un usuario nuevo con member activo y ≥1 permiso mapeado entra y queda con fila en `identidades_externas` (`issuer='ops360'`); un usuario existente se vincula una vez por email y se audita; un usuario sin member o con `estado=false` en TE recibe 403.
- Con cookie de Ops360 presente, `sid` local nunca decide la identidad; con `AUTH_API_URL` definido, `POST /auth/login` responde 403 y TE web muestra el aviso.
- El test espejo de TE falla si el mapa de permisos difiere de `@repo/shared`.
- Type-check, lint y suites de `apps/api` (Ops360) y de la API de TE pasan.
