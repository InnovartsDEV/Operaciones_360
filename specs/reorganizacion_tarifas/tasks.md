# Requisitos EARS por tarea — Reorganización de tarifas

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos compartidos

### T1.1 Prisma

- **T1.1-R1** (Ubicuo) El esquema deberá declarar `TarifaResiduo` (`tarifa_residuo`) con `wasteTypeId`, `tratamientoId` y `measurementUnitId` obligatorios.
- **T1.1-R2** (Ubicuo) El esquema deberá declarar `TarifaVehiculo` (`tarifa_vehiculo`) con `vehicleTypeId` obligatorio.
- **T1.1-R3** (Ubicuo) El esquema deberá declarar `ClienteTarifaResiduo` y `ClienteTarifaVehiculo` con `negotiatedValue`, `validFrom` y `validUntil` opcionales y unicidad `(clientId, tarifaId)`.
- **T1.1-R4** (Ubicuo) `WasteRequestItem` deberá tener `tarifaResiduoId` (FK `SetNull`) y `lineValue`; `WasteRequest` deberá tener `tarifaVehiculoId` (FK `SetNull`), `vehicleTariffValue` y `transportValue`.
- **T1.1-R5** (Ubicuo) La base deberá tener unicidad parcial `tarifa_residuo (organization_id, waste_type_id, tratamiento_id, measurement_unit_id)`, `tarifa_vehiculo (organization_id, vehicle_type_id)` y `name` por organización en ambas, excluyendo `deleted_at` no nulo.

### T1.2 Migración de datos

- **T1.2-R1** (Evento) Cuando se aplique la migración, el sistema deberá copiar a `tarifa_residuo`, con el mismo id, cada tarifa con residuo y tratamiento cuyo residuo tenga unidad por defecto.
- **T1.2-R2** (Evento) Cuando se aplique la migración, el sistema deberá copiar a `tarifa_vehiculo`, con el mismo id, cada tarifa con tipo de vehículo y sin residuo ni tratamiento.
- **T1.2-R3** (Evento) Cuando una tarifa tenga vehículo y también residuo y tratamiento, el sistema deberá migrarla solo a `tarifa_residuo` y registrar el motivo "vehículo descartado" en `tarifa_migracion_pendiente`.
- **T1.2-R4** (No deseado) Si una tarifa no encaja en ningún tipo, o su residuo no tiene unidad por defecto, entonces el sistema deberá registrarla en `tarifa_migracion_pendiente` con id, nombre y motivo, sin migrarla.
- **T1.2-R5** (Evento) Cuando se migre una tarifa, el sistema deberá copiar sus `client_tariffs` a la tabla cliente correspondiente.
- **T1.2-R6** (Evento) Cuando se aplique la migración, el sistema deberá poblar `waste_request_items.tarifa_residuo_id` con `tariff_id` si esa tarifa migró a `tarifa_residuo`, sin modificar `tariff_value`.
- **T1.2-R7** (Ubicuo) La migración no deberá eliminar `tariffs` ni `client_tariffs`.

### T1.3 Shared

- **T1.3-R1** (Ubicuo) `@repo/shared` deberá exportar las entidades y los schemas Zod de ambos tipos de tarifa y de sus asociaciones con cliente.
- **T1.3-R2** (Ubicuo) `createTarifaResiduoSchema` deberá exigir `wasteTypeId`, `tratamientoId`, `measurementUnitId` y `value > 0`; `createTarifaVehiculoSchema` deberá exigir `vehicleTypeId` y `value > 0`.
- **T1.3-R3** (Ubicuo) Las entidades de solicitud deberán exponer `lineValue`, `tarifaResiduoId`, `tarifaVehiculoId`, `vehicleTariffValue` y `transportValue`.
- **T1.3-R4** (Ubicuo) `@repo/shared` deberá compilar sin errores.

## Fase 2 — Backend

### T2.1 Módulo de tarifas

- **T2.1-R1** (Ubicuo) El sistema deberá exponer CRUD + estado para `/api/tarifas-residuo` y `/api/tarifas-vehiculo`, y asignar/listar/quitar en `/api/clients/:id/tarifas-residuo` y `/api/clients/:id/tarifas-vehiculo`, con los permisos `tariff:*` y auditoría.
- **T2.1-R2** (No deseado) Si el par residuo–tratamiento no existe en `tratamiento_tipo_residuo`, entonces el sistema deberá responder 400.
- **T2.1-R3** (No deseado) Si la unidad no es `UNIDAD_MEDIDA` o el tipo de vehículo no es `TIPO_VEHICULO` de la organización, entonces el sistema deberá responder 400.
- **T2.1-R4** (No deseado) Si ya existe una tarifa no eliminada con el mismo nombre, la misma combinación residuo+tratamiento+unidad o el mismo tipo de vehículo, entonces el sistema deberá responder 409.
- **T2.1-R5** (Evento) Cuando se pidan tarifas de residuo seleccionables para un cliente y un par residuo–tratamiento, el sistema deberá devolver sus asociaciones vigentes con valor efectivo y, si no hay ninguna, las tarifas de catálogo activas del par.
- **T2.1-R6** (Evento) Cuando se pidan tarifas de vehículo seleccionables para un cliente y un tipo de vehículo, el sistema deberá aplicar la misma regla que T2.1-R5.
- **T2.1-R7** (Estado) Mientras una tarifa esté `INACTIVA`, `VENCIDA`, vencida por `expiresAt` o eliminada, el sistema no deberá devolverla como seleccionable.
- **T2.1-R8** (Ubicuo) La respuesta de una tarifa de residuo deberá incluir la celda de disposición derivada del par residuo–tratamiento.

