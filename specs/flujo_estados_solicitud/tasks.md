# Requisitos EARS por tarea — Flujo de estados de la solicitud

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos compartidos

### T1.1. Migración

- **T1.1-R1** (Ubicuo) El enum `WasteRequestStatus` deberá incluir `PENDIENTE_CREACION_SIESA` y `RECHAZADA_CLIENTE`, conservando los valores actuales.
- **T1.1-R2** (Evento) Cuando se aplique la migración, el sistema deberá pasar a `PENDIENTE_CREACION_SIESA` toda solicitud `BLOQUEADA` cuyo cliente tenga `siesa_verified = false` y que tenga `quote_responded_at`.
- **T1.1-R3** (Ubicuo) Las demás solicitudes no deberán cambiar de estado.
- **T1.1-R4** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración.

### T1.2. Contratos compartidos

- **T1.2-R1** (Ubicuo) `wasteRequestStatusSchema` y las etiquetas/variantes de badge deberán cubrir los dos estados nuevos ("Pendiente de creación en Siesa", "Rechazada por el cliente").
- **T1.2-R2** (Ubicuo) `WASTE_REQUEST_STATUS_TRANSITIONS` deberá coincidir con la tabla de transiciones manuales de la spec, con `CERRADA` y `RECHAZADA` sin salidas.
- **T1.2-R3** (Ubicuo) `PENDIENTE_CREACION_SIESA` y `COTIZADA` no deberán poder elegirse como destino manual; `PROGRAMADA` solo como destino condicionado (T2.2).

## Fase 2 — API: entrada y transiciones

### T2.1. Estado de entrada

- **T2.1-R1** (Evento) Cuando se cree o envíe una solicitud de un cliente con `siesaVerified = false`, el sistema deberá dejarla `BLOQUEADA` con motivo "Cliente nuevo: pendiente de verificación del comercial." sin consultar cartera.
- **T2.1-R2** (Evento) Cuando se cree o envíe una solicitud de un cliente verificado con mora confirmada o con la consulta a Siesa fallida, el sistema deberá dejarla `BLOQUEADA` con los motivos actuales.
- **T2.1-R3** (Evento) Cuando se cree o envíe una solicitud de un cliente verificado al día (contado o crédito), el sistema deberá dejarla `PROGRAMADA` con `pendienteDeProgramacion = true`, usando las tarifas del cliente y sin generar cotización ni contrato.
- **T2.1-R4** (Ubicuo) La regla de "cliente nuevo" (estado y documentos requeridos) deberá basarse en `Client.siesaVerified`.
- **T2.1-R5** (Ubicuo) Ninguna solicitud nueva deberá quedar en `PENDIENTE`.

### T2.2. Cambio manual de estado

- **T2.2-R1** (Ubicuo) Todo cambio manual deberá exigir motivo, salvo `PENDIENTE` → `PENDIENTE_COTIZACION`.
- **T2.2-R2** (No deseado) Si el destino es `PROGRAMADA` desde `BLOQUEADA` y el cliente no está verificado en Siesa, entonces el sistema deberá rechazar el cambio con 400.
- **T2.2-R3** (Evento) Cuando el comercial mueva una solicitud `BLOQUEADA` de cliente verificado a `PROGRAMADA`, el sistema deberá dejar `pendienteDeProgramacion = true` y, si había mora, `carteraOverdueApproved = true`.
- **T2.2-R4** (No deseado) Si el destino es `PENDIENTE_COTIZACION` desde `PROGRAMADA` y la solicitud tiene servicio programado, entonces el sistema deberá rechazar el cambio con 400.
- **T2.2-R5** (Evento) Cuando una solicitud pase de `PROGRAMADA` a `PENDIENTE_COTIZACION`, el sistema deberá dejar `pendienteDeProgramacion = false` y cancelar sus propuestas de entrega `PENDIENTE`.
- **T2.2-R6** (No deseado) Si se intenta salir de `CERRADA` o `RECHAZADA`, entonces el sistema deberá rechazar el cambio con 400.

### T2.3. Decisión del cliente

- **T2.3-R1** (Evento) Cuando un cliente no verificado acepte la cotización, el sistema deberá dejar la solicitud en `PENDIENTE_CREACION_SIESA` y mantener la creación de la propuesta de entrega y los avisos actuales.
- **T2.3-R2** (Evento) Cuando el cliente rechace la cotización con motivo, el sistema deberá dejar la solicitud en `RECHAZADA_CLIENTE` con el motivo en `statusReason` y enviar el aviso actual al comercial.
- **T2.3-R3** (Evento) Cuando el comercial mueva una `RECHAZADA_CLIENTE` a `PENDIENTE_COTIZACION`, el sistema deberá permitir generar una nueva cotización que reemplace los documentos anteriores.

### T2.4. Revalidación y sync

