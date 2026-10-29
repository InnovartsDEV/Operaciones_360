# Plantillas de sistema para la cotización

Toca dos repos: **Ops360** (`AuthModule`) y **TE** (`Template-engine`).

## Contexto

- TE ya tiene el contenido de las plantillas de Bioger definido en código (`api/src/scripts/plantillas-bioger/definiciones.ts`): `COTIZACION_PAB` (categoría `COTIZACIONES`), `CONTRATO_DISPOSICION_FINAL` y `CONTRATO_CICLO_COMPLETO` (categoría `CONTRATOS`). Los códigos son strings sueltos; no hay enum ni nada compartido con Ops360.
- La carga hoy es `api/src/scripts/plantillas-bioger.ts`, un script **HTTP** contra la API de TE: necesita la API corriendo y credenciales (`PLANTILLAS_SUPER_USUARIO/CLAVE`, `BIOGER_REVISOR_CLAVE`, `BIOGER_ORGANIZACION_OPS360_ID`). Sin clave de revisor deja todo en borrador; si una versión quedó en `EN_REVISION`/`APROBADA` la salta; busca categorías por nombre. `prisma/seed.ts` no siembra plantillas.
- Ops360 no genera documentos con TE: la cotización usa documentos firmables estáticos que el comercial sube (`QuoteSignableDocumentForm`, `templateUrl`). Solo existe el proxy `/plantillas-api`.
- TE expone `/external/plantillas/:id/...` con `x-api-key` (`AplicacionExterna`), identificando la plantilla por **id**, no por código.
- Permisos: para sesiones de Ops360, TE pide `plantillas:*`, `categorias:*`, etc. a `POST /api/permissions/check`. El superadmin global de Ops360 obtiene un `Member` `admin` en la org (acceso de soporte), así que hoy puede crear, editar y eliminar plantillas. `PermisosGuard` además deja pasar todo a `esSuperAdmin` (rol `SUPER_ADMIN` de TE). Las categorías no tienen forma de ocultarse.

## Objetivo

1. Un enum único de códigos de plantilla por **categoría → operación**, compartido por ambos repos.
2. Seeders Prisma idempotentes en TE que dejan esas plantillas **publicadas** sin depender de la API ni de credenciales.
3. La cotización de Ops360 genera sus documentos (cotización + contrato) desde TE resolviendo la plantilla por el enum.
4. Las plantillas/categorías de sistema solo las ve el **superadmin global de Ops360**, que puede versionarlas (nueva versión, aprobar, publicar) pero no crearlas, editar su contenido/metadatos ni eliminarlas. El resto de usuarios de plantillas no ve la categoría ni su contenido.

## Decisiones

1. **Enum (fuente de verdad en `@repo/shared`)** — `packages/shared/src/const/system-templates.ts`:
   ```ts
   export const SYSTEM_TEMPLATE_CATEGORIES = { COTIZACIONES: 'COTIZACIONES', CONTRATOS: 'CONTRATOS' } as const;
   export const SYSTEM_TEMPLATES = {
     COTIZACION_PAB: { code: 'COTIZACION_PAB', category: 'COTIZACIONES', operation: 'QUOTE', serie: 'COT-' },
     CONTRATO_DISPOSICION_FINAL: { code: 'CONTRATO_DISPOSICION_FINAL', category: 'CONTRATOS', operation: 'CONTRACT_DISPOSAL', serie: ... },
     CONTRATO_CICLO_COMPLETO: { code: 'CONTRATO_CICLO_COMPLETO', category: 'CONTRATOS', operation: 'CONTRACT_FULL_CYCLE', serie: ... },
   } as const;
   export type SystemTemplateCode = keyof typeof SYSTEM_TEMPLATES;
   ```
   Cada entrada guarda código de plantilla, código de categoría y operación. La **operación** es el uso que Ops360 le da a la plantilla (cotizar, contrato de disposición, contrato de ciclo completo): es un concepto solo de Ops360, que es quien dispara la generación. **TE es agnóstico a la operación**: su espejo `api/src/lib/constants/plantillas-sistema.const.ts` solo lleva códigos de plantilla, códigos de categoría y series; un test de TE compara esos campos contra una copia JSON exportada desde shared (`packages/shared/system-templates.json`, generado en build) para detectar divergencias.
