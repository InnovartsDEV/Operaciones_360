# Ajustes por empresa: consecutivos, tiquete y app del conductor genérica

Estado: **aprobado por el dueño el 2026-12-17; ninguna fase empezada.**
Reparto: **opencode escribe el código** siguiendo este documento. **Claude audita** al terminar cada fase (ver "Auditoría") y corrige los errores.

## Contexto

Gan Dynamic es una transportadora de carga que no tiene los módulos Residuos (`WASTE`) ni Báscula (`WEIGHING`). Lo que hoy está fijo con la forma de trabajar de BIOGER tiene que configurarse por empresa.

- **Códigos.** Se arman con prefijos escritos en el código:
  - solicitudes `PAB-00001`, en `apps/api/src/modules/pom/waste-requests/application/folio.service.ts`;
  - servicios `SRV-000001`, en `apps/api/src/modules/tms/fixed-routes/application/scheduled-service-number.service.ts`;
  - propuestas `PRG-000001`, con `DELIVERY_PROPOSAL_FOLIO_PREFIX` en `packages/shared/src/schemas/delivery-proposal.ts:49`;
  - el tiquete solo muestra el número.
- **Tiquete.** El logo de BIOGER es fijo (`yms/disposal-trips/infrastructure/assets/ticket-logo.png`). Las filas están en `rowsOf()` de `pdfkit-ticket.renderer.ts` y los textos en `ticket-layout.config.ts`. El encabezado se guarda en `organization.metadata.ticketHeader` (`packages/shared/src/entities/organization-weighing.ts`).
- **App del conductor.** Sigue atada a residuos:
  - exige número de manifiesto, al menos un "tipo de residuo" y una foto (`packages/shared/src/schemas/driver-portal.ts:15-43`);
  - exige tarifas del cliente (`assertClientWasteTypes` en `driver-portal.service.ts`);
  - sus textos dicen recolección, báscula y celda;
  - los documentos del vehículo son fijos e incluyen la póliza ambiental (`packages/shared/src/const/vehicle-documents.ts`);
  - la lista de salida es fija;
  - no distingue entre recoger y entregar, y no tiene prueba de entrega;
  - el aviso al cliente dice "Recolección realizada", "Tipo de residuo" y "Celda".

### Decisiones del dueño

1. **Consecutivos:** cada empresa define prefijo, cantidad de dígitos, año opcional, reinicio anual y número inicial.
2. **Tiquete:** logo de la empresa, filas visibles y textos. El papel sigue siendo de 80 mm.
3. **Parada del conductor:** documento con nombre configurable (manifiesto, remesa…), productos opcionales, prueba de entrega con nombre, documento y firma, y mínimo de fotos configurable.
4. **Quién edita:** se controla con permisos nuevos en la matriz de roles, no con un rol fijo.
5. **BIOGER no cambia en nada.** Las migraciones escriben a las empresas que ya existen su comportamiento de hoy. Las empresas nuevas arrancan con valores genéricos.

## Reglas para opencode (obligatorias)

1. Antes de empezar, leer `CLAUDE.md` de la raíz, `PRODUCT.md` y `DESIGN.md`. **No escribir comentarios en el código.**
2. No editar a mano `apps/web/src/routeTree.gen.ts` ni los componentes de `apps/web/src/components/ui/`.
3. Correr `git status` al empezar. Hay archivos con cambios sin commit que no son de esta tarea. Tocar solo los archivos de la fase en curso; si uno de ellos ya tiene cambios ajenos, avisar antes de editarlo.
4. No agregar excepciones a `apps/api/src/architecture.spec.ts` ni a `scripts/check-architecture.mjs`. Si hace falta cruzar áreas, usar un puerto.
5. Después de cambiar `packages/shared`, compilarlo (`pnpm --filter @repo/shared build`) **antes** de correr jest del API.
6. Si se quita un modelo de Prisma o se renombra una entidad auditada, revisar `MODEL_BY_ENTITY_TYPE` en `core/audit/infrastructure/http/audit.interceptor.ts`.
7. Los esquemas de actualización parcial usan `patchSchemaOf` (`packages/shared/src/lib/patch-schema.ts`); lo revisa `src/lib/update-schemas.spec.ts`.
8. **No hacer commit ni push.** El dueño decide después de la auditoría.
9. Al terminar cada fase:
   - correr las verificaciones de la fase;
   - pegar la salida en el resumen junto con la lista de archivos tocados;
   - **detenerse** para la auditoría. No empezar la siguiente fase.
