# Prellenado de datos del cliente en la solicitud desde el portal

## Historia de usuario

Cuando un cliente autenticado crea una solicitud desde el portal ("Nueva solicitud"), el wizard abre vacío y debe volver a escribir su tipo y número de documento, nombre, correo y teléfono, y además ve mensajes del precheck (cliente nuevo, cartera pendiente, "documento verificado") que no le corresponden. El cliente necesita que el wizard le traiga sus datos de inmediato, con NIT como tipo de documento por defecto, y que no vea los avisos internos del precheck.

## Contexto técnico (estado actual)

- `apps/web/src/components/portal/NewRequestButton.tsx` abre `/solicitud/$orgSlug` en una pestaña nueva (por slug de la organización). Esa ruta (`apps/web/src/routes/solicitud.$orgSlug.tsx`) es el wizard **público y anónimo**; no consulta la sesión.
- `WasteRequestWizard.tsx` inicializa el formulario siempre con `emptyWasteRequestForm`; no acepta valores iniciales.
- `Client` no tiene campo de tipo de documento (solo `document` y `documentNumber`). El tipo es un `Parameter` del catálogo `TIPO_DOCUMENTO` de la organización, con código `NIT` (`NIT_DOCUMENT_TYPE_CODE`).
- El precheck del canal `PUBLIC` no devuelve `existingClient` (solo `INTERNAL`), así que en la página pública nombre, correo y teléfono no se autollenan.
- `GET /api/client-portal/organizations` devuelve `clientId` por organización pero no los datos del cliente; todo el controlador está bajo `@Roles(['client'])`.
- `apiClient` redirige a `/login` ante cualquier 401 (`redirectToLoginOnSessionExpired`). Un visitante anónimo del wizard público **no** puede disparar una petición que responda 401.
- `RequesterStep.tsx` muestra un banner de precheck (cliente nuevo / cartera pendiente / Siesa no disponible / cliente identificado) y un recuadro "Documento verificado como cliente".
- Con tipo NIT el wizard exige el número de RUT (`isRutRequired`); el cliente no lo tiene guardado.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Tipo de documento | Siempre NIT por defecto, editable por el cliente |
| Varias organizaciones | Se resuelve el cliente por el slug de la organización de la URL |
| Mensajes de precheck | No se muestran al cliente autenticado del portal |

## Decisiones adicionales (a validar si no convienen)

- **Datos prellenados**: tipo de documento (NIT), número de documento, nombre, correo y teléfono del `Client` de esa organización. Todos editables.
- **Fuente del dato**: endpoint nuevo `GET /api/public/waste-requests/:slug/me` en el controlador público, con sesión opcional. Devuelve el perfil del cliente si hay sesión con rol `client` y cuenta de portal en esa organización; devuelve `null` en cualquier otro caso (anónimo, otro rol, sin cuenta). Nunca responde 401/403 para anónimos, para no activar la redirección a `/login`.
- **Sin PII en la URL**: los datos llegan por la sesión, no por query params.
- **Wizard**: prop opcional `initialValues` en `WasteRequestWizard`; el diálogo del staff y el flujo anónimo no cambian.
- **Resolución de NIT**: se busca el parámetro con código `NIT` en `catalogs.documentType` de esa organización; si no existe, el tipo queda vacío como hoy.
- **Mensajes ocultos**: banners de precheck tipo info y warning y el recuadro "Documento verificado como cliente". El banner destructivo (error al validar el documento) se mantiene para que el cliente no quede bloqueado sin explicación.
- **Precheck sigue corriendo**: solo se oculta el mensaje; tarifas, documentos requeridos y bloqueo por cartera funcionan igual.
- **Cliente sin `documentNumber`**: no se prellena el número; el resto de campos sí.
- **RUT**: no se prellena (no existe en `Client`); el cliente lo escribe porque NIT lo exige.
- **Cliente que cambia el tipo**: se respeta su elección; no se vuelve a forzar NIT.

## Alcance funcional

### Backend
- Endpoint de perfil con sesión opcional en el controlador público de solicitudes.
- Tipo del perfil en `@repo/shared`.

### Frontend
- La ruta pública consulta el perfil y pasa `initialValues` al wizard.
- El wizard acepta `initialValues` y espera el perfil antes de montar el formulario para no mostrar un flash vacío.
- `RequesterStep` oculta los mensajes de precheck cuando el wizard está en modo cliente del portal.

## Fuera de alcance
- Guardar el tipo de documento en `Client` o cambios de esquema Prisma.
- Prellenar RUT, ubicación de recogida, tarifa o cualquier campo posterior al paso del solicitante.
- Cambiar el comportamiento del precheck, del flujo anónimo o del wizard interno de staff.
- Reemplazar `NewRequestButton` o abrir el wizard dentro del portal.
- Cambios en `route-scheduling`, driver portal ni en los archivos de `specs/evidencias_recoleccion/` y `specs/consecutivo_pesaje_manual/`.

## Criterios de aceptación
1. Un cliente del portal que pulsa "Nueva solicitud" ve tipo de documento NIT, su número de documento, nombre, correo y teléfono ya cargados.
2. El cliente puede cambiar el tipo de documento y cualquier otro campo prellenado.
3. Con varias organizaciones, el wizard de cada slug carga los datos del cliente de esa organización.
4. El cliente no ve los mensajes de cliente nuevo, cartera pendiente, Siesa no disponible ni "Documento verificado como cliente".
5. El bloqueo por cartera, las tarifas y los documentos requeridos se comportan igual que antes.
6. Un visitante anónimo abre `/solicitud/:slug` y ve el wizard vacío, sin redirección a `/login` y con los mensajes de precheck de siempre.
7. Un usuario con sesión no `client` o sin cuenta en esa organización ve el wizard vacío.
8. El wizard del staff (`/waste-requests/new`) funciona igual que antes.

## Archivos impactados (referencia para implementación)
- `apps/api/src/modules/bioger-360/waste-requests/infrastructure/http/public-waste-requests.controller.ts`
- `apps/api/src/modules/bioger-360/client-portal/application/client-portal.service.ts` (o servicio de waste-requests, según el plan)
- `packages/shared/src/entities/waste-request.ts`
- `apps/web/src/routes/solicitud.$orgSlug.tsx`
- `apps/web/src/components/waste-request-wizard/WasteRequestWizard.tsx`
- `apps/web/src/components/waste-request-wizard/steps/RequesterStep.tsx`
- `apps/web/src/components/waste-request-wizard/types.ts` (si hace falta un flag de modo)

Coordinación: los otros agentes trabajan en `specs/evidencias_recoleccion/` y `specs/consecutivo_pesaje_manual/` (driver portal, route-scheduling, schema Prisma). Este spec no toca ninguno de esos archivos.

## Pruebas esperadas
- Spec del servicio del perfil: con sesión cliente, anónimo, otro rol, sin cuenta en la organización, varias organizaciones.
- `pnpm check-types` y `pnpm lint` en `apps/api`, `apps/web` y `packages/shared`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): cliente con una y con varias organizaciones, anónimo, cliente con cartera vencida, cliente sin `documentNumber`.
