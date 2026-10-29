# Requisitos EARS por tarea — Validación del residuo contra el cliente

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …

---

## Fase 1 — Datos y contrato compartido

### T1.1 Migración del atributo `ordinario`

- **T1.1-R1** (Evento) Cuando se aplique la migración, el tipo `TIPO_RESIDUO` deberá tener el atributo BOOLEAN opcional `ordinario` con etiqueta "Residuo ordinario" y orden `codigo_respel` (0), `peligroso` (1), `ordinario` (2).
- **T1.1-R2** (Evento) Cuando se aplique la migración, el sistema deberá borrar la definición `tipo_residuo` y la clave `tipo_residuo` del JSON `attributes` de los parámetros de ese tipo.
- **T1.1-R3** (Estado) Mientras un parámetro de `TIPO_RESIDUO` tenga `tipo_residuo` con valor, la migración deberá copiar ese texto a `description` (en una línea nueva si ya había descripción) antes de borrar la clave.
- **T1.1-R4** (Ubicuo) `seed.ts` y `seed-data/tipo-residuo.ts` no deberán contener `tipo_residuo`, deberán sembrar `ordinario: false` y la descripción de los 8 residuos RCD.

### T1.2 Contrato compartido

- **T1.2-R1** (Ubicuo) `@repo/shared` deberá exportar `ORDINARY_PARAMETER_ATTRIBUTE` e `isOrdinaryWasteType(attributes)`.
- **T1.2-R2** (Ubicuo) El tipo de residuo habilitado deberá tener `id`, `code`, `name`, `hazardous` y `ordinary`.
- **T1.2-R3** (Ubicuo) Los mensajes de no habilitado y ordinario deberán ser constantes en `@repo/shared` y pasar por `SAFE_MESSAGE_PATTERNS`.

---

## Fase 2 — API

### T2.1 Catálogo filtrado por tarifa y ordinario

- **T2.1-R1** (Ubicuo) El catálogo deberá devolver los residuos de las tarifas vigentes del cliente en la fecha, sin duplicados, con código y clasificación.
- **T2.1-R2** (Estado) Mientras el cliente tenga `domiciliary = false`, el catálogo deberá excluir los residuos con `ordinario = true`.
- **T2.1-R3** (No deseado) Si el cliente no existe o no tiene tarifas vigentes, entonces el catálogo deberá devolver una lista vacía.

### T2.2 Servicio puntual

- **T2.2-R1** (No deseado) Si se crea o edita un servicio puntual con un residuo ordinario y el cliente no es domiciliario, entonces el sistema deberá responder 400 con el mensaje de ordinario.
- **T2.2-R2** (No deseado) Si el residuo no está en las tarifas vigentes del cliente, entonces el sistema deberá responder 400 con el mensaje de no habilitado.

### T2.3 Registro del conductor y resultado

- **T2.3-R1** (No deseado) Si una descarga de `recordCollection` o `recordResult` usa un residuo fuera del catálogo del cliente del servicio en la fecha del servicio, entonces el sistema deberá responder 400 con el mensaje correspondiente (ordinario o no habilitado).
- **T2.3-R2** (Estado) Mientras el servicio no tenga cliente, el sistema deberá validar solo que el residuo exista en la organización.
- **T2.3-R3** (Evento) Cuando el conductor dueño del servicio consulte `GET /api/driver-portal/services/:id/waste-types`, el sistema deberá devolver el catálogo del cliente del servicio.

### T2.4 Báscula

- **T2.4-R1** (No deseado) Si una entrada de `registerEntry` usa un residuo fuera del catálogo del cliente de la entrada, entonces el sistema deberá responder 400 con el mensaje correspondiente sin registrar el pesaje.
- **T2.4-R2** (Ubicuo) El detalle de viaje deberá incluir, por servicio, los residuos habilitados de su cliente.
- **T2.4-R3** (Evento) Cuando se consulte `GET /api/weighing/client-waste-types?clientId&serviceDate`, el sistema deberá devolver el catálogo de ese cliente.
- **T2.4-R4** (Ubicuo) Se deberá conservar la validación tratamiento ↔ residuo ↔ celda.

---

## Fase 3 — Frontend

### T3.1 Tabla de tipos de residuo

- **T3.1-R1** (Estado) Mientras se listen parámetros del tipo `TIPO_RESIDUO`, la tabla deberá mostrar Código, Nombre, Código RESPEL, Clasificación, Estado y Acciones.
- **T3.1-R2** (Ubicuo) La columna Clasificación deberá mostrar badges "RESPEL" y/o "Ordinario", o "—" si no tiene ninguno.
- **T3.1-R3** (Ubicuo) Los demás tipos de parámetro deberán conservar la tabla genérica.

### T3.2 Selector en servicio puntual

- **T3.2-R1** (Ubicuo) El selector de residuo deberá mostrar código, nombre y badges RESPEL/Ordinario.
- **T3.2-R2** (Ubicuo) `ScheduledServiceForm` y `ScheduledServiceEditForm` deberán usar ese selector con el catálogo del cliente.

### T3.3 Registro del conductor y resultado

- **T3.3-R1** (Ubicuo) `CollectionRecordDialog` y `ScheduledServiceResultForm` deberán ofrecer solo residuos del catálogo del servicio.

### T3.4 Báscula

- **T3.4-R1** (Ubicuo) `WeighingEntryForm` deberá ofrecer solo residuos habilitados del cliente de la entrada y, para cada residuo, solo sus tratamientos vinculados.
- **T3.4-R2** (Estado) Mientras el cliente no tenga residuos habilitados, el formulario deberá mostrar "El cliente no tiene residuos habilitados (tarifas vigentes). Configura sus tarifas." y bloquear el registro.

---

## Fase 4 — Ajustes de QA (2026-10-19)

### T4.1 Tarifa general

- **T4.1-R1** (Estado) Mientras el cliente tenga una tarifa vigente sin `wasteTypeId`, el catálogo deberá incluir todos los residuos activos de la organización del tipo `TIPO_RESIDUO`, sin duplicados.
- **T4.1-R2** (Estado) Mientras el cliente no sea domiciliario, el catálogo de tarifa general deberá excluir los residuos ordinarios.

### T4.2 Peligroso

- **T4.2-R1** (Evento) Cuando se aplique la migración, todo residuo de sistema con `codigo_respel` no vacío deberá tener `peligroso = true`.
- **T4.2-R2** (Ubicuo) `seed-data/tipo-residuo.ts` deberá sembrar `peligroso: true` en los residuos con código RESPEL.

### T4.3 Fechas de consulta

- **T4.3-R1** (No deseado) Si `serviceDate` de los endpoints de consulta de residuos o `date` de disponibilidad no es una fecha de calendario existente, entonces el sistema deberá responder 400 con "La fecha no es válida.".

---

## Fase 5 — Verificación

### T5.1 Chequeos automáticos

- **T5.1-R1** (Ubicuo) `pnpm check-types`, lint web/api y `pnpm --filter api test` deberán terminar sin errores nuevos.

### T5.2 Revisión manual

- **T5.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–12 del spec deberán cumplirse.