10. Si algo de este documento no coincide con el código, parar y reportarlo en vez de improvisar.

## Fase A · Base de ajustes y permisos

### Datos

- Modelo nuevo `OrganizationSetting` (tabla `organization_settings`):
  - `id` uuid `uuidv7()`;
  - `organizationId` (`organization_id`, FK a `organization`, `onDelete: Cascade`);
  - `section`: enum `OrganizationSettingSection` con `SEQUENCES`, `TICKET` y `DRIVER_APP`;
  - `config` `Json @default("{}")`;
  - `createdAt` y `updatedAt` `timestamptz(3)`;
  - único `(organizationId, section)`.
- Migración `2026121xxxxxxx_organization_settings` con la tabla, más inserts de las secciones de cada empresa existente con su comportamiento de hoy (ver "Valores de hoy" en las fases B, C y D). No insertar nada para empresas que no existen.
- La tabla entra al filtro por organización automáticamente porque tiene `organizationId`.

### Shared

- Crear `packages/shared/src/entities/organization-settings.ts`:
  - un esquema Zod por sección (`sequencesSettingsSchema`, `ticketSettingsSchema`, `driverAppSettingsSchema`), cada campo con `.default(...)` igual al **valor genérico** de empresa nueva;
  - `parseOrganizationSettings(section, json)`, que devuelve la sección completa aunque el JSON venga vacío o incompleto (mismo estilo que `parseWeighingSettings`);
  - los tipos exportados.
  - En esta fase cada sección puede tener solo los campos de su fase; las fases siguientes los agregan.
- Exportarlo desde `packages/shared/src/index.ts`.
- En `packages/shared/src/access-control.ts` agregar el recurso `organizationSettings: ['read', 'updateSequences', 'updateTicket', 'updateDriverApp']`, siguiendo la receta escrita encima de `customStatement`:
  - `adminPermissions` recibe todas las acciones;
  - `memberPermissions` y `comercialPermissions` no reciben ninguna.
- En `packages/shared/src/lib/organization-modules.ts`, `RESOURCE_MODULE.organizationSettings = 'TMS_CORE'`.

### API

- Módulo nuevo `apps/api/src/modules/core/organization-settings/` con `application/organization-settings.service.ts` e `infrastructure/http/organization-settings.controller.ts`. Registrarlo en `app.module.ts`.
- Servicio:
  - `get(organizationId, section)` lee la fila y aplica `parseOrganizationSettings`; si no hay fila, devuelve los valores por defecto;
  - caché por empresa y sección de 30 s con invalidación, copiando el patrón de `apps/api/src/lib/organization-modules.ts`;
  - `update(organizationId, section, input)` hace upsert del JSON ya validado y normalizado.
- Exportar el servicio para que lo usen las fases B, C y D.
- Endpoints, con `@RequireActiveOrg()`:
  - `GET /organization/settings/:section`, con `organizationSettings:read`;
  - `PUT /organization/settings/:section`, con el permiso de la sección (`updateSequences`, `updateTicket` o `updateDriverApp`), cuerpo validado con el esquema de la sección (400 con el mensaje de Zod) y `@Audited('OrganizationSetting')`.
  - `TICKET` responde 403 si la empresa no tiene `WEIGHING`. Como el módulo depende del parámetro `:section`, validarlo en el servicio con `isModuleEnabled` (`apps/api/src/lib/organization-modules.ts`), con el mismo mensaje que `apps/api/src/common/decorators/requires-module.decorator.ts`.
  - `:section` acepta `sequences`, `ticket` y `driver-app`; cualquier otro valor responde 400.
  - El superadmin pasa por modo soporte, como en el resto de la plataforma; no hay código especial.

### Web