2. **Marca de sistema en TE.** `Categoria.sistema Boolean @default(false)` y `Plantilla.sistema Boolean @default(false)` (migración Prisma en TE). El seeder las crea con `sistema = true`.
3. **Seeder Prisma idempotente en TE** (`api/prisma/seed-plantillas-sistema.ts`, invocado desde `prisma/seed.ts` y como script `db:seed:plantillas`):
   - Upsert por clave natural: entidad por NIT, con `externalOrganizationSlug` = env `BIOGER_ORGANIZACION_OPS360_SLUG` (por defecto `bioger`) y sin `externalOrganizationId` (ver decisión 3b), dependencia `COMERCIAL`, categorías por `(entidad, codigo)`, activos por checksum, cargos + designación por `codigo`, bloques header/footer por `codigo`, plantillas por `(dependencia, codigo)`, series, `AplicacionExterna` "Operations360" + `ApiKeyExterna` (hash de env `OPS360_TEMPLATES_API_KEY`) + asociación a las 3 plantillas.
   - Contenido: reutiliza `armarComponentes` + `definiciones.ts` (pasan a leer códigos del espejo del enum).
   - Publicación directa en BD **solo para la carga inicial**: si la plantilla no tiene ninguna versión `PUBLICADA`, crea la versión, guarda componentes, registra revisión `ENVIADA`/`APROBADA` con actor **sistema** y la publica (`vigenteDesde = hoy`). Si existe un borrador/en revisión/aprobada huérfana de una ejecución previa sin ninguna publicada, la completa (no la salta).
   - Si la plantilla ya tiene una versión publicada, el seeder **no la toca** aunque el contenido en código haya cambiado: después de la carga inicial el contenido lo mantiene el superadmin desde el editor (decisión 5). Para forzar una versión desde código existe la bandera `--nueva-version`, que deja un **borrador** (no publica) para que el superadmin lo revise.
   - Se puede correr N veces sin duplicar nada ni gastar números de versión.
   - El script HTTP `plantillas-bioger.ts` queda solo con `--dry-run` (ensayo de conversión) o se elimina; la carga real pasa al seeder.
3b. **Organización por slug, ID enlazado al primer ingreso.** El único identificador que cambia entre ambientes es el ID de la organización en Ops360. `Entidad` guarda `externalOrganizationSlug` (único) además de `externalOrganizationId` (único, nullable). Cuando llega una sesión de Ops360 cuyo `activeOrganizationId` no corresponde a ninguna entidad, TE consulta el slug de esa organización a Ops360 con la cookie del propio usuario (`GET /api/auth/organization/get-full-organization?organizationId=`, de better-auth) y, si coincide con una entidad que aún no tiene ID, se lo asigna (auditado) y continúa. Desde ahí la búsqueda es por ID como hoy. Nunca se reasigna un ID ya enlazado. Así ningún ambiente necesita copiar IDs a la configuración.
4. **Visibilidad.** En TE, todo listado/detalle de categorías, plantillas, versiones, documentos y series filtra `sistema = false` salvo para el superadmin global de Ops360. "Superadmin global de Ops360" se determina con la sesión externa (better-auth) `user.role` incluye `superadmin` → TE expone `esSuperAdminOps360` en `SesionUsuario`. Acceso directo por id a un recurso de sistema sin ser ese superadmin responde 404.
5. **Capacidades del superadmin sobre plantillas de sistema.** Permitido: crear nueva versión a partir de la publicada, **editar el contenido de ese borrador** (componentes, `inputsSchema`, datos de ejemplo, configuración de página, encabezado/pie), enviar a revisión, aprobar, publicar, ver todo y generar documentos de prueba. Denegado (403 `PLANTILLA_SISTEMA`): crear plantillas o categorías de sistema por UI/API, editar metadatos de la plantilla o categoría (código, nombre, descripción), inactivar/eliminar plantillas o categorías de sistema, cambiar asociaciones de categoría. Estas reglas aplican aunque el superadmin tenga los permisos `plantillas.*` vía Ops360 y aunque sea `SUPER_ADMIN` de TE. Cambiar el `inputsSchema` puede romper el payload que arma Ops360 (decisión 8): al publicar, TE valida la nueva versión contra los `datosEjemplo` y Ops360 detecta el error en la generación (422).
   - El superadmin debe existir como usuario en TE con el mismo correo (TE rechaza sesiones de usuarios no registrados): el seeder lo crea o vincula a partir de env `BIOGER_SUPERADMIN_EMAILS`.
