# Requisitos EARS por tarea — Documentos para firmar en la cotización

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Utilidades

### T1.1. Helper de documentos firmables

- **T1.1-R1** (Ubicuo) El helper deberá considerar firmable un parámetro `DOCUMENTO_REQUERIDO` cuyo `cuando` sea `COTIZACION_OBLIGATORIO`, `COTIZACION_OPCIONAL` o `AMBOS_OPCIONAL`.
- **T1.1-R2** (Ubicuo) El mapeo a fila deberá exponer `id`, `name`, `code`, `active`, `required` (`cuando === COTIZACION_OBLIGATORIO`), `templateUrl` y `alsoAtIntake` (`cuando === AMBOS_OPCIONAL`).
- **T1.1-R3** (Evento) Cuando se construyan los atributos al guardar como obligatorio, el helper deberá producir `cuando = COTIZACION_OBLIGATORIO`, `maxFiles = 1` y `url` con la plantilla.
- **T1.1-R4** (Evento) Cuando se guarde como opcional un documento que tenía `AMBOS_OPCIONAL`, el helper deberá conservar `AMBOS_OPCIONAL`; en otro caso deberá producir `COTIZACION_OPCIONAL`.
- **T1.1-R5** (Ubicuo) El helper deberá conservar los demás atributos existentes del parámetro al editar.
- **T1.1-R6** (Ubicuo) El generador de código deberá producir mayúsculas sin tildes, con `_` en lugar de espacios y sin caracteres fuera de `[A-Z0-9_]`.

---

## Fase 2 — Formulario

### T2.1. `QuoteSignableDocumentForm`

- **T2.1-R1** (Ubicuo) El formulario deberá mostrar nombre, carga de plantilla (PDF, Word) e interruptor "Obligatorio para aceptar la cotización", y renderizar su propio `DialogHeader` y pie con `onDone()`.
- **T2.1-R2** (Evento) Cuando el usuario seleccione un archivo, el formulario deberá subirlo a `POST /api/parameters/attribute-files` y guardar la ruta devuelta como plantilla.
- **T2.1-R3** (Estado) Mientras no haya nombre o plantilla, o haya una carga en curso, el botón Guardar deberá estar deshabilitado.
- **T2.1-R4** (Evento) Cuando se cree un documento, el formulario deberá llamar `POST /api/parameters` con el tipo `DOCUMENTO_REQUERIDO`, el código generado y los atributos del helper.
- **T2.1-R5** (No deseado) Si el API rechaza la creación por código duplicado, entonces el formulario deberá reintentar una vez con sufijo numérico y, si vuelve a fallar, mostrar el error.
- **T2.1-R6** (Evento) Cuando se edite un documento, el formulario deberá llamar `PATCH /api/parameters/:id` sin cambiar el código.
- **T2.1-R7** (Evento) Cuando se guarde con éxito, el sistema deberá invalidar las consultas de parámetros y catálogos de solicitudes y cerrar el diálogo.

---

## Fase 3 — Pantalla

### T3.1. Guard y encabezado

- **T3.1-R1** (Ubicuo) La ruta deberá permitir el acceso con `wasteRequest:manageNotificationSettings` o `parameter:update`.
- **T3.1-R2** (Ubicuo) El último breadcrumb deberá decir "Configuración".
- **T3.1-R3** (No deseado) Si el miembro no tiene `wasteRequest:manageNotificationSettings`, entonces la tarjeta de Notificaciones no deberá mostrarse ni consultarse.

### T3.2. Tarjeta de documentos para firmar

- **T3.2-R1** (Ubicuo) La tarjeta deberá listar los documentos firmables (activos e inactivos) con nombre, enlace de plantilla, "Obligatorio"/"Opcional" y estado.
- **T3.2-R2** (Ubicuo) La tarjeta deberá mostrar el texto de ayuda definido en el spec.
- **T3.2-R3** (Estado) Mientras un documento no tenga plantilla, la fila deberá mostrar "Sin plantilla — el cliente no podrá descargarlo".
- **T3.2-R4** (Estado) Mientras un documento tenga `AMBOS_OPCIONAL`, la fila deberá mostrar "También se pide al solicitar".
- **T3.2-R5** (Donde) Donde el miembro tenga `parameter:create`, la tarjeta deberá mostrar "Agregar documento para firmar".
- **T3.2-R6** (Ubicuo) Las acciones Editar, Activar/Desactivar y Eliminar deberán mostrarse solo con `parameter:update`, `parameter:toggleActive` y `parameter:delete` respectivamente.
- **T3.2-R7** (Evento) Cuando el usuario confirme Eliminar, el sistema deberá llamar `DELETE /api/parameters/:id` e invalidar las mismas consultas.
- **T3.2-R8** (No deseado) Si el miembro no tiene `parameter:update` ni `parameter:create`, entonces la tarjeta no deberá mostrarse.
- **T3.2-R9** (Estado) Mientras no haya documentos, la tarjeta deberá mostrar un estado vacío con el botón de agregar.

---

## Fase 4 — Verificación

### T4.1. Tipos y lint

- **T4.1-R1** (Ubicuo) `pnpm check-types` y `pnpm --filter web lint` deberán terminar sin errores nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–9 del spec.