- Feature nueva `apps/web/src/features/core/organization-settings/` con:
  - `pages/OrganizationSettingsPage.tsx`;
  - `api/` con hooks de TanStack Query, claves `['organization-settings', section]`;
  - `components/` con un formulario por pestaña. Seguir el patrón "CRUD form extraction" de CLAUDE.md: el estado del formulario va en el componente, no en la página.
- Ruta delgada `apps/web/src/routes/organization-settings.tsx` con `beforeLoad: requirePermission(queryClient, 'organizationSettings')`.
- Enlace "Ajustes de la empresa" en `apps/web/src/lib/nav-links.ts`, grupo Administración, con recurso `organizationSettings`.
- Pestañas:
  - Consecutivos (fase B);
  - Tiquete (fase C), solo si `hasModule('WEIGHING')`;
  - App del conductor (fase D).
- En esta fase cada pestaña puede mostrar solo un estado vacío.
- Los botones de guardar se ocultan sin el permiso de la sección (`can('organizationSettings', 'updateX')`).
- Etiqueta de auditoría en `apps/web/src/features/core/audit-log/lib/audit-log.ts`: `OrganizationSetting: 'Ajustes de la empresa'`. **Ese archivo ya tiene cambios ajenos sin commit: agregar solo esa línea.**

### Verificación A

- `pnpm --filter @repo/shared build`, `pnpm --filter api test`, `pnpm --filter api exec tsc --noEmit -p tsconfig.json`, `pnpm --filter web exec tsc -b` y `pnpm --filter web lint`.
- Prueba nueva del servicio: valores por defecto sin fila, parseo de un JSON incompleto y rechazo de una sección inválida.
- Caso nuevo `scripts/modelo-estandar/casos/58-ajustes-empresa.mjs`, contra la API de la rama en el puerto 3001:
  - el superadmin crea una empresa propia (como `casos/57`);
  - un administrador lee y guarda cada sección;
  - un rol personalizado sin `organizationSettings` recibe 403 al leer;
  - un rol con `read` pero sin `updateSequences` recibe 403 al guardar;
  - `ticket` sin `WEIGHING` responde 403;
  - queda una entrada en `audit_logs`.

## Fase B · Consecutivos

### Sección `SEQUENCES`

`{ orderFolio, serviceNumber, proposalFolio, weighingTicket }`. Cada uno con:
- `prefix`: texto de 0 a 10 caracteres, `[A-Z0-9]`, se guarda en mayúsculas;
- `digits`: entero de 3 a 10;
- `includeYear`: booleano;
- `resetYearly`: booleano;
- `startAt`: entero ≥ 1.

Reglas de validación:
- `resetYearly` exige `includeYear`. Sin año, un reinicio anual repetiría códigos, y `orders` y `schedule_proposals` tienen único `(organizationId, folio)`.
- `weighingTicket` no acepta `resetYearly` ni `includeYear`, porque `ticketNumber` es un entero único por empresa.

Valores:

| Consecutivo | Genérico (empresa nueva) | Hoy (migración, empresas existentes) |
|---|---|---|
| orderFolio | `SOL`, 5 dígitos | `PAB`, 5 dígitos |
| serviceNumber | `SRV`, 6 dígitos | `SRV`, 6 dígitos |
| proposalFolio | `PRG`, 6 dígitos | `PRG`, 6 dígitos |
| weighingTicket | sin prefijo, 1 dígito | sin prefijo, 1 dígito (`Tiquete No. 123`) |

En todos: sin año, sin reinicio y `startAt` 1. Para que el tiquete pueda tener 1 dígito, permitir `digits` de 1 a 10 solo en `weighingTicket`.

### Código

- `packages/shared/src/lib/sequence-code.ts`, función pura `formatSequenceCode(format, value, date)`:
  - sin prefijo → `00042`;
  - con prefijo → `SOL-00042`;
  - con año → `SOL-2026-00042`, con el año de Bogotá. Reusar la utilidad de fecha de Bogotá que ya existe en shared o en `apps/api/src/common/date/bogota-date.ts`; no crear otra.
