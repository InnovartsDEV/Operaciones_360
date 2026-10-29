# QR del tiquete de pesaje hacia el portal de clientes

## Historia de usuario

El tiquete de pesaje (spec [`tiquete_pesaje_pdf`](../tiquete_pesaje_pdf/spec.md)) se entrega al cliente, pero hoy no le sirve para consultar nada: no tiene QR. Se necesita que el tiquete de entrada y el de salida lleven un QR que, al escanearlo, abra en el portal de clientes un resumen del servicio prestado en ese viaje (placa, fechas, residuos, destino, pesos), con las fotos y los datos de la recogida que registró el conductor y enlaces a sus solicitudes. Si el cliente no ha iniciado sesión, el portal le pide entrar y luego lo lleva al resumen.

## Contexto técnico (estado actual)

- El tiquete se genera en `apps/api/src/modules/route-scheduling/disposal-trips/`: `DisposalTripTicketService` (`application/disposal-trip-ticket.service.ts`) arma un `TicketData` (`domain/ticket/ticket-data.ts`) y `PdfkitTicketRenderer` (`infrastructure/pdf/pdfkit-ticket.renderer.ts`, detrás de `TICKET_RENDERER_PORT`) lo dibuja con `pdfkit`, con ancho en `TICKET_PAPER_WIDTH_MM` (`ticket-layout.config.ts`). El spec anterior excluyó el QR explícitamente (T2.2-R3); este spec reemplaza ese requisito.
- No hay librería de QR instalada en `apps/api`.
- `DisposalTrip` (id `uuidv7`) tiene varios `DisposalTripEntry`. Cada entry tiene `clientId` (opcional), generador, residuo, origen, tratamiento, sitio de disposición y `scheduledServiceId`. Un viaje puede atender a **varios clientes**, y sus servicios pueden venir de una solicitud (`WasteRequest.scheduledServiceId` apunta al `ScheduledService`) o de una **ruta fija** sin solicitud.
- El peso se toma una sola vez por viaje (`entryWeight`, `exitWeight`, `netWeight`). No hay peso por cliente: para repartirlo haría falta la tara del vehículo, que todavía no está integrada.
- Portal de clientes: `apps/api/src/modules/bioger-360/client-portal/` (`@Roles(['client'])`). `ClientPortalService.myAccounts(userId)` resuelve los pares `organizationId` + `clientId` del usuario desde `ClientPortalAccount`; así se limita todo lo que el cliente puede ver. `bioger-360` puede consumir lo que exporta `route-scheduling`, nunca al revés.
- Web: el layout `/portal` (`apps/web/src/routes/portal.tsx`) usa `requireClientSession(queryClient, location.href)`. Sin sesión, redirige a `/login?redirect=...` y `login.tsx` vuelve a esa URL después de entrar (`safeRedirect`). El breadcrumb del layout se arma por `pathname`. El detalle de una solicitud vive en `routes/portal/$id.tsx`.
- `WEB_URL` (obligatoria en `env.validation.ts`) es la URL pública de la web y ya se usa para armar enlaces en correos.
- Evidencia de recogida: `CollectionEvidenceService` (`route-scheduling/scheduled-services/application/collection-evidence.service.ts`) ya resuelve, por `scheduledServiceId`, el resultado que registró el conductor (`executionResult`, `recordedAt`, manifiesto, descargas con residuo y cantidad, fotos). Funciona igual para servicios de solicitud y de ruta fija. `findForServices` acepta varios servicios a la vez y `getPhoto` devuelve la ruta y el `mimeType` de una foto. `ClientPortalService` ya lo inyecta para el detalle de la solicitud (`GET /api/client-portal/waste-requests/:id/collection-evidence/photos/:photoId`).
- Web: `CollectionEvidenceDetails` (`apps/web/src/components/CollectionEvidenceDetails.tsx`) muestra la evidencia con galería (`EvidenceGallery`) y recibe `photoUrl` como función, así que sirve para cualquier endpoint de foto. `PortalEvidenceSection` lo usa en el detalle de la solicitud con `portalEvidencePhotoUrl` (`lib/collection-evidence.ts`).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Destino del QR | Página nueva del portal `/portal/pesajes/:tripId` con el resumen del viaje, filtrada a los servicios del cliente que escanea, y enlaces a sus solicitudes. Funciona también para servicios de ruta fija |
| Tiquetes con QR | **Entrada y salida**, con la misma URL. La página muestra lo registrado hasta ese momento |
| Pesos | Se muestran los pesos del **viaje completo** (peso 1, peso 2, peso neto). El peso neto **por cliente no se calcula** en este spec: depende de la tara del vehículo, aún sin integrar |
| Evidencia de recogida | Cada servicio del cliente en el resumen muestra las **fotos y los datos de la recogida** que registró el conductor (resultado, fecha, manifiesto, cantidades descargadas) |