- **T2.4-R1** (Evento) Cuando se revalide una solicitud `PENDIENTE_CREACION_SIESA` y el cliente esté verificado y al día, el sistema deberá dejarla `PROGRAMADA` con `pendienteDeProgramacion = true`.
- **T2.4-R2** (Evento) Cuando se revalide una solicitud `PENDIENTE_CREACION_SIESA` y el cliente aparezca con mora, el sistema deberá dejarla `BLOQUEADA` con el motivo de mora.
- **T2.4-R3** (Estado) Mientras el cliente no esté verificado o Siesa no responda, la solicitud deberá seguir en `PENDIENTE_CREACION_SIESA`.
- **T2.4-R4** (Evento) Cuando termine un sync de clientes, el sistema deberá revalidar solo las solicitudes `PENDIENTE_CREACION_SIESA` de los clientes sincronizados.

### T2.5. Entregas sin recogida

- **T2.5-R1** (Estado) Mientras una solicitud sin recogida esté `PENDIENTE_CREACION_SIESA` o `PROGRAMADA` con `pendienteDeProgramacion`, el cliente deberá poder proponer su entrega, haya o no aceptado cotización.
- **T2.5-R2** (Ubicuo) La aprobación de propuestas y la programación del comercial no deberán exigir vigencia de contrato cuando la solicitud no tiene contrato.

### T2.6. Correos a comercial y contabilidad

- **T2.6-R1** (Ubicuo) Los correos de este spec deberán ir a `commercialEmails` + `accountingEmails` de `WasteRequestNotificationSettings` de la organización.
- **T2.6-R2** (Evento) Cuando se cree una solicitud `BLOQUEADA` de cliente nuevo, el sistema deberá encolar el correo "Cliente nuevo por verificar" (método nuevo de `MailPort`, job, procesador y plantilla).
- **T2.6-R3** (Evento) Cuando una solicitud pase a `PENDIENTE_CREACION_SIESA`, el sistema deberá enviar `sendWasteRequestClientValidationAlert` como hoy.
- **T2.6-R4** (Evento) Cuando la revalidación deje una solicitud `BLOQUEADA` por mora, el sistema deberá enviar `sendWasteRequestCarteraRetainedAlert`.
- **T2.6-R5** (No deseado) Si la organización no tiene correos configurados o el envío falla, entonces el sistema deberá registrarlo en el log sin bloquear el cambio de estado.

### T2.7. Barrido de estados

- **T2.7-R1** (Ubicuo) Repositorio, reportes, exportación, herramientas de IA, cierre automático, atrasos y propuestas deberán tratar los dos estados nuevos sin errores de tipos ni casos sin cubrir.
- **T2.7-R2** (Ubicuo) `RECHAZADA_CLIENTE` no deberá cancelar propuestas; `RECHAZADA` y `CERRADA` las cancelan como hoy.

## Fase 3 — API: sync automático

### T3.1. Cron de las 6 AM

- **T3.1-R1** (Evento) Cuando sean las 6:00 en `America/Bogota`, el sistema deberá sincronizar los clientes Siesa de todas las organizaciones con clientes.
- **T3.1-R2** (No deseado) Si el sync de una organización falla, entonces el sistema deberá registrarlo en el log y continuar con las demás.
- **T3.1-R3** (Ubicuo) El cron deberá usar el mismo servicio de sync que el endpoint manual, incluida la revalidación de T2.4.

## Fase 4 — Web interna

### T4.1. Badge y cambio de estado

- **T4.1-R1** (Ubicuo) Badge, filtros de la lista y formulario de cambio de estado deberán mostrar los estados nuevos con sus etiquetas.
- **T4.1-R2** (Ubicuo) El formulario deberá ofrecer solo las transiciones permitidas para la solicitud (incluidas las condiciones de T2.2) y exigir motivo.

### T4.2. Rechazo del cliente

- **T4.2-R1** (Estado) Mientras la solicitud esté `RECHAZADA_CLIENTE`, el detalle deberá mostrar el motivo del cliente y las acciones "Renegociar" y "Cerrar como rechazada" para quien tenga permiso de actualizar.

## Fase 5 — Portal

### T5.1. Portal

- **T5.1-R1** (Ubicuo) El portal deberá mostrar badge y línea de tiempo para `PENDIENTE_CREACION_SIESA` ("Estamos creando tu cuenta en nuestro sistema") y `RECHAZADA_CLIENTE` ("Rechazaste la cotización; Bioger la está revisando").
- **T5.1-R2** (Evento) Cuando el cliente cree una solicitud, la confirmación deberá reflejar el estado de entrada (en revisión o pendiente de programación).

## Fase 6 — Verificación

### T6.1. Verificación automática

- **T6.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados deberán pasar sin errores nuevos.

### T6.2. Revisión manual

- **T6.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–13 de la spec.

### T6.3. Pruebas del spec

- **T6.3-R1** (Evento) Cuando el usuario lo indique, se deberán escribir pruebas que cubran los criterios de aceptación 1–13.
- **T6.3-R2** (Estado) Mientras el usuario no lo indique, no se deberán escribir pruebas nuevas.