- `apps/api/src/common/sequence/next-sequence.ts`:
  - parámetro opcional `scopeKey` (hoy siempre `''`; la columna ya existe);
  - `startAt` opcional: el valor devuelto es `max(último + step, startAt + step - 1)`, en la misma operación atómica. Proponer el SQL o `upsert` y explicar en el resumen por qué no hay carrera.
- Usar el servicio de ajustes y `formatSequenceCode` en:
  - `folio.service.ts`;
  - `scheduled-service-number.service.ts`;
  - `yms/delivery-proposals/application/delivery-proposal-store.service.ts`, que deja de usar `DELIVERY_PROPOSAL_FOLIO_PREFIX`. Buscar otros usos de esa constante y del prefijo `PRG-`, por ejemplo en búsquedas por folio;
  - el número de tiquete (`prisma-disposal-trip.repository.ts:202`): solo `startAt`; el formato se aplica al mostrarlo.
- Con `resetYearly`, el `scopeKey` es el año (`'2026'`).
- **Tiquete:** mostrar el número formateado en el PDF (`pdfkit-ticket.renderer.ts`, texto "Tiquete No.") y en las pantallas de la web y de los portales donde hoy aparece `ticketNumber`. Buscar con `rg ticketNumber apps/web/src`. Un helper de la web y otro de la API usan la sección `weighingTicket`. El QR y las búsquedas siguen con el entero.

### Web, pestaña Consecutivos

- Una tarjeta por consecutivo con sus campos y la **vista previa** del siguiente código, calculada con `formatSequenceCode`.
- Las propuestas solo aparecen con `RECEIVING`, y el tiquete solo con `WEIGHING`.
- Aviso: cambiar el formato no cambia los códigos ya emitidos.

### Verificación B

- Pruebas unitarias de `formatSequenceCode`: prefijo vacío, año, dígitos y relleno.
- Pruebas de `nextSequence`: `scopeKey`, `startAt` por encima y por debajo del último, y `step` mayor que 1.
- Ajustar los specs de los generadores.
- Caso 58, ampliado:
  - en la empresa propia, con prefijo `GD`, año y reinicio: dos solicitudes seguidas dan `GD-2026-00001` y `GD-2026-00002`;
  - `startAt` 500 hace que la siguiente sea la 500;
  - BIOGER sigue dando `PAB-`.

## Fase C · Tiquete

### Logo (cierra A1 de `revision-multiempresa.md`)

- El renderer toma el logo de Marca de la empresa: `organization.logo` o, si no hay, `parseBranding(metadata).logoUrl`. Es un data URL.
- Para convertirlo a buffer, reutilizar `parseBrandLogo` de `apps/api/src/modules/platform/mail/infrastructure/templates/mail-brand.ts`. Moverlo a un lugar común, por ejemplo `apps/api/src/common/branding/brand-logo.ts`, sin romper la arquitectura. pdfkit acepta PNG y JPEG; con otro formato o sin logo, el tiquete sale sin imagen.
- Quitar la lectura fija de `ticket-logo.png`.
- **Migración:** si BIOGER (slug `bioger`) no tiene `logo`, cargarle `ticket-logo.png` como data URL PNG. Generar el SQL con un script; el archivo pesa unos 100 KB. Así también recupera el logo en sus correos.

### Sección `TICKET`

- `header`: `{ legalName, taxId, facilityName, address, phone }`. Hoy está en `metadata.ticketHeader`.
  - La migración lo copia a la sección.
  - El código lo lee de la sección.
  - `TicketHeaderSettingsForm.tsx` (`features/yms/weighing-settings/components/`) pasa a la pestaña Tiquete y guarda con `updateTicket`.
  - Quitar `ticketHeader` de `parseWeighingSettings` y de su endpoint (`organization/weighing-settings`). Revisar sus usos y el campo de "Qué falta para operar" `module.ticketHeader` en `core/organization-modules/application/organization-readiness.service.ts`.
- `fields`: un booleano por fila de `rowsOf()`: `client`, `nit`, `generator`, `plate`, `weights` (peso 1, peso 2 y neto, siempre visibles), `netWeightMethod`, `allocation`, `vehicleType`, `capacity`, `driver`, `product`, `entryType`, `origin`, `destination`, `note`.
  - `generator` solo se respeta con `WASTE`; sin ese módulo nunca sale.
  - Todos en `true` por defecto, como hoy.