## Decisiones adicionales (a validar si no convienen)

- **Contenido del QR**: solo la URL `${WEB_URL}/portal/pesajes/<tripId>`, sin datos del viaje ni firma. El acceso lo controla la sesión del portal, no el QR.
- **Viaje compartido**: si el viaje atendió servicios de más de un cliente, el resumen muestra el aviso "Viaje compartido con otros clientes: los pesos corresponden al viaje completo". Nunca muestra nombres, generadores ni datos de los otros clientes.
- **Acceso**: un usuario `client` solo ve el viaje si al menos un entry tiene un `clientId` de sus `ClientPortalAccount` en la misma organización. Si no, o si el viaje no existe, responde **404** (no 403), para no revelar qué viajes existen.
- **Estado del viaje**: con el viaje `EN_PLANTA`, peso 2 y peso neto se muestran como "Pendiente". Un viaje `PENDIENTE_INGRESO` también da 404 en el portal, porque no se ha emitido tiquete.
- **Sin sesión**: el flujo de login existente con `redirect` lleva al resumen después de entrar. Un usuario del equipo interno que escanea es redirigido a su inicio, como cualquier ruta `/portal` (no se agrega una vista interna).
- **Texto bajo el QR**: "Escanee para ver su servicio en el portal de clientes".
- **Tamaño del QR**: centrado al final del tiquete, con un lado de al menos 25 mm y corrección de errores nivel M, para que se pueda leer en papel térmico de 80 mm.
- **Puertos y límites**: la URL se arma en la capa de aplicación con `WEB_URL` y una ruta constante. `TicketData` gana un campo `verificationUrl`. El QR se dibuja solo en el adaptador de infraestructura. `route-scheduling` expone un método de solo lectura para obtener el viaje con sus entries, y `client-portal` lo consume. `route-scheduling` no importa nada de `bioger-360`.
- **Navegación del portal**: no se agrega ítem en el menú lateral; a la página se llega por el QR o por enlace directo. El breadcrumb muestra "Pesaje".
- **Sin auditoría** de la consulta desde el portal.
- **Fotos protegidas**: las fotos se sirven por un endpoint del portal que valida que el servicio pertenezca al viaje y al cliente; nunca por URL pública. Se reutiliza `CollectionEvidenceService.getPhoto` y la misma cabecera `Cache-Control: private` del endpoint de fotos de la solicitud.
- **Servicio sin evidencia**: si el conductor no registró resultado o no hay fotos, el servicio se muestra sin la sección de evidencia (igual que en el detalle de la solicitud).

## Alcance funcional

### 1. QR en el tiquete (API)
- Agregar una librería de QR a `apps/api` (p. ej. `qrcode`) usada solo en el adaptador PDF.
- `TicketData.verificationUrl` lleva `${WEB_URL}/portal/pesajes/<tripId>`, sin barra doble aunque `WEB_URL` termine en `/`.
- `PdfkitTicketRenderer` dibuja el QR y el texto guía al final del tiquete, en entrada y salida, y el alto del documento crece para que quepa.

### 2. Resumen del viaje para el cliente (API)
- Endpoint `GET /api/client-portal/weighings/:tripId` (`@Roles(['client'])`), en `client-portal`.
- Responde un DTO nuevo de `@repo/shared` (`ClientPortalWeighing`) con: número de tiquete, estado del viaje, placa, tipo de vehículo, conductor, fecha y peso 1, fecha y peso 2, peso neto, bandera `sharedTrip` y la lista de **servicios del cliente** en el viaje (residuo, origen, tratamiento, sitio de disposición, generador, número de manifiesto y, si existe, la solicitud asociada con id, consecutivo visible y estado).
- Solo incluye entries cuyo `clientId` pertenezca a las cuentas del usuario. `sharedTrip` es `true` si el viaje tiene entries de otros clientes o sin cliente.
- Cada servicio incluye `collectionEvidence` (`CollectionEvidence` de `@repo/shared`, o `null`), resuelta con `CollectionEvidenceService.findForServices` en una sola consulta para todos los servicios del cliente.
- Endpoint de foto `GET /api/client-portal/weighings/:tripId/services/:scheduledServiceId/photos/:photoId` (`@Roles(['client'])`, `@SkipApiResponse`), que responde la imagen solo si ese `scheduledServiceId` es de un entry del cliente en ese viaje; si no, 404.
- Viaje inexistente, sin entrada o sin entries del cliente: 404.

