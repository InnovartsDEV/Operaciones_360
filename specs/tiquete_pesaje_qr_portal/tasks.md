# Requisitos EARS por tarea — QR del tiquete de pesaje hacia el portal

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — QR en el tiquete (API)

### T1.1. URL de verificación

- **T1.1-R1** (Ubicuo) `TicketData` deberá incluir `verificationUrl` con el valor `${WEB_URL}/portal/pesajes/<tripId>`.
- **T1.1-R2** (No deseado) Si `WEB_URL` termina en `/`, entonces el sistema deberá armar la URL sin barra doble.
- **T1.1-R3** (Ubicuo) La URL deberá ser la misma para el tiquete de entrada y el de salida del mismo viaje.
- **T1.1-R4** (Ubicuo) `route-scheduling` no deberá importar código de `bioger-360` para armar la URL.

### T1.2. Dibujo del QR

- **T1.2-R1** (Ubicuo) El PDF de entrada y el de salida deberán incluir un QR que codifique exactamente `verificationUrl`.
- **T1.2-R2** (Ubicuo) El QR deberá ir centrado al final del tiquete, con un lado de al menos 25 mm y corrección de errores nivel M.
- **T1.2-R3** (Ubicuo) Bajo el QR deberá aparecer el texto "Escanee para ver su servicio en el portal de clientes".
- **T1.2-R4** (Ubicuo) El alto del documento deberá crecer para que el QR y su texto no se corten, sin cambiar `TICKET_PAPER_WIDTH_MM`.
- **T1.2-R5** (Ubicuo) Solo el adaptador de infraestructura deberá importar la librería de QR.

---

## Fase 2 — Resumen para el cliente (API)

### T2.1. Esquema compartido

- **T2.1-R1** (Ubicuo) `@repo/shared` deberá exportar el tipo `ClientPortalWeighing` (tipo de respuesta, igual que `ClientPortalWasteRequest`; sin esquema Zod porque no es entrada) con número de tiquete, estado, placa, tipo de vehículo, conductor, fechas y pesos 1 y 2, peso neto, `sharedTrip` y la lista de servicios.
- **T2.1-R2** (Ubicuo) Cada servicio deberá incluir residuo, origen, tratamiento, sitio de disposición, generador, número de manifiesto y la solicitud asociada (id, consecutivo visible, estado) o `null`.
- **T2.1-R3** (Ubicuo) Peso 2, fecha de peso 2 y peso neto deberán poder ser `null`.
- **T2.1-R4** (Ubicuo) Cada servicio deberá incluir `scheduledServiceId` y `collectionEvidence` del tipo `CollectionEvidence` existente, o `null`.

### T2.2. Lectura desde route-scheduling

- **T2.2-R1** (Ubicuo) `route-scheduling` deberá exportar un método de solo lectura que, dado `organizationId` y `tripId`, devuelva el viaje con sus entries y los nombres resueltos de vehículo, tipo de vehículo, conductor, residuo, origen, tratamiento y sitio de disposición.
- **T2.2-R2** (Ubicuo) El método no deberá depender de tipos ni módulos de `bioger-360`.
- **T2.2-R3** (No deseado) Si el viaje no existe en esa organización, entonces el método deberá devolver `null`.

### T2.3. Endpoint del portal

- **T2.3-R1** (Evento) Cuando un usuario `client` pida `GET /api/client-portal/weighings/:tripId` de un viaje con servicios suyos, el sistema deberá responder `ClientPortalWeighing`.
- **T2.3-R2** (Ubicuo) La respuesta deberá incluir solo los entries cuyo `clientId` pertenezca a las `ClientPortalAccount` del usuario en la organización del viaje.
- **T2.3-R3** (Estado) Mientras el viaje tenga entries de otros clientes o sin cliente, el sistema deberá responder `sharedTrip: true`, sin datos de esos entries.
- **T2.3-R4** (Ubicuo) Cada servicio que venga de una solicitud deberá incluir la solicitud ligada por `scheduledServiceId`; los de ruta fija deberán llevar `null`.
- **T2.3-R5** (No deseado) Si el viaje no existe, no tiene entrada registrada o no tiene entries del cliente, entonces el sistema deberá responder 404.
- **T2.3-R6** (No deseado) Si el usuario no tiene el rol `client`, entonces el sistema deberá responder 403.
- **T2.3-R7** (Ubicuo) La evidencia de recogida de todos los servicios del cliente deberá resolverse con una sola llamada a `CollectionEvidenceService.findForServices`.
- **T2.3-R8** (Estado) Mientras un servicio no tenga resultado registrado o no tenga fotos, el sistema deberá devolver `collectionEvidence: null` para ese servicio.