### T2.2 Cálculo de solicitud

- **T2.2-R1** (Evento) Cuando se cree o edite una solicitud, el sistema deberá calcular `lineValue = cantidad convertida a la unidad de la tarifa × valor efectivo` por ítem con tarifa de residuo.
- **T2.2-R2** (No deseado) Si la unidad del ítem no se puede convertir a la de la tarifa (falta `factor_conversion`), entonces el sistema deberá responder 400 con un mensaje claro.
- **T2.2-R3** (Opcional) Donde la solicitud requiera transporte y tenga tarifa de vehículo, el sistema deberá calcular `transportValue = viajes × valor efectivo`.
- **T2.2-R4** (Ubicuo) `tariffValue` de la solicitud deberá ser `Σ lineValue + transportValue`, tratando las partes ausentes como 0, y `null` si ambas son ausentes.
- **T2.2-R5** (No deseado) Si la tarifa de residuo de un ítem no corresponde a su residuo y tratamiento, o la de vehículo no corresponde al tipo de vehículo, entonces el sistema deberá responder 400.
- **T2.2-R6** (Ubicuo) El sistema deberá guardar los valores efectivos como snapshot, sin recalcular solicitudes existentes.

### T2.3 Residuos permitidos

- **T2.3-R1** (Ubicuo) `ClientWasteTypesAdapter.findAllowedWasteTypes` deberá devolver solo los residuos de las `cliente_tarifa_residuo` vigentes del cliente cuya tarifa esté activa a la fecha del servicio.
- **T2.3-R2** (Ubicuo) El sistema no deberá tratar ninguna tarifa como comodín de todos los residuos.

### T2.4 Cotización, portal y AI

- **T2.4-R1** (Ubicuo) El correo y el portal de cotización deberán mostrar disposición (por ítem), transporte y total por separado.
- **T2.4-R2** (Ubicuo) Las AI tools de tarifas deberán listar, crear, editar y cambiar estado de ambos tipos respetando `tariff:*`.

### T2.5 Suite existente

- **T2.5-R1** (Ubicuo) Los specs existentes de `apps/api` deberán pasar con el nuevo modelo.

## Fase 3 — Frontend

### T3.1 Pantalla de tarifas

- **T3.1-R1** (Ubicuo) `/tariffs` deberá mostrar pestañas Residuo y Vehículo, cada una con su tabla y su formulario en `components/forms/`.
- **T3.1-R2** (Evento) Cuando se elija un residuo, el formulario deberá filtrar tratamientos a los asociados a ese residuo y prellenar la unidad por defecto del residuo.
- **T3.1-R3** (Evento) Cuando se elijan residuo y tratamiento, el formulario deberá mostrar la celda de disposición derivada en solo lectura.
- **T3.1-R4** (Opcional) Donde el miembro no tenga `tariff:<acción>`, la UI deberá ocultar el control.

### T3.2 Tarifas por cliente

- **T3.2-R1** (Ubicuo) `ClientTariffsForm` deberá mostrar secciones separadas para tarifas de residuo y de vehículo, con asignar, quitar y editar valor negociado y vigencia.

### T3.3 Solicitud

- **T3.3-R1** (Evento) Cuando se elija residuo y tratamiento en un ítem, el sistema deberá ofrecer solo las tarifas de residuo seleccionables de ese par.
- **T3.3-R2** (Opcional) Donde la solicitud requiera transporte, el sistema deberá ofrecer las tarifas de vehículo seleccionables del tipo de vehículo elegido.
- **T3.3-R3** (Ubicuo) El resumen de la solicitud y de la cotización deberá mostrar subtotal por ítem, transporte y total.

### T3.4 Portal y textos

- **T3.4-R1** (Ubicuo) El portal del cliente deberá mostrar el desglose de la tarifa.
- **T3.4-R2** (Ubicuo) `audit-log.ts` e `i18n-errors.ts` deberán tener etiquetas y mensajes para las nuevas entidades.

## Fase 4 — Verificación

### T4.1 Verificación automática

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar.
- **T4.1-R2** (Ubicuo) `prisma migrate diff` no deberá reportar drift.

### T4.2 Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise la app, el sistema deberá permitir el CRUD de ambos tipos, asignarlos a un cliente con valor negociado y crear solicitudes con y sin transporte cuyo total cumpla la fórmula de la spec.
- **T4.2-R2** (Evento) Cuando el usuario consulte `tarifa_migracion_pendiente`, el sistema deberá listar cada tarifa no migrada con su motivo.

## Fase 5 — Limpieza

### T5.1 Eliminación de legado

- **T5.1-R1** (Evento) Cuando el usuario valide la migración, el sistema deberá eliminar `tariffs`, `client_tariffs`, `waste_request_items.tariff_id` y `tarifa_migracion_pendiente`.
- **T5.1-R2** (Ubicuo) El código no deberá referenciar `Tariff`, `ClientTariff` ni `tariffId` legados.