### 3. Página del portal (web)
- Ruta `apps/web/src/routes/portal/pesajes.$tripId.tsx` (`/portal/pesajes/:tripId`) dentro del layout del portal.
- Muestra: encabezado con número de tiquete y estado; bloque de pesaje (placa, tipo de vehículo, conductor, fechas y pesos); aviso de viaje compartido cuando aplique; lista de servicios del cliente, cada uno con enlace "Ver solicitud" a `/portal/:id` cuando tenga solicitud.
- Bajo cada servicio con evidencia, la sección "Evidencias de la recolección" reutiliza `CollectionEvidenceDetails` (con `showClient={false}`) y una función nueva de URL de foto del pesaje en `lib/collection-evidence.ts`. No se crea un componente de galería nuevo.
- Estados de carga, de error y de 404 ("No encontramos este pesaje en tu cuenta"), con enlace a "Mis solicitudes".
- `portal.tsx` muestra "Pesaje" en el breadcrumb para estas rutas.

### 4. Accesibilidad y responsive
- La página está pensada primero para móvil (quien escanea usa el celular): una columna, sin scroll horizontal, objetivos táctiles de al menos 44 px.
- Pesos y fechas en `es-CO` y zona horaria de Colombia, con el mismo criterio del tiquete.
- El aviso de viaje compartido es texto y no depende solo del color.

## Fuera de alcance
- Peso neto por cliente o prorrateo del peso del viaje (pendiente de la integración de la tara del vehículo).
- Página pública sin login o QR firmado.
- Listado "Mis pesajes" o ítem en el menú del portal.
- Enlace desde el detalle de una solicitud hacia sus pesajes.
- Vista interna (equipo) del resumen al escanear.
- QR en otros documentos (cotización, contrato, certificados).

## Criterios de aceptación
1. Los tiquetes de entrada y de salida de un viaje traen un QR legible con la cámara del celular que abre `/portal/pesajes/<tripId>` en la URL de `WEB_URL`.
2. Un cliente con sesión que escanea el QR de un viaje con servicios suyos ve placa, fechas, pesos y solo sus servicios.
3. Sin sesión, el escaneo lleva al login y, después de entrar, al resumen del mismo viaje.
4. Con el viaje en planta (solo entrada), peso 2 y peso neto aparecen como "Pendiente". Con el viaje finalizado aparecen los tres pesos.
5. En un viaje con servicios de varios clientes, cada cliente ve solo los suyos y el aviso de viaje compartido. No ve nombres ni datos de los otros.
6. Un cliente sin servicios en ese viaje, o con un `tripId` inexistente, ve el estado "no encontrado" (API 404).
7. Los servicios que vienen de una solicitud muestran "Ver solicitud" y abren su detalle; los de ruta fija se muestran sin ese enlace.
8. La página se usa bien en un celular de 360 px de ancho.
9. El tiquete sigue imprimiéndose bien en 80 mm con el QR incluido.
10. Cada servicio cuya recogida tiene fotos las muestra en la galería con el resultado, la fecha, el manifiesto y las cantidades descargadas. Los servicios de ruta fija también las muestran.
11. Pedir una foto de un servicio de otro cliente, o de otro viaje, responde 404.

## Archivos impactados (referencia para implementación)
- `apps/api/package.json` (librería de QR)
- `apps/api/src/modules/route-scheduling/disposal-trips/` (`ticket-data.ts`, `disposal-trip-ticket.service.ts`, `pdfkit-ticket.renderer.ts`, `ticket-layout.config.ts`, método de lectura exportado para el portal)
- `apps/api/src/modules/bioger-360/client-portal/` (servicio y controlador del resumen)
- `packages/shared` (esquema `ClientPortalWeighing`)
- `apps/web/src/routes/portal/pesajes.$tripId.tsx`, `apps/web/src/routes/portal.tsx`, `apps/web/src/lib/portal.ts`, `apps/web/src/lib/collection-evidence.ts`

## Pruebas esperadas
- Por la regla vigente de no escribir pruebas unitarias nuevas: actualizar solo las pruebas existentes que se rompan (servicio y adaptador del tiquete) y verificar con `pnpm check-types`, `pnpm --filter api test`, `pnpm --filter web lint`.
- Verificación manual del usuario: escanear el QR impreso con un celular, con y sin sesión, en un viaje propio, uno compartido y uno ajeno, y revisar las fotos de la recogida.
