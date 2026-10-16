# Requisitos EARS por tarea — Validación del residuo contra el cliente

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

### T1.1 Atributo `ordinario`

- **T1.1-R1** (Evento) Cuando se aplique la migración, el tipo de sistema `TIPO_RESIDUO` deberá tener la definición `ordinario` (BOOLEAN, opcional, etiqueta "Residuo ordinario").
- **T1.1-R2** (Evento) Cuando se aplique la migración, el sistema deberá eliminar la definición `tipo_residuo` y la clave `tipo_residuo` del JSON `attributes` de todos los parámetros de ese tipo.
- **T1.1-R3** (Evento) Cuando se aplique la migración, el sistema deberá conservar `codigo_respel` y `peligroso` sin cambios.
- **T1.1-R4** (Ubicuo) `seed.ts` y `seed-data/tipo-residuo.ts` no deberán contener `tipo_residuo` y deberán definir `ordinario`.
- **T1.1-R5** (Evento) Cuando se ejecute el seed sobre una base ya migrada, el sistema no deberá volver a crear `tipo_residuo`.

### T1.2 Tablas y columnas

- **T1.2-R1** (Ubicuo) La base de datos deberá tener `fixed_route_stop_waste_types` con unicidad por `(fixed_route_stop_id, waste_type_id)`.
- **T1.2-R2** (Ubicuo) `disposal_trip_entries` deberá tener `tariff_id` nullable.
- **T1.2-R3** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift.

### T1.3 Contrato compartido

- **T1.3-R1** (Ubicuo) `@repo/shared` deberá exportar `ORDINARY_PARAMETER_ATTRIBUTE` e `isOrdinaryWasteType(attributes)`, que devuelva `true` solo si el atributo es `true`.
- **T1.3-R2** (Ubicuo) `@repo/shared` deberá exportar el tipo `ClientWasteOption` con residuo (id, código, nombre, peligroso, ordinario), tarifa (id, nombre, valor) y tratamientos.
- **T1.3-R3** (Ubicuo) `fixedRouteStopSchema` deberá exigir `wasteTypeIds` con mínimo uno y sin duplicados.
- **T1.3-R4** (Ubicuo) La entrada de pesaje deberá aceptar `tariffId` y el detalle de viaje deberá exponer `wasteOptions` por servicio.
- **T1.3-R5** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API: catálogo y validador

### T2.1 Catálogo de residuos habilitados

- **T2.1-R1** (Evento) Cuando se consulte el catálogo de un cliente en una fecha, el sistema deberá devolver una opción por cada `ClientTariff` vigente cuya `Tariff` esté `ACTIVA`, no eliminada, no vencida y con residuo.
- **T2.1-R2** (Ubicuo) El valor de la opción deberá ser `negotiatedValue` si existe, si no `Tariff.value`.
- **T2.1-R3** (Estado) Mientras la tarifa tenga tratamiento, la opción deberá incluir solo ese tratamiento si está vinculado al residuo.
- **T2.1-R4** (Estado) Mientras la tarifa no tenga tratamiento, la opción deberá incluir todos los tratamientos vinculados al residuo con su celda (o `null`).
- **T2.1-R5** (Estado) Mientras el cliente tenga `domiciliary = false`, el catálogo deberá excluir los residuos con `ordinario = true`.
- **T2.1-R6** (Estado) Mientras el servicio provenga de una solicitud de residuos, el catálogo deberá construirse con los ítems de la solicitud, aplicando el filtro de T2.1-R5.
- **T2.1-R7** (No deseado) Si el cliente no existe en la organización o no tiene tarifas vigentes, entonces el catálogo deberá ser una lista vacía.
- **T2.1-R8** (Ubicuo) `CLIENT_WASTE_TYPES_PORT` y su adaptador deberán retirarse sin dejar consumidores.

### T2.2 Validador `WasteEligibility`

- **T2.2-R1** (No deseado) Si un residuo no está en el catálogo, entonces el validador deberá producir el mensaje de residuo no habilitado con código, nombre y cliente.
- **T2.2-R2** (No deseado) Si un residuo es ordinario y el cliente no es domiciliario, entonces el validador deberá producir el mensaje de ordinario, con prioridad sobre el de no habilitado.
- **T2.2-R3** (No deseado) Si se valida un tratamiento que no está en la opción elegida, entonces el validador deberá producir el mensaje de tratamiento no permitido.
- **T2.2-R4** (Ubicuo) Los consumidores deberán responder 400 con el mensaje del validador.

### T2.3 Endpoints de consulta

- **T2.3-R1** (Evento) Cuando se consulte `GET /api/scheduled-services/client-waste-catalog`, el sistema deberá devolver el catálogo, org-scoped, con el permiso de crear servicio puntual.
- **T2.3-R2** (Evento) Cuando un conductor consulte `GET /api/driver-portal/services/:id/waste-options` de un servicio propio, el sistema deberá devolver el catálogo del servicio.
- **T2.3-R3** (No deseado) Si el servicio no pertenece al conductor, entonces el sistema deberá responder 404.
- **T2.3-R4** (Evento) Cuando se consulte `GET /api/weighing/client-waste-options`, el sistema deberá devolver el catálogo con el permiso de báscula.

---

## Fase 3 — API: puntos de validación