- `texts`:
  - `qrCaption`, hoy `TICKET_QR_CAPTION`;
  - `footerNote`: texto opcional de hasta 300 caracteres que sale al final;
  - `stageEntry` y `stageExit`, hoy `TICKET_STAGE_LABEL`.
- La etiqueta "Producto" del tiquete sale de `businessTerms(wasteEnabled)` (shared o el equivalente de la API).

### Ejemplo

- `POST /organization/settings/ticket/preview`, con `updateTicket`: recibe una sección `TICKET` sin guardar y devuelve el PDF con datos ficticios.
- En la pestaña, botón "Ver tiquete de ejemplo" que abre ese PDF.

### Verificación C

- Prueba del renderer:
  - con filas ocultas, el texto del PDF no las incluye;
  - `footerNote` sale;
  - sin `WASTE` no sale el generador;
  - sin logo no hay imagen.
- Caso 58, ampliado:
  - con `WEIGHING`, se guarda la sección y el ejemplo es un PDF (`%PDF`) que contiene el `footerNote`;
  - BIOGER: el tiquete real de un pesaje existente sale con su logo, comparando con el antes (que contenga una imagen).

## Fase D · App del conductor genérica

Antes de empezar, leer el inventario de esta sección completo. Hacer D1, D2 y D3 en ese orden; **cada una es una entrega separada** con su propia auditoría.

### D1 · Textos, estados y pantallas según los módulos

- **Perfil.** `GET /driver-portal/profile` agrega `organization.modules: OrganizationModuleCode[]` (con `getEnabledModules`) y mantiene `wasteEnabled`. Actualizar el tipo en `packages/shared/src/entities/driver-portal.ts`.
- **Términos.** Crear `apps/web/src/features/tms/driver-portal/lib/driver-terms.ts`, a partir de `businessTerms` (`apps/web/src/lib/business-terms.ts`), con `useDriverTerms()` que lea el perfil.
  - Sin `WASTE`: "recolección" pasa a "servicio" y "recolectando" a "en servicio" ("Iniciar recolección" pasa a "Iniciar servicio"); "residuo" pasa a "producto".
  - Sin `WEIGHING`: nada de báscula, celda, planta ni sitio de disposición.
  - Con `WASTE`, todos los textos quedan **idénticos a hoy**.
- **Archivos.** Usar los términos en `ServiceStatus.tsx` (`STATUS_META`, `STEP_LABEL`), `CollectionRecordDialog.tsx`, `lib/driver-portal.ts` (`NEXT_ACTION` y los mensajes de las líneas 303-396), `DriverServiceDetailPage.tsx`, `DriverTodayPage.tsx`, `DriverRouteDetailPage.tsx`, `DriverFailedActions.tsx` y `DriverHistoryPage.tsx`.
- **Línea de tiempo.** `TIMELINE_WITH_ENTRY` y la insignia "Pendiente de ingreso" solo con `WEIGHING`.
- **Sin conexión.** `driver-portal-mutations.ts:198-201`: la actualización optimista pone `EJECUTADO` cuando la empresa no tiene `WEIGHING`.
- **Báscula.** `DriverDisposalBanner` y la consulta de `/driver-portal/disposal` (cada 60 s en `driver-portal.ts:110-116`) solo con `WEIGHING`. La API responde 403 en `GET disposal` y `POST disposal/:tripId/unload` sin `WEIGHING`.
- **Recoger o entregar.** `DriverServiceItem` y `DriverServiceDetail` exponen `kind` (`PICKUP` | `DELIVERY`, de `TripStop.kind`). La tarjeta del servicio dice "Recoger en" o "Entregar en" según `kind`.
- **Mensajes de la API** al conductor sin "recolección", usando términos según el módulo: `driver-portal.service.ts:1312, 1315, 1375, 1593, 1601`.
- **Aviso al cliente sin `WASTE`:**
  - `portal-collection-notification.adapter.ts:62` dice "Servicio realizado" y el respaldo de la línea 90 es "Producto";
  - el asunto en `mail-subject.ts:104` dice "Servicio realizado – Servicio …";
  - el cuerpo en `nodemailer-mail.adapter.ts:1124-1160` no muestra "Celda de disposición", y "Tipo de residuo" pasa a "Producto".
  - El detalle necesario (`wasteEnabled`) viaja en los detalles del correo. Con `WASTE`, igual que hoy.

