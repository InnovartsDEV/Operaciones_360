# Requisitos EARS por tarea — Documentos de cotización en el portal

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — API

### T1.1 Servicio compartido de documentos de autorización

- **T1.1-R1** (Ubicuo) El sistema deberá tener un único servicio que calcule, para una solicitud, el catálogo de documentos de autorización, los documentos cargados y los códigos obligatorios faltantes.
- **T1.1-R2** (Ubicuo) El servicio deberá exponer la carga de un documento con las reglas actuales: estado `COTIZADA` sin respuesta, tipo válido del catálogo, MIME permitido y `maxFiles`.
- **T1.1-R3** (Estado) Mientras `maxFiles` del tipo sea 1, la carga deberá reemplazar el documento previo de ese tipo y borrar su archivo.
- **T1.1-R4** (No deseado) Si ya existen `maxFiles` documentos del tipo y `maxFiles` es mayor que 1, entonces el sistema deberá rechazar la carga con 400.
- **T1.1-R5** (No deseado) Si la validación de carga falla, entonces el sistema deberá borrar el archivo temporal recibido.
- **T1.1-R6** (Ubicuo) `PublicQuotesService` deberá usar el servicio compartido y conservar sus respuestas y mensajes actuales.

### T1.2 Endpoints del portal

- **T1.2-R1** (Evento) Cuando un cliente consulte `GET /api/client-portal/waste-requests/:id/quote-documents`, el sistema deberá devolver el mismo bloque de documentos que la vista pública.
- **T1.2-R2** (Evento) Cuando un cliente envíe `POST /api/client-portal/waste-requests/:id/documents` con `file` y `documentKind`, el sistema deberá guardar el documento en la solicitud con las reglas de T1.1.
- **T1.2-R3** (No deseado) Si la solicitud no pertenece a las cuentas de portal del usuario, entonces el sistema deberá responder 404 y no guardar el archivo.
- **T1.2-R4** (Ubicuo) Los endpoints deberán requerir el rol global `client`.
- **T1.2-R5** (Evento) Cuando se cargue un documento desde el portal, el sistema deberá registrarlo en el log de auditoría.

### T1.3 Validación al aceptar desde el portal

- **T1.3-R1** (No deseado) Si el cliente acepta desde el portal sin todos los documentos obligatorios, entonces el sistema deberá responder 400 con el mismo mensaje que el enlace público y no cambiar el estado.
- **T1.3-R2** (Evento) Cuando el cliente rechace desde el portal, el sistema no deberá exigir documentos.
- **T1.3-R3** (Evento) Cuando el cliente acepte con todos los obligatorios, el sistema deberá aplicar `applyClientDecision` como hoy.

### T1.4 Pruebas

- **T1.4-R1** (Ubicuo) Las pruebas deberán cubrir reemplazo, tope, MIME inválido, estado inválido, faltantes y propiedad de la solicitud.
- **T1.4-R2** (Ubicuo) Las pruebas existentes de cotización pública deberán seguir pasando.

---

## Fase 2 — Frontend

### T2.1 Componente compartido de fila de documento

- **T2.1-R1** (Ubicuo) El sistema deberá tener un componente en `components/quote/` que muestre nombre, obligatoriedad, plantilla descargable, estado cargado y acción "Cargar"/"Reemplazar".
- **T2.1-R2** (Ubicuo) `cotizacion.$token.tsx` deberá usar el componente sin cambio visual ni de comportamiento.

### T2.2 Sección de documentos en el portal

- **T2.2-R1** (Estado) Mientras la solicitud esté `COTIZADA` sin respuesta, el detalle del portal (desktop y móvil) deberá mostrar la sección "Documentos para autorizar".
- **T2.2-R2** (Estado) Mientras la solicitud esté en otro estado, la sección no deberá mostrarse.
- **T2.2-R3** (Evento) Cuando la carga termine, el sistema deberá refrescar el estado de documentos y la lista de documentos de la solicitud.
- **T2.2-R4** (No deseado) Si la carga falla, entonces el sistema deberá mostrar el mensaje del servidor.

### T2.3 Bloqueo de aceptación

- **T2.3-R1** (Estado) Mientras falten documentos obligatorios, el botón "Aceptar cotización" deberá estar deshabilitado con un aviso que liste los faltantes.
- **T2.3-R2** (Estado) Mientras falten documentos obligatorios, el botón "Rechazar" deberá seguir habilitado.

---

## Fase 3 — Verificación

### T3.1 Chequeos automáticos

- **T3.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T3.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán terminar sin errores.
- **T3.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T3.2 Revisión manual

- **T3.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–9 del spec deberán cumplirse.
