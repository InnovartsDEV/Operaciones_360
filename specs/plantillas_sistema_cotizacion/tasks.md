# Requisitos EARS por tarea — Plantillas de sistema para la cotización

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Enum compartido

### T1.1 [Ops360] Enum en shared

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar `SYSTEM_TEMPLATE_CATEGORIES`, `SYSTEM_TEMPLATES` y el tipo `SystemTemplateCode`, donde cada plantilla tiene `code`, `category`, `operation` y `serie`.
- **T1.1-R2** (Ubicuo) El build de `@repo/shared` deberá generar `system-templates.json` con el mismo contenido.

### T1.2 [TE] Espejo

- **T1.2-R1** (Ubicuo) TE deberá tener `plantillas-sistema.const.ts` con los mismos códigos de plantilla, códigos de categoría y series, sin el concepto de operación.
- **T1.2-R2** (No deseado) Si el espejo difiere del JSON de shared, entonces el test de TE deberá fallar indicando la diferencia.
- **T1.2-R3** (Ubicuo) `definiciones.ts` no deberá declarar códigos de plantilla o categoría como literales; deberá usar el espejo.

## Fase 2 — Seeder idempotente (TE)

### T2.1 Prisma

- **T2.1-R1** (Ubicuo) `Categoria` y `Plantilla` deberán tener `sistema Boolean @default(false)`.
- **T2.1-R2** (Ubicuo) `Entidad` deberá tener `externalOrganizationSlug String? @unique`.
- **T2.1-R3** (Ubicuo) El esquema y la BD de TE no deberán presentar drift.

### T2.2 Seeder de estructura

- **T2.2-R1** (Evento) Cuando corra el seeder, el sistema deberá hacer upsert de entidad (por NIT, con `externalOrganizationSlug` = `BIOGER_ORGANIZACION_OPS360_SLUG`, por defecto `bioger`, sin tocar un `externalOrganizationId` ya enlazado), dependencia `COMERCIAL`, categorías de sistema (por entidad + código), activos (por checksum), cargos y designaciones (por código), bloques header/footer (por código), plantillas de sistema (por dependencia + código) y series.
- **T2.2-R2** (Evento) Cuando corra el seeder, el sistema deberá hacer upsert de la `AplicacionExterna` "Operations360", su API key (hash de `OPS360_TEMPLATES_API_KEY`) y su asociación a las plantillas de sistema.
- **T2.2-R3** (No deseado) Si falta `OPS360_TEMPLATES_API_KEY`, entonces el seeder deberá abortar con un mensaje que nombre la variable.
- **T2.2-R4** (Ubicuo) Las categorías y plantillas creadas por el seeder deberán quedar con `sistema = true`.
- **T2.2-R5** (Evento) Cuando corra el seeder, el sistema deberá crear o vincular en TE los usuarios de `BIOGER_SUPERADMIN_EMAILS` con acceso a la entidad Bioger.

### T2.3 Publicación

- **T2.3-R1** (Evento) Cuando una plantilla de sistema no tenga ninguna versión `PUBLICADA`, el seeder deberá crear la versión, guardar componentes, `inputsSchema`, `datosEjemplo`, header/footer y configuración de página, registrar revisión enviada y aprobada con actor sistema, y publicarla con `vigenteDesde = hoy`.
- **T2.3-R2** (Evento) Cuando ya exista una versión `PUBLICADA`, el seeder no deberá crear versiones, modificar contenido ni consumir números, aunque el contenido en código haya cambiado.
- **T2.3-R2b** (Opcional) Donde se ejecute con `--nueva-version`, el seeder deberá crear un borrador con el contenido de código sin enviarlo ni publicarlo.
- **T2.3-R3** (Evento) Cuando no haya versión publicada y exista una en `BORRADOR`, `EN_REVISION` o `APROBADA` dejada por una ejecución previa, el seeder deberá completarla hasta `PUBLICADA` en lugar de saltarla.
- **T2.3-R4** (No deseado) Si el contenido no pasa la validación de la versión, entonces el seeder deberá abortar sin publicar e indicar plantilla y errores.
- **T2.3-R5** (Evento) Cuando el seeder corra dos veces seguidas sin cambios, la segunda ejecución no deberá modificar ningún registro.

### T2.4 Integración

- **T2.4-R1** (Ubicuo) `prisma/seed.ts` deberá invocar el seeder de plantillas de sistema cuando `OPS360_TEMPLATES_API_KEY` esté definida (si no, lo omite y lo informa), y `package.json` deberá exponer `db:seed:plantillas` (en producción se usa este, no `db:seed`, que siembra datos de desarrollo).
- **T2.4-R2** (Ubicuo) `plantillas-bioger.ts` no deberá crear ni publicar nada por HTTP; solo conservará el modo `--dry-run`.

## Fase 3 — Visibilidad y capacidades (TE)

### T3.1 Sesión

- **T3.1-R0** (Evento) Cuando llegue una sesión de Ops360 cuya organización activa no esté enlazada a ninguna entidad, el sistema deberá consultar su slug a Ops360 con la cookie del usuario y, si coincide con una entidad sin `externalOrganizationId`, enlazarla, auditar el enlace y continuar.
- **T3.1-R0b** (No deseado) Si el slug no coincide con ninguna entidad, o la entidad ya tiene otro ID enlazado, entonces el sistema deberá responder 403 `Organización no registrada en plantillas` sin modificar nada.
- **T3.1-R1** (Evento) Cuando la sesión venga de better-auth y el usuario de Ops360 tenga rol global `superadmin`, `SesionUsuario.esSuperAdminOps360` deberá ser `true`; en otro caso `false`.

