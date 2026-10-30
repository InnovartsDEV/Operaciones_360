# Requisitos EARS por tarea — Correo de inicio de sesión y de facturación del cliente

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos compartidos

### T1. Schema Prisma + migración

- **T1-R1** (Evento) Cuando se aplique la migración, el sistema deberá renombrar `clients.email` a `clients.billing_email` conservando sus valores.
- **T1-R2** (Evento) Cuando se aplique la migración, el sistema deberá agregar la columna `clients.email` nullable.
- **T1-R3** (Evento) Cuando se aplique la migración, el sistema deberá copiar a `clients.email` el correo en minúsculas del `User` de la cuenta de portal más antigua (`invited_at`) de cada cliente.
- **T1-R4** (Estado) Mientras un cliente no tenga cuentas de portal, el sistema deberá dejar su `email` nulo.
- **T1-R5** (No deseado) Si tras la copia existen clientes no eliminados con el mismo `email` en una organización, entonces la migración deberá abortar con un error que liste organización, correo y cantidad.
- **T1-R6** (Ubicuo) La base de datos deberá tener un índice único `clients (organization_id, email)` que excluya registros con `deleted_at` no nulo.
- **T1-R7** (Ubicuo) `schema.prisma` deberá declarar `billingEmail` (`billing_email`), `email` y el `@@unique` parcial, sin drift frente a la base de datos.

### T2. Shared: entidad, schemas y helper

- **T2-R1** (Ubicuo) La entidad `Client` de `@repo/shared` deberá exponer `billingEmail: string | null` y `email: string | null`.
- **T2-R2** (Evento) Cuando se valide la creación o edición de un cliente con `email`, el sistema deberá exigir formato de correo y guardarlo sin espacios y en minúsculas.
- **T2-R3** (Ubicuo) Los schemas de creación y edición deberán aceptar `email` y `billingEmail` opcionales y nulos.
- **T2-R4** (Ubicuo) `@repo/shared` deberá exportar `clientContactEmail` que devuelva `billingEmail` y, si está vacío, `email`.
- **T2-R5** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T3. Clientes: persistencia, unicidad y sincronización con el usuario

- **T3-R1** (Ubicuo) El sistema deberá persistir y devolver `email` y `billingEmail` en crear, editar, listar y detalle de clientes.
- **T3-R2** (No deseado) Si se crea o edita un cliente con un `email` ya usado por otro cliente no eliminado de la organización, entonces el sistema deberá responder 409 con `Ya existe un cliente con el correo de inicio de sesión "<correo>".`
- **T3-R3** (Evento) Cuando se edite el `email` de un cliente con usuario de portal vinculado, el sistema deberá actualizar `User.email` de ese usuario en la misma transacción.
- **T3-R4** (No deseado) Si el nuevo `email` ya pertenece a otro `User`, entonces el sistema deberá responder 409 con `Ya existe un usuario con el correo "<correo>".` sin modificar datos.
- **T3-R5** (No deseado) Si se intenta dejar vacío el `email` de un cliente con usuario de portal vinculado, entonces el sistema deberá responder 400 con `No se puede quitar el correo de inicio de sesión de un cliente con acceso al portal.`
- **T3-R6** (Estado) Mientras el cliente no tenga usuario vinculado, el sistema deberá actualizar solo el cliente.
- **T3-R7** (No deseado) Si la base de datos rechaza el `email` por el índice único, entonces el sistema deberá responder el mismo 409 de T3-R2 (no 500).
- **T3-R8** (Evento) Cuando se invite al portal, el sistema deberá usar exclusivamente `email`.
- **T3-R9** (No deseado) Si el cliente no tiene `email`, entonces la invitación deberá responder 400 con `El cliente no tiene correo de inicio de sesión registrado.` aunque tenga `billingEmail`.

### T4. Registro en portal y sync Siesa

- **T4-R1** (Evento) Cuando un cliente se auto-registre, el sistema deberá guardar el correo ingresado en `email` y dejar `billingEmail` nulo.
- **T4-R2** (No deseado) Si el correo del registro ya está en un cliente no eliminado de la organización del portal, entonces el sistema deberá responder 409.
- **T4-R3** (Evento) Cuando se sincronicen clientes desde Siesa, el sistema deberá escribir el correo de Siesa en `billingEmail`.
- **T4-R4** (Ubicuo) La sincronización con Siesa no deberá modificar `email`.

### T5. Cotización, precheck y portal

- **T5-R1** (Evento) Cuando se genere el payload de cotización o contrato, el sistema deberá usar `clientContactEmail` como `correo`.
- **T5-R2** (No deseado) Si el cliente no tiene ni `billingEmail` ni `email`, entonces el sistema deberá reportar el correo como dato faltante (422).
- **T5-R3** (Ubicuo) El precheck interno y el del portal deberán exponer el correo de contacto resuelto para prellenar `requesterEmail`.

### T6. Herramienta de IA

- **T6-R1** (Ubicuo) La herramienta de listado/detalle deberá devolver `email` y `billingEmail`.
- **T6-R2** (Ubicuo) Las herramientas de crear y editar deberán aceptar `email` (inicio de sesión) y `billingEmail` (facturación) con descripciones que los distingan.
- **T6-R3** (Evento) Cuando la herramienta edite el `email`, el sistema deberá aplicar las mismas reglas de T3 (pasa por `ClientsService`).

### T7. Fixtures y seed

- **T7-R1** (Ubicuo) Los fixtures de `clients.service.spec.ts` y `siesa-clients-sync.service.spec.ts` deberán incluir `billingEmail` y reflejar el mapeo nuevo.
- **T7-R2** (Ubicuo) `seed-etapa2.ts` deberá compilar y prellenar `requesterEmail` con `clientContactEmail`.
- **T7-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

---

## Fase 3 — Web

### T8. Formularios

- **T8-R1** (Ubicuo) `ClientForm` deberá mostrar los campos "Correo de inicio de sesión" y "Correo de facturación" y guardar ambos.
- **T8-R2** (Ubicuo) `ClientForm` deberá indicar que el correo de facturación viene de Siesa y no sirve para iniciar sesión.
- **T8-R3** (Evento) Cuando el servidor responda 409 o 400 por el correo, el formulario deberá mostrar el mensaje sin cerrar el diálogo.
- **T8-R4** (Estado) Mientras el cliente tenga `billingEmail` o `email`, `QuoteContractFields` no deberá reportar el correo como faltante.
- **T8-R5** (Ubicuo) `WasteRequestForm` y `portal/solicitudes.nueva` deberán prellenar `requesterEmail` con `clientContactEmail`.

---

## Fase 4 — Cierre

### T9. Verificación y documentación

- **T9-R1** (Ubicuo) `pnpm check-types` y `pnpm lint` deberán pasar.
- **T9-R2** (Ubicuo) `CLAUDE.md` deberá describir `Client.email` (login) y `Client.billingEmail` (facturación, Siesa).

### T10. Revisión manual

- **T10-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–8 del spec.