### D2 · Registro de la parada configurable

**Sección `DRIVER_APP`:**
- `document`: `{ mode: 'hidden' | 'optional' | 'required', label: string (1-40) }`;
- `items`: `'hidden' | 'optional' | 'required'`;
- `photos`: `{ min: 0..5 }`. El máximo sigue en 5;
- `proofOfDelivery`: `{ enabled: boolean, name: 'optional' | 'required', document: 'hidden' | 'optional' | 'required', signature: 'hidden' | 'optional' | 'required' }`.

| Campo | Genérico (empresa nueva) | Hoy (migración) |
|---|---|---|
| document | optional, "Documento de soporte" | required, "Número de manifiesto" |
| items | optional | required |
| photos.min | 1 | 1 |
| proofOfDelivery | enabled, nombre required, documento optional, firma optional | disabled |

**Shared (`packages/shared/src/schemas/driver-portal.ts`):**
- `manifestNumber` pasa a opcional;
- `discharges` acepta lista vacía;
- campos nuevos opcionales `receivedByName` y `receivedByDocument`.
- La API exige según la sección.
- Los mensajes dicen el `label` configurado, por ejemplo "La remesa es obligatoria.", y "producto" en vez de "residuo" cuando no hay `WASTE`.

**API, `recordCollection` (`driver-portal.service.ts`):**
- Valida contra la sección `DRIVER_APP`.
- `assertClientWasteTypes`, la regla de tarifas del cliente, **solo corre con `WASTE`**. Sin `WASTE` vale cualquier producto activo de la empresa (`assertValidWasteTypes`).
- `getServiceWasteTypes` (`GET services/:id/waste-types`) sigue la misma regla: sin `WASTE` devuelve todos los productos activos.
- La firma llega como archivo PNG en un campo multipart nuevo (`signature`). Se guarda en `stop_evidences` con `kind` `SIGNATURE` (el valor ya existe en `StopEvidenceKind`) y se sirve por la misma ruta de fotos de evidencia, filtrada por empresa. Las fotos se siguen contando solo con `kind` `PHOTO`.
- Las fotos siguen en `photos`, con mínimo `photos.min`.

**Base de datos:** `trip_stop_results` agrega `received_by_name text null` y `received_by_document text null`.

**Web:**
- `CollectionRecordDialog.tsx` arma los campos según la sección:
  - documento con su `label`, oculto, opcional u obligatorio;
  - productos ocultos, opcionales u obligatorios;
  - fotos con su mínimo;
  - bloque "Recibido por" con nombre, documento y firma.
- Firma: componente propio `features/tms/driver-portal/components/SignaturePad.tsx` con `<canvas>` y eventos de puntero, sin librería nueva. Botón "Limpiar". Exporta PNG. Usable con el dedo en el celular y accesible (etiqueta y alternativa de texto).
- La cola sin conexión (`driver-portal-mutations.ts` y `DriverFailedActions.tsx`) guarda y reintenta también la firma y los datos de quien recibe.
- Mostrar recibido por, documento y firma en:
  - el detalle del servicio en la agenda (`features/tms/scheduling/components/ScheduleServiceDetailDialog.tsx` o donde hoy se muestran las evidencias);
  - el portal del cliente, donde se ven las evidencias de la recolección (`apps/web/src/components/CollectionEvidenceDetails.tsx`, usado por `PortalEvidenceSection.tsx`).

### D3 · Documentos del vehículo y lista de salida

