# Requisitos EARS por tarea — Reprogramar fecha de servicio de ruta fija

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contrato

### T1.1 Migración de exclusión automática

- **T1.1-R1** (Ubicuo) La tabla `route_exclusions` deberá tener `rescheduled_service_id` nullable con FK a `scheduled_services` y borrado `SET NULL`.
- **T1.1-R2** (Evento) Cuando se aplique la migración, el sistema deberá conservar las exclusiones existentes con `rescheduled_service_id` nulo.
- **T1.1-R3** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift.

### T1.2 Contrato compartido

- **T1.2-R1** (Ubicuo) `ScheduleServiceRow` y el detalle de servicio deberán exponer `rescheduledFrom: string | null` en formato `YYYY-MM-DD`.
- **T1.2-R2** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2.1 Regla "la ruta atiende la parada en la fecha"

- **T2.1-R1** (Evento) Cuando se consulte si una parada se atendería en una fecha, el sistema deberá responder sí solo si la ruta está activa, no eliminada, incluye el día de la semana de la fecha, la fecha está en su vigencia y la parada no tiene exclusión para esa fecha.
- **T2.1-R2** (Ubicuo) La regla deberá coincidir con la usada por `materializeForDate`.

### T2.2 Reprogramación transaccional

- **T2.2-R1** (Evento) Cuando se reprograme un servicio de ruta fija de D1 a D2, el sistema deberá actualizar `serviceDate` de la misma fila, conservando id, número de servicio, ruta, parada y tripulación.
- **T2.2-R2** (Estado) Mientras la ruta atendería la parada en D1 y no exista exclusión en D1, el sistema deberá crear una exclusión en D1 con motivo "Reprogramado al D2" y `rescheduledServiceId` del servicio.
- **T2.2-R3** (Evento) Cuando D2 tenga una exclusión automática de este mismo servicio, el sistema deberá borrarla.
- **T2.2-R4** (Estado) Mientras D2 tenga una exclusión manual, el sistema deberá conservarla.
- **T2.2-R5** (No deseado) Si el servicio dejó de estar en estado editable entre la lectura y la escritura, entonces el sistema deberá abortar sin cambios y responder 409.
- **T2.2-R6** (No deseado) Si la base de datos rechaza la operación por la clave única `(parada, fecha)`, entonces el sistema deberá responder 409 con el mensaje de choque con la ruta y no 500.
- **T2.2-R7** (Ubicuo) Todos los cambios de T2.2 deberán aplicarse en una sola transacción.

### T2.3 Validaciones en `update`

- **T2.3-R1** (Evento) Cuando se edite un servicio de ruta fija enviando `serviceDate`, el sistema deberá aceptar el campo en lugar de responder 400.
- **T2.3-R2** (No deseado) Si la fecha nueva es anterior a hoy (zona Bogotá) o igual a la actual, entonces el sistema deberá responder 400.
- **T2.3-R3** (No deseado) Si existe un servicio de la misma parada en la fecha nueva, o la ruta la atendería ese día, entonces el sistema deberá responder 409 "La ruta ya atiende a este cliente el {fecha}. Exclúyelo primero para mover este servicio." sin cambios.
- **T2.3-R4** (Evento) Cuando la fecha nueva tenga una exclusión automática de este servicio, el sistema no deberá considerarlo choque con la ruta.
- **T2.3-R5** (No deseado) Si el vehículo tiene choque de horario en la fecha nueva, entonces el sistema deberá responder 409 con el mensaje de choque existente.
- **T2.3-R6** (No deseado) Si se envía `clientId` en un servicio de ruta fija, entonces el sistema deberá seguir respondiendo 400.
- **T2.3-R7** (Evento) Cuando cambie la fecha, el sistema deberá enviar la notificación `MODIFICACION` y registrar en auditoría la fecha anterior y la nueva.

### T2.4 `rescheduledFrom` en lectura

- **T2.4-R1** (Evento) Cuando se liste la programación o se lea el detalle, el sistema deberá devolver en `rescheduledFrom` la fecha de la exclusión automática vinculada al servicio, o `null`.
- **T2.4-R2** (Ubicuo) La resolución deberá hacerse en lote, sin una consulta por servicio.

### T2.5 Pruebas

- **T2.5-R1** (Ubicuo) Las pruebas deberán cubrir: día sin ruta, día de ruta, servicio existente en destino, volver al original, movimiento encadenado, fecha pasada, exclusión manual en destino y concurrencia.
- **T2.5-R2** (Evento) Cuando se materialice D1 después de mover el servicio, la prueba deberá comprobar que no se crea un servicio nuevo.
- **T2.5-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

---

## Fase 3 — Frontend

### T3.1 Formulario de edición

