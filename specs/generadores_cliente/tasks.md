# Requisitos EARS por tarea — Generadores del cliente

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos

### T1.1. Migración

- **T1.1-R1** (Ubicuo) `generadores` deberá guardar organización, nombre, tipo de documento, número de documento normalizado y activo, con unicidad por (organización, tipo, número) entre generadores no eliminados.
- **T1.1-R2** (Ubicuo) `cliente_generador` deberá relacionar cliente y generador, único por par.
- **T1.1-R3** (Ubicuo) `waste_request_generador` deberá relacionar solicitud y generador, único por par.
- **T1.1-R4** (Ubicuo) `disposal_trip_entries` deberá tener `generator_id` opcional, conservando `generator_name` y `generator_document`.
- **T1.1-R5** (Ubicuo) `waste_requests` no deberá tener `is_waste_generator` ni `waste_generator_name`.

### T1.2. Tipos compartidos

- **T1.2-R1** (Ubicuo) `@repo/shared` deberá exponer la entidad `Generator` (id, nombre, tipo y número de documento, activo) y los esquemas de alta (nombre, tipo, número) y edición.
- **T1.2-R2** (Ubicuo) El esquema de solicitud deberá exigir `generatorIds` con al menos un elemento y sin repetidos.
- **T1.2-R3** (Ubicuo) El esquema de ingreso a báscula deberá recibir `generatorId` por residuo en lugar de nombre y documento libres.
- **T1.2-R4** (Ubicuo) `WasteRequest` deberá exponer sus generadores (id, nombre, tipo y número de documento).

---

## Fase 2 — Catálogo y asociación

### T2.1. Servicio y API interna

- **T2.1-R1** (Evento) Cuando se agregue un generador a un cliente con un documento que no existe en la organización, el sistema deberá crearlo y asociarlo.
- **T2.1-R2** (Evento) Cuando se agregue un generador con un documento que ya existe en la organización, el sistema deberá reutilizarlo sin cambiar su nombre y asociarlo al cliente.
- **T2.1-R3** (Evento) Cuando se elija al propio cliente como generador, el sistema deberá crear o reutilizar el generador con el nombre y documento del cliente y asociarlo.
- **T2.1-R4** (Ubicuo) La lista de generadores de un cliente deberá incluir primero al propio cliente, marcado como tal, aunque aún no exista como generador.
- **T2.1-R5** (Evento) Cuando Bioger edite el nombre o documento de un generador, el sistema deberá validar la unicidad del documento y no modificar pesajes anteriores.
- **T2.1-R6** (Evento) Cuando se quite un generador de un cliente, el sistema deberá eliminar solo la asociación, sin tocar solicitudes ni pesajes.
- **T2.1-R7** (Ubicuo) Los endpoints internos deberán exigir `client:read` para listar y `client:update` para modificar, limitados a la organización activa.

### T2.2. API del portal

- **T2.2-R1** (Ubicuo) El portal deberá permitir al cliente listar, agregar y quitar sus generadores, resolviendo el cliente desde su `ClientPortalAccount`.
- **T2.2-R2** (No deseado) Si el cliente intenta editar el nombre o documento de un generador, entonces el sistema deberá rechazarlo.

### T2.3. Ficha del cliente (interno)

- **T2.3-R1** (Ubicuo) La ficha del cliente deberá tener la pestaña "Generadores" con la lista, "Agregar generador", "Editar", "Activar/Desactivar" y "Quitar", según permisos.

### T2.4. Portal "Mis generadores"

- **T2.4-R1** (Ubicuo) El menú del portal deberá tener "Mis generadores" con la lista, "Agregar generador" y "Quitar".

---

## Fase 3 — Solicitud

### T3.1. API

- **T3.1-R1** (Evento) Cuando se cree, envíe desde borrador o edite una solicitud, el sistema deberá guardar sus generadores.
- **T3.1-R2** (No deseado) Si un generador de la solicitud no está asociado al cliente o está inactivo, entonces el sistema deberá rechazar la solicitud con 400.
- **T3.1-R3** (Ubicuo) El detalle de la solicitud (interno y portal) deberá incluir sus generadores.
- **T3.1-R4** (Ubicuo) La herramienta de IA deberá usar al propio cliente como generador por defecto.

### T3.2. Asistente y detalle

- **T3.2-R1** (Ubicuo) El paso "Datos del solicitante" deberá mostrar la sección "Generadores" con selección múltiple de los generadores activos del cliente (el propio cliente primero) y exigir al menos uno.
- **T3.2-R2** (Evento) Cuando el usuario use "Agregar generador", el sistema deberá crearlo o reutilizarlo, asociarlo al cliente y dejarlo seleccionado.
- **T3.2-R3** (Ubicuo) La edición de la solicitud deberá precargar y permitir cambiar los generadores.
- **T3.2-R4** (Ubicuo) El detalle interno y el del portal deberán listar los generadores con su documento.

---

## Fase 4 — Báscula

### T4.1. API

- **T4.1-R1** (Evento) Cuando se registre el ingreso, el sistema deberá guardar el `generatorId` de cada residuo y copiar su nombre y documento en `generator_name` y `generator_document`.
- **T4.1-R2** (No deseado) Si el generador de un residuo no está asociado al cliente del servicio, entonces el sistema deberá rechazar el ingreso con 400.
- **T4.1-R3** (Ubicuo) La báscula deberá poder listar los generadores del cliente de un servicio (primero los de su solicitud) y crear uno nuevo asociado a ese cliente, con el permiso de registro de pesaje.

### T4.2. Formulario de ingreso

- **T4.2-R1** (Ubicuo) El campo "Generador" deberá ser una lista con buscador: primero los generadores de la solicitud, luego los demás del cliente.
- **T4.2-R2** (Ubicuo) El sistema deberá preseleccionar el generador de la solicitud si es uno solo; si no, el propio cliente.
- **T4.2-R3** (Evento) Cuando el operador use "Nuevo generador", el sistema deberá crearlo o reutilizarlo, asociarlo al cliente del servicio y seleccionarlo.
- **T4.2-R4** (Ubicuo) El formulario no deberá tener el campo de texto "Documento del generador".

### T4.3. Salidas

- **T4.3-R1** (Ubicuo) El tiquete PDF, la exportación, la consulta de placa y el detalle de pesaje del portal deberán mostrar nombre y documento del generador guardados en el residuo.

---

## Fase 5 — Verificación

### T5.1. Pruebas automáticas

- **T5.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados deberán terminar sin errores, actualizando las pruebas existentes afectadas.

### T5.2. Revisión manual

- **T5.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–7 del spec.