### T3.2 Lectura

- **T3.2-R1** (Estado) Mientras el usuario no sea superadmin de Ops360, los listados de categorías, plantillas, versiones, series y documentos deberán excluir recursos con `sistema = true`.
- **T3.2-R2** (No deseado) Si un usuario que no es superadmin de Ops360 pide por id un recurso de sistema, entonces el sistema deberá responder 404.
- **T3.2-R3** (Estado) Mientras el usuario sea superadmin de Ops360, el sistema deberá mostrar los recursos de sistema.

### T3.3 Escritura

- **T3.3-R1** (Evento) Cuando el superadmin de Ops360 cree una nueva versión de una plantilla de sistema, el sistema deberá copiar la publicada como borrador y permitirle editar componentes, `inputsSchema`, datos de ejemplo, configuración de página y encabezado/pie.
- **T3.3-R2** (Evento) Cuando el superadmin de Ops360 envíe, apruebe o publique una versión de sistema, el sistema deberá permitirlo con las mismas reglas del flujo normal.
- **T3.3-R3** (No deseado) Si cualquier usuario (incluido el superadmin y el `SUPER_ADMIN` de TE) intenta crear plantillas o categorías de sistema, editar sus metadatos (código, nombre, descripción), inactivar, eliminar o reasociar categorías, entonces el sistema deberá responder 403 con código `PLANTILLA_SISTEMA`.
- **T3.3-R4** (No deseado) Si un usuario que no es superadmin de Ops360 intenta versionar, editar un borrador, aprobar o publicar una plantilla de sistema, entonces el sistema deberá responder 404.

### T3.4 Resolución por código

- **T3.4-R1** (Ubicuo) TE deberá exponer `GET /external/plantillas/por-codigo/:codigo` con `x-api-key`, devolviendo id, versión vigente y `inputsSchema`.
- **T3.4-R2** (No deseado) Si el código no está asociado a la aplicación o no tiene versión publicada vigente, entonces el sistema deberá responder 404.

## Fase 4 — Cotización (Ops360)

### T4.1 Puerto

- **T4.1-R1** (Ubicuo) Ops360 deberá declarar `TemplateEnginePort` (resolver por código, generar documento, consultar estado, descargar PDF) con un adaptador HTTP configurado por `TEMPLATE_ENGINE_URL` y `TEMPLATE_ENGINE_API_KEY`.
- **T4.1-R2** (No deseado) Si TE no responde dentro del timeout, entonces el adaptador deberá lanzar un error que el servicio traduzca a 503.

### T4.2 Payloads

- **T4.2-R1** (Ubicuo) Por cada `SystemTemplateCode` usado, Ops360 deberá construir un payload que cumpla el `inputsSchema` de la versión publicada a partir de la solicitud, el cliente y el desglose de la cotización.
- **T4.2-R2** (No deseado) Si TE rechaza el payload por validación, entonces Ops360 deberá responder 422 con los campos inválidos sin cambiar el estado.

### T4.3 Generación

- **T4.3-R1** (Evento) Cuando se genere una cotización, el sistema deberá pedir `COTIZACION_PAB` y además `CONTRATO_CICLO_COMPLETO` si `requiresTransport`, o `CONTRATO_DISPOSICION_FINAL` en otro caso.
- **T4.3-R2** (Evento) Cuando TE termine cada documento, el sistema deberá guardar el PDF como `WasteRequestDocument` con `documentKind`, `templateCode` y `externalDocumentId`.
- **T4.3-R3** (No deseado) Si TE falla, entonces `generateQuote` deberá responder 503 sin pasar la solicitud a `COTIZADA`.
- **T4.3-R4** (Ubicuo) La generación deberá ser idempotente: reintentar la misma cotización no deberá crear documentos duplicados en TE ni en Ops360.

### T4.4 UI

- **T4.4-R1** (Ubicuo) El formulario de cotización no deberá exigir subir el documento `COTIZACION`.
- **T4.4-R2** (Ubicuo) El detalle interno, el portal y el correo deberán mostrar/enlazar los PDF generados de cotización y contrato.
- **T4.4-R3** (Ubicuo) El contrato generado deberá ofrecerse al cliente en el portal como documento firmable: descarga del PDF generado y carga de la copia firmada antes de aceptar, reemplazando el archivo estático (`templateUrl`).
- **T4.4-R4** (Ubicuo) La cotización generada deberá mostrarse al cliente solo para lectura.

## Fase 5 — Verificación

### T5.1 Automática

- **T5.1-R1** (Ubicuo) Type-check, lint y suites de Ops360 y TE deberán pasar.
- **T5.1-R2** (Evento) Cuando el seeder se ejecute dos veces sobre una BD vacía, el sistema deberá terminar con 2 categorías y 3 plantillas de sistema, cada una con una sola versión `PUBLICADA`.

### T5.2 Manual

- **T5.2-R1** (Evento) Cuando el usuario revise visibilidad por rol, versionado por el superadmin y una cotización con documentos generados, cada paso deberá comportarse según la spec.