- **T3.1-R1** (Estado) Mientras el servicio sea de ruta fija, el campo fecha deberá estar habilitado con mínimo hoy.
- **T3.1-R2** (Evento) Cuando el usuario cambie la fecha de un servicio de ruta fija, el formulario deberá mostrar la nota "El día original quedará excluido de la ruta".
- **T3.1-R3** (No deseado) Si el servidor responde 409, entonces el formulario deberá mostrar el mensaje y permanecer abierto.
- **T3.1-R4** (Estado) Mientras el servicio sea de ruta fija, el campo cliente deberá seguir bloqueado.

### T3.2 Indicador de reprogramación

- **T3.2-R1** (Estado) Mientras `rescheduledFrom` no sea nulo, la fila de la programación deberá mostrar el badge "Reprogramado desde {fecha}".
- **T3.2-R2** (Estado) Mientras `rescheduledFrom` no sea nulo, el detalle del servicio deberá indicar la fecha original.

---

## Fase 4 — Verificación

### T4.1 Chequeos automáticos

- **T4.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán terminar sin errores.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T4.2 Revisión manual

- Movida a T6.2, después de la mitigación.

---

## Fase 5 — Mitigación de hallazgos

### T5.1 Lock por parada en materialización y reprogramación (hallazgo 3)

- **T5.1-R1** (Ubicuo) El sistema deberá tener un único helper que tome `pg_advisory_xact_lock` con la clave derivada del id de la parada, usado por toda operación que cree o borre servicios o exclusiones de una parada de ruta fija.
- **T5.1-R2** (Evento) Cuando la materialización vaya a crear el servicio de una parada en una fecha, el sistema deberá tomar el lock de la parada y volver a verificar la exclusión `(parada, fecha)` dentro de la misma transacción antes de crear.
- **T5.1-R3** (No deseado) Si la exclusión `(parada, fecha)` existe después de tomar el lock, entonces el sistema no deberá crear el servicio y `materializeForDate` deberá continuar con la siguiente parada sin error.
- **T5.1-R4** (Evento) Cuando se reprograme un servicio de ruta fija, el sistema deberá tomar el lock de su parada como primera operación de la transacción.
- **T5.1-R5** (Estado) Mientras ya exista el servicio `(parada, fecha)`, el `upsert` de materialización deberá devolverlo sin modificarlo.
- **T5.1-R6** (Ubicuo) El prefiltro `findExcludedStopIds` deberá conservarse.

### T5.2 Exclusión transaccional (hallazgos 1, 3, 5)

- **T5.2-R1** (Ubicuo) La exclusión de un servicio de ruta fija deberá ejecutarse en una sola transacción de repositorio (el lock de la parada se agrega con T5.1).
- **T5.2-R2** (No deseado) Si el servicio `(parada, fecha)` está en estado completado o tiene un resultado guardado, entonces el sistema deberá responder 409 "No se puede excluir un servicio que ya tiene la recolección registrada." sin cambios.
- **T5.2-R3** (Estado) Mientras ya exista una exclusión `(parada, fecha)` y exista el servicio `(parada, fecha)`, el sistema deberá borrar el servicio, conservar la exclusión sin modificarla y devolverla.
- **T5.2-R4** (No deseado) Si ya existe la exclusión `(parada, fecha)` y no existe servicio, entonces el sistema deberá responder 409 "Este servicio ya está excluido para esa fecha.".
- **T5.2-R5** (Evento) Cuando no exista exclusión, el sistema deberá crear la exclusión con el motivo enviado y borrar el servicio `(parada, fecha)`.
- **T5.2-R6** (Ubicuo) Las validaciones de parada y organización de `excludeService` deberán conservarse.

### T5.3 Bloqueo optimista y resultado en la reprogramación (hallazgos 4, 5)

- **T5.3-R1** (Evento) Cuando se reprograme un servicio, el sistema deberá verificar, después del lock y antes de tocar exclusiones, que el servicio sigue en la fecha origen y en estado `PROGRAMADO`/`CONFIRMADO`.
- **T5.3-R2** (No deseado) Si el servicio ya no está en la fecha origen, entonces el sistema deberá abortar sin cambios y responder 409 "El servicio cambió mientras lo editabas. Recarga e intenta de nuevo.".
- **T5.3-R3** (No deseado) Si el servicio tiene un resultado guardado, entonces el sistema deberá abortar sin cambios y responder 409 "No se puede mover un servicio que ya tiene la recolección registrada.".
- **T5.3-R4** (Estado) Mientras el estado no sea editable, el sistema deberá seguir respondiendo 409 "Solo se pueden editar servicios programados o confirmados.".
- **T5.3-R5** (Evento) Cuando dos reprogramaciones del mismo servicio se ejecuten a la vez, el sistema deberá aplicar solo una y la otra deberá recibir el 409 de T5.3-R2, sin dejar exclusiones automáticas de la operación rechazada.