**Documentos:**
- Pasan a ser un catálogo de la empresa: tipo de parámetro de sistema nuevo `DOCUMENTO_VEHICULO` (global, `isSystem`, como `TIPO_DOCUMENTO`), con atributos `requiresExpiry` (bool) y `required` (bool).
- Migración:
  - crea el tipo;
  - a cada empresa le crea SOAT y Tecnomecánica (los dos obligatorios y con vencimiento);
  - Póliza ambiental solo a las empresas que tengan `WASTE` activo.
  - Los `code` coinciden con los valores de hoy (`SOAT`, `TECNOMECANICA`, `POLIZA_AMBIENTAL`), para que los `resource_documents.type` existentes sigan valiendo.
- Agregarlo a `STANDARD_CATALOGS` (`packages/shared/src/const/standard-catalogs.ts`, solo SOAT y Tecnomecánica) para que lo cargue el alta de empresa.
- Reemplazar la lista fija `VEHICLE_DOCUMENT_TYPES` por el catálogo en:
  - `apps/api/src/modules/tms/vehicles/domain/vehicle-documents.ts` (`toVehicleDocumentViews`, línea 114);
  - `vehicle-documents.service.ts:180`, la validación del tipo al subir;
  - `apps/web/src/features/tms/fleet/lib/vehicle-documents.ts`;
  - `DriverVehiclePage.tsx`, `VehicleDocsBadge` y `VehicleCard`.
- Un documento del catálogo inactivo deja de mostrarse como faltante.

**Lista de salida:**
- `DRIVER_APP.checklist`: lista de `{ key: [a-z0-9_]{1,30}, label: 1-60 }`, entre 1 y 10 ítems, con claves únicas.
- Valor de hoy y genérico: los 4 actuales (`documents`, `maintenance`, `fuel`, `safetyKit`), con las etiquetas de `vehicle-documents.ts:25-34`.
- `departureChecklistSchema` pasa a validar un registro `key → true` contra la configuración de la empresa. Esa validación ocurre en la API (`driver-portal.service.ts:668-671`) y en los repositorios de salidas.
- Las salidas ya guardadas no se migran.
- Web: `DepartureChecklist.tsx`, `StartRouteDialog.tsx`, `VehicleDepartureSection.tsx` y `lib/departure-checklist.ts` leen la lista del perfil o de la sección.
- Pestaña App del conductor: editar la lista (agregar, quitar, renombrar y reordenar), el documento de la parada, los productos, las fotos y la prueba de entrega.

### Verificación D (cada parte)

- Pruebas de API: actualizar `driver-portal.service.spec.ts` y agregar las de la nueva validación (sección `DRIVER_APP`, sin `WASTE` no exige tarifa, firma obligatoria).
- Caso nuevo `scripts/modelo-estandar/casos/59-app-conductor-generica.mjs`, en una empresa propia sin `WASTE` ni `WEIGHING` (crear vehículo, conductor, cliente, producto y solicitud como en `casos/56`):
  - el perfil trae `modules`;
  - `disposal` responde 403;
  - se registra una parada sin documento ni productos y con quien recibe y firma: queda `EJECUTADO` y se puede descargar la firma;
  - con `document.mode = required`, el registro sin documento responde 400 con el `label` configurado;
  - los documentos del vehículo no incluyen la póliza ambiental;
  - una salida con la lista configurada se acepta y una con una clave de más responde 400.
- Regresión BIOGER: casos 02, 03, 40, 55 y 57 en verde. Los textos de la app del conductor de BIOGER no cambian: capturar antes y después con `apps/web/e2e/texto-solicitudes.spec.ts` o equivalente para las pantallas del conductor.

## Auditoría (Claude, al terminar cada fase)

1. Revisar el diff contra este documento y contra CLAUDE.md: sin comentarios, patrones existentes, permisos, filtro por organización, auditoría, arquitectura y textos en español.
2. Correr `pnpm --filter @repo/shared build`, jest y tsc del API, tsc y lint de la web, y el caso de la fase en el puerto 3001.
3. Probar en el navegador las pantallas de la fase. En la fase D, la app del conductor en un celular simulado.
4. Corregir los errores encontrados y anotar en `TRASPASO.md` qué hizo opencode, qué se corrigió y los resultados.
5. Detenerse para el visto bueno del dueño antes de la fase siguiente.