### T2.4. Fotos de la recogida

- **T2.4-R1** (Evento) Cuando un usuario `client` pida `GET /api/client-portal/weighings/:tripId/services/:scheduledServiceId/photos/:photoId` de un servicio suyo en ese viaje, el sistema deberá responder la imagen con su `Content-Type` y `Cache-Control: private`, sin envolverla en `ApiResponseDto`.
- **T2.4-R2** (No deseado) Si el `scheduledServiceId` no corresponde a un entry del cliente en ese viaje, o la foto no existe, entonces el sistema deberá responder 404.
- **T2.4-R3** (Ubicuo) El endpoint deberá reutilizar `CollectionEvidenceService.getPhoto`, sin duplicar la lectura de archivos.
- **T2.4-R4** (No deseado) Si el usuario no tiene el rol `client`, entonces el sistema deberá responder 403.

---

## Fase 3 — Página del portal (web)

### T3.1. Ruta del resumen

- **T3.1-R1** (Ubicuo) Deberá existir la ruta `/portal/pesajes/$tripId` dentro del layout del portal.
- **T3.1-R2** (Ubicuo) La página deberá mostrar número de tiquete, estado, placa, tipo de vehículo, conductor, fechas y pesos, y la lista de servicios del cliente.
- **T3.1-R3** (Estado) Mientras el viaje no esté finalizado, peso 2 y peso neto deberán mostrarse como "Pendiente".
- **T3.1-R4** (Estado) Mientras `sharedTrip` sea `true`, la página deberá mostrar en texto el aviso "Viaje compartido con otros clientes: los pesos corresponden al viaje completo".
- **T3.1-R5** (Opcional) Donde un servicio tenga solicitud asociada, la página deberá mostrar el enlace "Ver solicitud" a `/portal/<id>`.
- **T3.1-R6** (No deseado) Si la API responde 404, entonces la página deberá mostrar "No encontramos este pesaje en tu cuenta" con un enlace a "Mis solicitudes".
- **T3.1-R7** (Ubicuo) Pesos y fechas deberán formatearse en `es-CO` y en zona horaria de Colombia.
- **T3.1-R8** (Ubicuo) A 360 px de ancho la página no deberá tener scroll horizontal y los controles táctiles deberán medir al menos 44 px.

### T3.2. Evidencias de la recolección

- **T3.2-R1** (Opcional) Donde un servicio tenga `collectionEvidence` con fotos, la página deberá mostrar bajo ese servicio la sección "Evidencias de la recolección" con resultado, fecha, manifiesto, cantidades descargadas y galería de fotos.
- **T3.2-R2** (Ubicuo) La sección deberá reutilizar `CollectionEvidenceDetails` con `showClient={false}`, sin un componente de galería nuevo.
- **T3.2-R3** (Ubicuo) `lib/collection-evidence.ts` deberá exponer una función que arme la URL de foto del pesaje a partir de `tripId`, `scheduledServiceId` y `photoId`.
- **T3.2-R4** (Estado) Mientras un servicio no tenga evidencia, la página deberá omitir la sección para ese servicio.

### T3.3. Breadcrumb y login

- **T3.3-R1** (Estado) Mientras la ruta sea `/portal/pesajes/...`, el breadcrumb del portal deberá mostrar "Pesaje".
- **T3.3-R2** (Evento) Cuando un usuario sin sesión abra `/portal/pesajes/<tripId>`, el sistema deberá llevarlo al login y, después de entrar, de vuelta a esa misma URL.

---

## Fase 4 — Verificación

### T4.1. Tipos, pruebas y lint

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint` deberán pasar sin errores nuevos, actualizando solo las pruebas existentes afectadas.

### T4.2. Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario escanee el tiquete impreso con un celular, con y sin sesión, en un viaje propio, uno compartido y uno ajeno, y revise las fotos de la recogida, deberán cumplirse los criterios de aceptación 1 a 11 del spec.
