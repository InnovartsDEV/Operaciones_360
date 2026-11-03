# Requisitos EARS por tarea — Generación de tarifas del cliente desde la cotización aceptada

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

- **T1-R1** (Ubicuo) La base de datos deberá tener la tabla `cliente_tarifa_generacion` con organización, cliente, solicitud (única), folio, referencias a cotización, contrato y contrato firmado, fechas del contrato, estado, pendientes, origen, actor y fecha de creación.
- **T1-R2** (Ubicuo) La base de datos deberá tener la tabla `cliente_tarifa_version` con generación, organización, cliente, tipo, tarifa de residuo o de vehículo, fila de tarifa del cliente, tipo de residuo, tratamiento, unidad, tipo de vehículo, valor de lista, negociado y acordado, vigencia, datos de reemplazo y fecha de creación.
- **T1-R3** (No deseado) Si una versión no tiene exactamente una tarifa (residuo o vehículo), entonces la base de datos deberá rechazarla.
- **T1-R4** (Evento) Cuando se elimine un documento de la solicitud, el sistema deberá dejar nula la referencia en la generación sin borrarla.
- **T1-R5** (Ubicuo) La migración no deberá alterar tablas ni columnas existentes.

### T2. Shared: tipos y códigos

- **T2-R1** (Ubicuo) `@repo/shared` deberá exportar los códigos `ITEM_SIN_TARIFA`, `TRANSPORTE_SIN_TARIFA`, `TARIFA_RESIDUO_NO_DISPONIBLE`, `TARIFA_VEHICULO_NO_DISPONIBLE`, `SIN_COTIZACION`, `SIN_CONTRATO`, `SIN_CONTRATO_FIRMADO` y `SIN_VIGENCIA_CONTRATO` con su mensaje en español.
- **T2-R2** (Ubicuo) `@repo/shared` deberá exportar los tipos de generación, versión y pendiente.
- **T2-R3** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T3. Validador de dominio

- **T3-R1** (Ubicuo) El validador deberá devolver la lista de pendientes y las tarifas completas de residuo y vehículo a partir de los valores de la solicitud.
- **T3-R2** (No deseado) Si un ítem no tiene tarifa o su valor es nulo o ≤ 0, entonces el validador deberá agregar `ITEM_SIN_TARIFA` con el id del ítem y excluirlo de las tarifas completas.
- **T3-R3** (No deseado) Si la solicitud requiere transporte y no tiene tarifa de vehículo o su valor es nulo o ≤ 0, entonces el validador deberá agregar `TRANSPORTE_SIN_TARIFA`.
- **T3-R4** (Opcional) Donde el modo sea cotización, el validador deberá agregar `TARIFA_RESIDUO_NO_DISPONIBLE` o `TARIFA_VEHICULO_NO_DISPONIBLE` si la tarifa está eliminada, inactiva o vencida.
- **T3-R5** (Opcional) Donde el modo sea aceptación, el validador deberá agregar `SIN_COTIZACION`, `SIN_CONTRATO`, `SIN_CONTRATO_FIRMADO` o `SIN_VIGENCIA_CONTRATO` si falta el documento o las fechas.
- **T3-R6** (Opcional) Donde el modo sea aceptación, el validador no deberá considerar el estado del catálogo de tarifas.
- **T3-R7** (Evento) Cuando varios ítems usen la misma tarifa de residuo, el validador deberá devolver una sola tarifa completa.
- **T3-R8** (Ubicuo) El validador deberá dejar `valorNegociado` nulo cuando el valor acordado sea igual al de lista.

### T4. Validación al cotizar

- **T4-R1** (No deseado) Si al previsualizar o enviar una cotización el validador en modo cotización devuelve pendientes, entonces el sistema deberá responder 422 con `No se puede cotizar: <pendientes separados por "; ">.` sin generar documentos ni cambiar el estado.
- **T4-R2** (Ubicuo) El validador deberá usar los valores negociados enviados en la cotización, no los guardados.
- **T4-R3** (Estado) Mientras la cotización no tenga pendientes, el sistema deberá comportarse igual que antes.

### T5. Puerto y repositorio

- **T5-R1** (Evento) Cuando se guarde una generación, el sistema deberá insertar la cabecera y sus versiones en una sola transacción.
- **T5-R2** (Evento) Cuando se inserte una versión, el sistema deberá cerrar las versiones previas no reemplazadas del mismo cliente, tipo y tarifa cuya vigencia se cruce con la nueva, con `supersededAt`, `supersededById` y `validUntil` = nuevo `validFrom` − 1 día.
- **T5-R3** (Estado) Mientras una versión previa haya terminado antes del nuevo `validFrom`, el sistema no deberá modificarla.
- **T5-R4** (No deseado) Si ya existe una generación para la solicitud, entonces el sistema deberá devolver la existente sin crear registros.

### T6. Servicio e integración en la aceptación

- **T6-R1** (Evento) Cuando el cliente acepte una cotización (cliente verificado o nuevo), el sistema deberá registrar la generación después de `acceptQuote`.
- **T6-R2** (Ubicuo) La generación deberá guardar cliente, solicitud, folio, cotización, contrato y contrato firmado, fechas del contrato, origen `PORTAL_ACEPTACION`, usuario que aceptó y fecha.
- **T6-R3** (Ubicuo) Cada versión deberá tomar los valores de lo pactado en la solicitud, la vigencia del contrato y la unidad, tipo de residuo, tratamiento o tipo de vehículo de la tarifa.
- **T6-R4** (Evento) Cuando una tarifa se acepte a precio de lista, el sistema deberá crear su versión con `valorNegociado` nulo.
- **T6-R5** (Ubicuo) Cada versión deberá referenciar la fila `ClienteTarifaResiduo`/`ClienteTarifaVehiculo` del cliente si existe.
- **T6-R6** (Estado) Mientras haya pendientes, el sistema deberá guardar la generación como `PENDIENTE_REVISION` con sus pendientes y crear versiones solo de las tarifas completas.
- **T6-R7** (Estado) Mientras no haya pendientes, el sistema deberá guardar la generación como `GENERADA`.
- **T6-R8** (No deseado) Si faltan las fechas del contrato, entonces el sistema deberá usar la fecha de aceptación como `validFrom` y dejar `validUntil` nulo.
- **T6-R9** (No deseado) Si el registro falla, entonces el sistema deberá registrar una advertencia en el log y completar la aceptación.
- **T6-R10** (Ubicuo) El sistema no deberá modificar `acceptQuote`, `ClienteTarifaResiduo`, `ClienteTarifaVehiculo` ni la auditoría `clientTariff.negotiatedFromQuote`.

---

## Fase 3 — Web y cierre

### T7. Aviso de transporte sin tarifa en la cotización

- **T7-R1** (Estado) Mientras la solicitud requiera transporte y no tenga tarifa de vehículo, la pantalla de cotización deberá mostrar "Sin tarifa de transporte" y deshabilitar "Previsualizar".

### T8. Documentación y verificación

- **T8-R1** (Ubicuo) `CLAUDE.md` deberá describir las tablas nuevas, la validación al cotizar y el registro al aceptar.
- **T8-R2** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar.

### T9. Revisión manual (usuario)

- **T9-R1** (Ubicuo) Los criterios de aceptación 1–8 del spec deberán verificarse en local.
