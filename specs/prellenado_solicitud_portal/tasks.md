# Requisitos EARS por tarea — Prellenado de datos del cliente en la solicitud desde el portal

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Contrato compartido

### T1.1. Tipo del perfil

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar un tipo con `name`, `documentNumber`, `email` y `phone` del cliente, donde `documentNumber`, `email` y `phone` admiten `null`.
- **T1.1-R2** (Ubicuo) El tipo no deberá incluir datos de cartera, crédito ni identificadores internos distintos de los necesarios para el wizard.

---

## Fase 2 — Backend

### T2.1. Resolución del perfil

- **T2.1-R1** (Evento) Cuando se pida el perfil de un usuario para un slug de organización, el sistema deberá resolver la organización por slug y buscar la cuenta de portal del usuario en esa organización.
- **T2.1-R2** (Evento) Cuando exista la cuenta de portal, el sistema deberá devolver nombre, número de documento, correo y teléfono del `Client` vinculado.
- **T2.1-R3** (No deseado) Si el usuario no tiene cuenta de portal en esa organización, entonces el sistema deberá devolver `null`.
- **T2.1-R4** (No deseado) Si el slug no corresponde a ninguna organización, entonces el sistema deberá devolver `null`.
- **T2.1-R5** (Ubicuo) El sistema no deberá devolver datos de un cliente de otra organización ni de otro usuario.

### T2.2. Endpoint con sesión opcional

- **T2.2-R1** (Ubicuo) El endpoint deberá ser `GET /api/public/waste-requests/:slug/me` dentro del controlador público existente.
- **T2.2-R2** (Evento) Cuando la petición no tenga sesión, el endpoint deberá responder con éxito y `null`, sin 401 ni 403.
- **T2.2-R3** (Evento) Cuando la sesión no tenga rol `client`, el endpoint deberá responder con éxito y `null`.
- **T2.2-R4** (Evento) Cuando la sesión sea de un cliente con cuenta en la organización, el endpoint deberá devolver el perfil de T2.1.
- **T2.2-R5** (Ubicuo) El endpoint deberá ser de solo lectura y no registrar auditoría.
- **T2.2-R6** (Ubicuo) Los demás endpoints públicos deberán permanecer sin cambios.

### T2.3. Pruebas del servicio

- **T2.3-R1** (Ubicuo) El spec deberá cubrir: cliente con cuenta, usuario sin cuenta en la organización, slug inexistente y cliente con varias organizaciones eligiendo por slug.
- **T2.3-R2** (Ubicuo) El spec deberá cubrir un cliente sin `documentNumber`, `email` o `phone`.

---

## Fase 3 — Wizard

### T3.1. Valores iniciales

- **T3.1-R1** (Opcional) Donde se pasen `initialValues`, el wizard deberá inicializar el formulario con ellos sobre `emptyWasteRequestForm`.
- **T3.1-R2** (Ubicuo) Sin `initialValues`, el wizard deberá comportarse exactamente igual que hoy.
- **T3.1-R3** (Evento) Cuando el cliente edite cualquier campo prellenado, el wizard deberá conservar el valor editado sin volver a aplicar los valores iniciales.
- **T3.1-R4** (Ubicuo) El diálogo del staff (`WasteRequestForm`) no deberá requerir cambios de comportamiento.

### T3.2. Mensajes de precheck

- **T3.2-R1** (Estado) Mientras el wizard esté en modo cliente del portal, el paso del solicitante no deberá mostrar los banners de precheck tipo info ni warning.
- **T3.2-R2** (Estado) Mientras el wizard esté en modo cliente del portal, el paso del solicitante no deberá mostrar el recuadro "Documento verificado como cliente".
- **T3.2-R3** (Estado) Mientras el wizard esté en modo cliente del portal y el precheck falle, el paso del solicitante deberá seguir mostrando el banner de error.
- **T3.2-R4** (Ubicuo) El precheck deberá seguir ejecutándose y su resultado deberá seguir gobernando tarifas, documentos requeridos y bloqueo por cartera.
- **T3.2-R5** (Ubicuo) Fuera del modo cliente del portal, los mensajes de precheck deberán mostrarse igual que hoy.

---

## Fase 4 — Ruta pública

### T4.1. Consulta y prellenado

- **T4.1-R1** (Evento) Cuando la organización y los catálogos estén cargados, la ruta deberá consultar el perfil del cliente para el slug de la URL.
- **T4.1-R2** (No deseado) Si el visitante es anónimo o la consulta del perfil falla, entonces la ruta deberá mostrar el wizard vacío sin redirigir a `/login` ni mostrar error.
- **T4.1-R3** (Evento) Cuando el perfil exista, la ruta deberá pasar como valores iniciales el tipo NIT, el número de documento, el nombre, el correo y el teléfono.
- **T4.1-R4** (Ubicuo) El tipo NIT deberá resolverse buscando el código `NIT` en `catalogs.documentType` de esa organización.
- **T4.1-R5** (No deseado) Si el catálogo no contiene NIT, entonces el tipo de documento deberá quedar sin seleccionar.
- **T4.1-R6** (Estado) Mientras el perfil esté cargando, la ruta deberá mostrar el skeleton y no deberá montar el wizard vacío.
- **T4.1-R7** (Ubicuo) El perfil no deberá viajar en la URL ni persistirse en almacenamiento del navegador.

---

## Fase 5 — Verificación

### T5.1. Tipos, lint y pruebas

- **T5.1-R1** (Ubicuo) `pnpm check-types` y `pnpm lint` deberán pasar sin errores nuevos.
- **T5.1-R2** (Ubicuo) Las pruebas de `apps/api` deberán pasar.

### T5.2. Revisión manual

- **T5.2-R1** (Evento) Cuando el usuario revise el wizard como cliente con una y con varias organizaciones, como anónimo y como cliente con cartera vencida, los criterios de aceptación 1 a 8 del spec deberán cumplirse.