6. **Usuarios normales de plantillas** (con `plantillas:*` en Ops360, incluido `admin` de la org): no ven categorías/plantillas de sistema; sus plantillas propias funcionan igual que hoy.
7. **Integración en la cotización (Ops360).**
   - Nuevo adaptador `TemplateEnginePort` en `bioger-360/waste-requests` (infra HTTP con `x-api-key`, env `TEMPLATE_ENGINE_URL`, `TEMPLATE_ENGINE_API_KEY`).
   - TE agrega `GET /external/plantillas/por-codigo/:codigo` (o filtro `?codigo=`) que resuelve id + versión vigente para la app, sin exponer borradores.
   - Al generar la cotización (`generateQuote`), Ops360 pide a TE: `COTIZACION_PAB` siempre; `CONTRATO_CICLO_COMPLETO` si `requiresTransport`, si no `CONTRATO_DISPOSICION_FINAL`. Arma el payload de cada `inputsSchema` desde la solicitud, el cliente y el desglose (`buildQuoteBreakdown`).
   - Guarda la referencia en `WasteRequestDocument` (`documentKind` `COTIZACION` / `CONTRATO`, nuevo campo `externalDocumentId`, `templateCode`), y descarga el PDF cuando TE lo termina (polling corto o job BullMQ) para servirlo como hoy en portal y correo.
   - Si TE falla, `generateQuote` responde 503 y no cambia el estado (no se cotiza sin documento).
   - El contrato generado es un **documento firmable**: el cliente lo descarga en el portal, lo firma y sube la copia firmada antes de aceptar la cotización, igual que el flujo de firmables de hoy. Lo que cambia es el origen del PDF a descargar: viene de TE para esa solicitud, ya no de un archivo estático (`templateUrl` de `QuoteSignableDocumentForm`). La cotización (`COTIZACION_PAB`) es solo de lectura para el cliente.
   - El requisito de "documento COTIZACION subido" por el comercial se reemplaza por el generado.
8. **Contenido de los datos (payload).** El mapeo campo a campo del `inputsSchema` de cada plantilla vive en Ops360 (`quote-template-payloads.ts`), tipado por `SystemTemplateCode`. Campos sin fuente en Ops360 (p. ej. pólizas, número de contrato) se listan en la tarea correspondiente y se resuelven antes de implementar.

## Fuera de alcance

- Migrar el editor de plantillas a Ops360 (spec aparte).
- Plantillas de sistema para otras organizaciones.
- Firma electrónica.

## Criterios de aceptación

- `@repo/shared` exporta el enum; TE tiene el espejo y un test que falla si divergen.
- `pnpm db:seed` en TE, ejecutado dos veces sobre una BD vacía, deja 2 categorías y 3 plantillas de sistema con una versión `PUBLICADA` cada una, sin duplicados; con versiones ya publicadas no las modifica, y con `--nueva-version` deja un borrador sin publicar.
- Un usuario con `plantillas:*` (no superadmin) no ve categorías/plantillas de sistema ni por listado ni por id.
- El superadmin global de Ops360 las ve, crea nueva versión, edita ese borrador, aprueba y publica; no puede crear plantillas/categorías, editar metadatos ni eliminar (403).
- Generar una cotización en Ops360 produce los PDF de cotización y contrato correcto desde TE; el cliente ve la cotización, descarga el contrato, lo firma y sube la copia firmada antes de aceptar.
- Type-check, lint y suites de ambos repos pasan.