### T3.1 Rutas fijas

- **T3.1-R1** (No deseado) Si al crear o editar una ruta una parada no tiene residuos, entonces el sistema deberá responder 400.
- **T3.1-R2** (No deseado) Si un residuo de parada no está habilitado para su cliente en `max(hoy, startDate)`, entonces el sistema deberá responder 400 con el mensaje del validador.
- **T3.1-R3** (Evento) Cuando se materialice un servicio nuevo de ruta fija, el sistema deberá copiar los residuos de la parada a sus residuos planeados.
- **T3.1-R4** (Estado) Mientras el servicio ya exista, la materialización no deberá modificar sus residuos.
- **T3.1-R5** (No deseado) Si se envían `wasteTypeIds` al editar un servicio de ruta fija, entonces el sistema deberá responder 400 "Los residuos de ruta fija se configuran en la ruta".
- **T3.1-R6** (Evento) Cuando se lea una ruta con paradas antiguas sin residuos, el sistema deberá devolverlas sin error.

### T3.2 Servicio puntual

- **T3.2-R1** (Evento) Cuando se cree o edite un puntual nativo, el sistema deberá validar cada residuo con `WasteEligibility` sobre el catálogo del cliente y la fecha.
- **T3.2-R2** (No deseado) Si el cliente no es domiciliario y se envía un residuo ordinario, entonces el sistema deberá responder 400 con el mensaje de ordinario.

### T3.3 Registro del conductor y resultado

- **T3.3-R1** (Evento) Cuando el conductor registre la recolección, el sistema deberá validar cada descarga contra el catálogo del servicio.
- **T3.3-R2** (Evento) Cuando la administración registre o edite el resultado, el sistema deberá aplicar la misma validación.
- **T3.3-R3** (Estado) Mientras el servicio no tenga cliente, el sistema no deberá validar contra cliente.
- **T3.3-R4** (No deseado) Si una descarga no es válida, entonces el sistema deberá responder 400 sin guardar el registro ni las evidencias.

### T3.4 Báscula

- **T3.4-R1** (Evento) Cuando se registre el pesaje lleno, el sistema deberá validar cada entrada contra el catálogo del cliente de la entrada en la fecha del servicio.
- **T3.4-R2** (No deseado) Si el tratamiento no está entre los de la opción o la tarifa no corresponde al residuo, entonces el sistema deberá responder 400.
- **T3.4-R3** (Evento) Cuando la entrada sea válida, el sistema deberá guardar `tariffId`.
- **T3.4-R4** (Evento) Cuando se consulte el detalle de un viaje, cada servicio deberá incluir `wasteOptions`.
- **T3.4-R5** (Ubicuo) El Excel de báscula deberá incluir la columna `tarifa` al final, vacía en históricos.

### T3.5 Pruebas

- **T3.5-R1** (Ubicuo) Las pruebas deberán cubrir el adaptador, el validador y cada punto de validación con casos válidos, no habilitados y ordinarios.
- **T3.5-R2** (Ubicuo) `pnpm --filter api test` deberá pasar.

---

## Fase 4 — Frontend

### T4.1 Selector de opción de residuo

- **T4.1-R1** (Ubicuo) El selector deberá mostrar por opción código, nombre, badge RESPEL u Ordinario cuando aplique, nombre de tarifa y valor.
- **T4.1-R2** (Ubicuo) El selector deberá permitir buscar por código o nombre.
- **T4.1-R3** (Estado) Mientras el catálogo esté vacío, el selector deberá mostrar "El cliente no tiene residuos habilitados (tarifas vigentes). Configura sus tarifas.".

### T4.2 Ruta fija

- **T4.2-R1** (Ubicuo) Cada parada deberá tener selección múltiple de residuos del catálogo de su cliente.
- **T4.2-R2** (Estado) Mientras alguna parada no tenga residuos, el botón guardar deberá estar deshabilitado.

### T4.3 Servicio puntual

- **T4.3-R1** (Ubicuo) `ScheduledServiceForm` y `ScheduledServiceEditForm` deberán usar el selector con el catálogo nuevo.
- **T4.3-R2** (Estado) Mientras el servicio sea de ruta fija, los residuos deberán mostrarse bloqueados con la nota "Se configuran en la ruta".

### T4.4 Registro del conductor y resultado

- **T4.4-R1** (Ubicuo) `CollectionRecordDialog` y `ScheduledServiceResultForm` deberán ofrecer solo residuos del catálogo del servicio.
- **T4.4-R2** (Evento) Cuando se abra el registro, las filas deberán precargarse con los residuos planeados.

### T4.5 Báscula

- **T4.5-R1** (Ubicuo) `WeighingEntryForm` deberá pedir primero la opción habilitada y luego el tratamiento entre los de la opción.
- **T4.5-R2** (Estado) Mientras la opción tenga un solo tratamiento, este deberá quedar preseleccionado.
- **T4.5-R3** (Estado) Mientras un residuo declarado por el conductor no esté habilitado, la fila deberá mostrar el mensaje y el formulario no deberá permitir enviar.

---

## Fase 5 — Verificación

### T5.1 Chequeos automáticos

- **T5.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T5.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán terminar sin errores.
- **T5.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T5.2 Revisión manual

- **T5.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–10 del spec deberán cumplirse.
