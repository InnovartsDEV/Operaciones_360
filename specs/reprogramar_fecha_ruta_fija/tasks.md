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

- **T4.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–10 del spec deberán cumplirse.