### T5.4 Vuelta al día original (hallazgo 2)

- **T5.4-R1** (Ubicuo) `rescheduledFrom` deberá ser la fecha de la exclusión automática más antigua vinculada al servicio.
- **T5.4-R2** (Evento) Cuando se mueva un servicio a la fecha de su exclusión automática más antigua, el sistema deberá borrar esa exclusión y poner `rescheduledServiceId = null` en las demás exclusiones automáticas del servicio, conservando fecha y motivo.
- **T5.4-R3** (Evento) Cuando se mueva un servicio a una fecha con una exclusión automática suya que no sea la más antigua, el sistema deberá borrar solo esa exclusión.
- **T5.4-R4** (Estado) Mientras un servicio no tenga exclusiones automáticas vinculadas, `rescheduledFrom` deberá ser `null`.

### T5.5 Mensaje de choque por parada (hallazgo 7)

- **T5.5-R1** (No deseado) Si la ruta ya tiene programada la parada en la fecha nueva, entonces el sistema deberá responder 409 "La ruta ya tiene programada esta parada el {dd/mm/aaaa}. Exclúyela primero para mover este servicio.".
- **T5.5-R2** (Ubicuo) El mensaje anterior "La ruta ya atiende a este cliente…" no deberá quedar en el código ni en las pruebas.

### T5.6 Pruebas de la mitigación (hallazgos 10, 15)

- **T5.6-R1** (Ubicuo) Las pruebas deberán cubrir: exclusión creada entre el prefiltro y el `upsert` (no crea), exclusión con exclusión manual existente y servicio, exclusión ya existente sin servicio, exclusión con resultado, movimiento con resultado, movimiento con fecha origen obsoleta, vuelta al original tras cadena (desvincula) y el mensaje de choque nuevo.
- **T5.6-R2** (Evento) Cuando un servicio `PROGRAMADO` de una fecha pasada se mueva a hoy, la prueba deberá comprobar que se acepta, que se crea la exclusión en la fecha pasada y que la materialización de esa fecha no crea servicio.
- **T5.6-R3** (Evento) Cuando la ruta pase a atender el día al que se movió un servicio y se materialice ese día, la prueba deberá comprobar que no se crea otro servicio y que el movido no cambia.
- **T5.6-R4** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T5.7 Mensajes de negocio visibles (QA 2)

- **T5.7-R1** (Ubicuo) Los mensajes de negocio de editar, reprogramar y excluir servicios deberán definirse una sola vez en `@repo/shared` y la API deberá usar esas constantes.
- **T5.7-R2** (Evento) Cuando la API responda 400 o 409 con uno de esos mensajes, `translateApiMessage` deberá devolver el mensaje en lugar del genérico.
- **T5.7-R3** (Ubicuo) Los mensajes con datos variables (fecha, etiqueta, hora) deberán reconocerse por un patrón de prefijo y mostrarse completos.
- **T5.7-R4** (Ubicuo) La lista deberá cubrir: fecha pasada, fecha igual a la actual, servicio sin parada, choque con la parada, servicio cambiado, servicio con recolección al mover y al excluir, ya excluido, choque de horario del vehículo, estado no editable, cliente no editable en ruta fija y fecha inválida.
- **T5.7-R5** (No deseado) Si llega un mensaje que no está en la lista, entonces el sistema deberá seguir mostrando el genérico según el estado.

### T5.8 Fecha de calendario estricta (QA 3)

- **T5.8-R1** (No deseado) Si `serviceDate` al crear o editar un servicio no tiene formato `AAAA-MM-DD` o no existe en el calendario, entonces el sistema deberá responder 400 sin cambios.
- **T5.8-R2** (No deseado) Si `parseDateOnly` recibe una fecha que no coincide consigo misma tras convertirla (p. ej. `2026-11-31`), entonces deberá lanzar 400 "La fecha no es válida.".
- **T5.8-R3** (Estado) Mientras la fecha sea válida, `parseDateOnly` deberá devolver la misma medianoche UTC que hoy, sin cambiar a los demás usos.
- **T5.8-R4** (Ubicuo) Deberá haber prueba unitaria para `2026-11-31`, `2026-02-29`, `2028-02-29` y un texto no fecha.

### T5.9 Reintento solo de errores transitorios (QA 4)

- **T5.9-R1** (Ubicuo) Las mutaciones de programación (excluir, cancelar, reasignar, prioridad, activar ruta) deberán usar una sola función de reintento.
- **T5.9-R2** (No deseado) Si la mutación falla con un `ApiError` 4xx, entonces el sistema no deberá reintentarla y deberá revertir el cambio optimista de inmediato.
- **T5.9-R3** (Evento) Cuando la mutación falle sin conexión o con 5xx, el sistema deberá reintentarla hasta 3 veces.

