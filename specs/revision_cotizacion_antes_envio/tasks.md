# Requisitos EARS por tarea — Revisión de la cotización antes de enviarla

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Contratos compartidos

### T1.1 Shared: tipo de respuesta y permiso

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar `QuotePreviewDocument` con `templateCode`, `label`, `templateId`, `versionNumber` y `payload`.
- **T1.1-R2** (Ubicuo) El rol `comercial` deberá tener el permiso `plantillas:read`.
- **T1.1-R3** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2.1 Extraer la preparación de `generateQuote`

- **T2.1-R1** (Ubicuo) `generateQuote` deberá conservar su comportamiento actual (validaciones, generación, `COTIZADA`, correo).
- **T2.1-R2** (Ubicuo) La preparación de la cotización deberá vivir en un único método usado por la generación y por el preview.
- **T2.1-R3** (Ubicuo) La preparación de la cotización no deberá escribir en la base de datos.

### T2.2 Payloads del preview

- **T2.2-R1** (Evento) Cuando se pida el preview, el sistema deberá devolver un payload por cada plantilla que generaría hoy (cotización y el contrato que corresponda según `requiresTransport`).
- **T2.2-R2** (Ubicuo) Cada payload deberá construirse con los mismos `QUOTE_TEMPLATE_PAYLOAD_BUILDERS` que la generación, con `quoteNumber` = `POR ASIGNAR` (la plantilla de contrato exige `numeroPropuesta` no vacío).
- **T2.2-R3** (Ubicuo) Cada entrada deberá incluir el `templateId` y el `versionNumber` publicados que devuelve el TE.
- **T2.2-R4** (Ubicuo) El preview no deberá solicitar documentos al TE ni consumir consecutivos.
- **T2.2-R5** (No deseado) Si el TE no responde o no devuelve versión, entonces el sistema deberá responder 503.
- **T2.2-R6** (No deseado) Si faltan datos de cliente o contrato, entonces el sistema deberá responder 422 con los campos faltantes, igual que la generación.

### T2.3 Endpoint de preview

- **T2.3-R1** (Evento) Cuando se llame `POST /api/waste-requests/:id/quote/preview` con un `GenerateQuote` válido, el sistema deberá responder la lista de `QuotePreviewDocument`.
- **T2.3-R2** (No deseado) Si la solicitud no está en `PENDIENTE_COTIZACION`, entonces el sistema deberá responder 400.
- **T2.3-R3** (No deseado) Si el cliente no tiene acceso al portal, entonces el sistema deberá responder 409 con el mensaje actual.
- **T2.3-R4** (No deseado) Si se ajusta el total sin observaciones, entonces el sistema deberá responder 400 con el mensaje actual.
- **T2.3-R5** (Ubicuo) El endpoint deberá exigir `wasteRequest:update`.
- **T2.3-R6** (Ubicuo) El endpoint no deberá modificar la solicitud, sus ítems, el cliente ni los documentos.
- **T2.3-R7** (Ubicuo) La suite de pruebas existente de api deberá pasar.

---

## Fase 3 — Web

### T3.1 Cliente de plantillas-api

- **T3.1-R1** (Evento) Cuando se pida un preview, el web deberá llamar `POST /plantillas-api/plantillas/:id/versiones/:numero/preview-pdf` con `{ payload }`, la cookie de sesión y `X-Dependencia-Id`.
- **T3.1-R2** (Evento) Cuando el TE responda el PDF, el web deberá devolverlo como `Blob`.
- **T3.1-R3** (No deseado) Si el TE responde 401 o 403, entonces el web deberá mostrar que el usuario no tiene acceso al motor de plantillas.
- **T3.1-R4** (No deseado) Si el TE responde 422 o 503, entonces el web deberá mostrar el mensaje del TE.

### T3.2 Diálogo de cotizar en dos pasos

- **T3.2-R1** (Ubicuo) El botón principal del formulario deberá decir "Previsualizar".
- **T3.2-R2** (Evento) Cuando el comercial pulse "Previsualizar", el sistema deberá obtener los payloads, pedir los PDF al TE y pasar al paso de revisión sin cerrar el diálogo.
- **T3.2-R3** (Estado) Mientras se prepara la vista previa, el sistema deberá mostrar estado de carga y deshabilitar el formulario.
- **T3.2-R4** (Ubicuo) Previsualizar no deberá registrar el estudio de crédito ni modificar la solicitud.
- **T3.2-R5** (No deseado) Si la preparación falla, entonces el sistema deberá mostrar el error y permanecer en el formulario.

### T3.3 Paso de revisión con visor

- **T3.3-R1** (Ubicuo) El paso de revisión deberá mostrar la cotización y el contrato en pestañas con el PDF embebido y opción de descarga.
- **T3.3-R2** (Ubicuo) El paso de revisión deberá indicar que el consecutivo se asigna al enviar.
- **T3.3-R3** (Evento) Cuando el comercial pulse "Volver a editar", el sistema deberá regresar al formulario con lo escrito.
- **T3.3-R4** (Evento) Cuando el comercial pulse "Enviar al cliente", el sistema deberá registrar el estudio de crédito si aplica, llamar `PATCH /api/waste-requests/:id/quote` con el mismo cuerpo previsualizado, mostrar "Cotización enviada al cliente.", refrescar y cerrar el diálogo.
- **T3.3-R5** (No deseado) Si el envío falla, entonces el sistema deberá mostrar el mensaje del API y permanecer en el paso de revisión.
- **T3.3-R6** (Estado) Mientras el envío está en curso, el sistema deberá deshabilitar ambos botones.
- **T3.3-R7** (Evento) Cuando se salga del paso de revisión o se cierre el diálogo, el sistema deberá liberar las URLs de los blobs.

---

## Fase 4 — Verificación

### T4.1 Checks automáticos

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar.

### T4.2 Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario recorra previsualizar → volver → corregir → previsualizar → enviar, el sistema deberá comportarse según la spec y el correo llegar solo al enviar.
