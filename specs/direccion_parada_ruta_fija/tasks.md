# Requisitos EARS por tarea — Dirección por parada de ruta fija

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contrato compartido

### T1.1 Migración de dirección por parada

- **T1.1-R1** (Ubicuo) La tabla `fixed_route_stops` deberá tener una columna `address` de tipo texto que admita nulos.
- **T1.1-R2** (Evento) Cuando se aplique la migración, el sistema deberá conservar todas las paradas existentes con `address` nulo.
- **T1.1-R3** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras la migración.

### T1.2 Contrato compartido

- **T1.2-R1** (Ubicuo) `fixedRouteStopSchema` deberá aceptar `address` opcional, aplicar `trim` y limitarlo a 300 caracteres.
- **T1.2-R2** (Evento) Cuando `address` llegue vacío tras `trim`, el sistema deberá tratarlo como `null`.
- **T1.2-R3** (Ubicuo) La entidad compartida de parada y `ScheduleServiceRow` deberán exponer `address: string | null`.
- **T1.2-R4** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2.1 Puerto de referencia del cliente

- **T2.1-R1** (Ubicuo) `ClientRecurringReference` deberá incluir `clientAddress: string | null` tomado de `Client.address`.
- **T2.1-R2** (Estado) Mientras el cliente exista en la organización y no tenga solicitudes de residuos, el adaptador deberá devolver una referencia con `clientAddress` y los campos de solicitud vacíos, no `null`.
- **T2.1-R3** (No deseado) Si el cliente no existe en la organización, entonces el adaptador deberá devolver `null`.
- **T2.1-R4** (Ubicuo) Las pruebas del adaptador deberán cubrir cliente con y sin solicitudes.

### T2.2 Persistencia de la dirección de parada

- **T2.2-R1** (Evento) Cuando se cree o edite una ruta fija, el sistema deberá guardar la `address` de cada parada.
- **T2.2-R2** (Evento) Cuando se lea una ruta fija, el sistema deberá devolver la `address` de cada parada.
- **T2.2-R3** (Evento) Cuando una parada se edite sin enviar `address`, el sistema deberá guardar `null`.

### T2.3 Resolución de dirección

- **T2.3-R1** (Estado) Mientras el servicio sea de ruta fija, el sistema deberá resolver la dirección en el orden: dirección de la parada, `Client.address`, dirección de la última solicitud del cliente, `null`.
- **T2.3-R2** (Estado) Mientras el servicio provenga de una solicitud de residuos, el sistema deberá usar primero `pickupAddress` de esa solicitud.
- **T2.3-R3** (Ubicuo) El helper deberá resolver un conjunto de servicios con un número de consultas que no crezca con la cantidad de servicios.

### T2.4 Consumidores

- **T2.4-R1** (Evento) Cuando se consulte el detalle de un servicio, el sistema deberá devolver la dirección resuelta por el helper.
- **T2.4-R2** (Evento) Cuando se liste la programación, cada fila deberá incluir `address` resuelto por el helper.
- **T2.4-R3** (Evento) Cuando el conductor consulte sus servicios o su ruta planeada, el sistema deberá mostrar la misma dirección que la programación.

### T2.5 Pruebas

- **T2.5-R1** (Ubicuo) Las pruebas deberán cubrir los cuatro niveles del orden de resolución y el caso de servicio de solicitud.
- **T2.5-R2** (Ubicuo) `pnpm --filter api test` deberá pasar.

---

## Fase 3 — Frontend

### T3.1 Formulario de ruta fija

- **T3.1-R1** (Ubicuo) Cada parada del formulario deberá mostrar un campo de texto "Dirección".
- **T3.1-R2** (Evento) Cuando se agregue una parada o se abra una sin dirección, el sistema deberá precargar el campo con `clientAddress` o, si falta, con la dirección de la última solicitud.
- **T3.1-R3** (No deseado) Si el usuario ya escribió una dirección, entonces la precarga no deberá sobrescribirla.
- **T3.1-R4** (Evento) Cuando se guarde la ruta, el sistema deberá enviar la dirección de cada parada.

### T3.2 Tabla de programación

- **T3.2-R1** (Ubicuo) La tabla de `/route-schedule` deberá mostrar una columna "Dirección" después de "Servicio", truncada con el texto completo disponible.
- **T3.2-R2** (Estado) Mientras la fila no tenga dirección, la columna deberá mostrar "—".
- **T3.2-R3** (Estado) Mientras la vista sea móvil, la dirección deberá mostrarse como línea secundaria de la tarjeta.

---

## Fase 4 — Verificación

### T4.1 Chequeos automáticos

- **T4.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán terminar sin errores.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T4.2 Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–8 del spec deberán cumplirse.