### T5.10 Error visible en el formulario de edición (QA 6)

- **T5.10-R1** (Evento) Cuando falle el guardado del formulario de edición, el error deberá mostrarse justo encima de los botones del pie.
- **T5.10-R2** (Ubicuo) El contenedor del error deberá tener `role="alert"`.

---

## Fase 6 — Verificación

### T6.1 Chequeos automáticos

- **T6.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T6.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán terminar sin errores.
- **T6.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T6.2 Revisión manual

- **T6.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–21 del spec y los 6 escenarios de QA deberán cumplirse.

---

## Fase 7 — Bugs QA 2026-10-19

### T7.1 Choque de horario contra servicios de ruta fija (QA 7)

- **T7.1-R1** (Ubicuo) El choque de horario del vehículo deberá considerar todos los servicios del vehículo en la fecha con `pickupTime`, sin importar si son puntuales o de ruta fija.
- **T7.1-R2** (Estado) Mientras se edite un servicio, el choque deberá excluir el propio servicio; mientras se programe una solicitud, deberá excluir los servicios de esa misma solicitud.
- **T7.1-R3** (No deseado) Si un servicio de ruta fija del mismo vehículo tiene la misma `pickupTime` en la fecha, entonces crear, editar o reprogramar deberá responder 409 sin guardar.
- **T7.1-R4** (Ubicuo) `checkAvailability` deberá reportar `timeConflict` con la misma regla.

### T7.2 Número de servicio en el mensaje de choque (QA 8)

- **T7.2-R1** (Ubicuo) El mensaje de choque de horario deberá nombrar el `serviceNumber` del servicio en conflicto.
- **T7.2-R2** (No deseado) Si el servicio en conflicto no tiene `serviceNumber`, entonces el mensaje deberá usar su etiqueta y nunca su id.

### T7.3 Fecha inválida y regla de choque documentada (QA 9-10)

- **T7.3-R1** (No deseado) Si `serviceDate` llega con un valor que no es texto, entonces la validación deberá responder 400 con el issue "serviceDate: La fecha no es válida.".
- **T7.3-R2** (Ubicuo) El formato `campo: mensaje` del pipe global de validación no deberá cambiar.
- **T7.3-R3** (Ubicuo) El choque de horario deberá seguir siendo por misma hora exacta y `durationMinutes` no deberá aceptarse en crear/editar servicio.

### T7.4 Exclusión sobre exclusión automática (QA 11)

- **T7.4-R1** (Evento) Cuando se excluya un servicio en un día cuya exclusión tiene `rescheduledServiceId`, el sistema deberá poner `rescheduledServiceId = null` en esa exclusión y borrar el servicio.
- **T7.4-R2** (Estado) Mientras se indique un motivo, la exclusión convertida deberá tomar ese motivo; si no se indica, deberá conservar el actual.
- **T7.4-R3** (Evento) Cuando el servicio que era dueño de esa exclusión se mueva a ese día, el sistema deberá permitirlo y conservar la exclusión.

### T7.5 Choque con otro servicio de la parada (QA 12)

- **T7.5-R1** (No deseado) Si en la fecha nueva ya hay otro servicio de la misma parada, entonces el sistema deberá responder 409 "Ya hay otro servicio de esta parada el {dd/mm/aaaa} ({serviceNumber}). Muévelo o exclúyelo primero.".
- **T7.5-R2** (No deseado) Si la fecha nueva es un día que la ruta materializaría sin exclusión, entonces el sistema deberá responder 409 con el mensaje de M5.
- **T7.5-R3** (Ubicuo) El mensaje nuevo deberá estar en `@repo/shared` y pasar por `SAFE_MESSAGE_PATTERNS`.

### T7.6 `rescheduledFrom` en la vista semanal (QA 13)

- **T7.6-R1** (Ubicuo) Cada servicio de `GET /route-schedule/week` y `GET /route-schedule` deberá incluir `rescheduledFrom` (`AAAA-MM-DD` o `null`).
- **T7.6-R2** (Ubicuo) `rescheduledFrom` deberá calcularse con una sola consulta por respuesta.

### T7.7 Pruebas

- **T7.7-R1** (Ubicuo) Deberá haber pruebas unitarias para T7.1–T7.6 y `pnpm --filter api test` deberá pasar.

---

## Fase 8 — Verificación

### T8.1 Chequeos automáticos

- **T8.1-R1** (Ubicuo) `pnpm check-types`, lint web/api y `pnpm --filter api test` deberán terminar sin errores nuevos.

### T8.2 Revisión manual

- **T8.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios 1–26 y los escenarios QA 7–13 deberán cumplirse.
