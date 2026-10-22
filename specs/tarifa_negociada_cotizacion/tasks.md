# Requisitos EARS por tarea — Tarifa negociada en la cotización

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

- **T1.1-R1** (Ubicuo) `WasteRequestItem` deberá declarar `listTariffValue Decimal? @db.Decimal(14, 2)` y `WasteRequest` deberá declarar `listVehicleTariffValue Decimal? @db.Decimal(14, 2)`.
- **T1.1-R2** (Evento) Cuando se aplique la migración, el sistema deberá copiar `tariff_value` en `list_tariff_value` y `vehicle_tariff_value` en `list_vehicle_tariff_value` para los registros existentes.
- **T1.1-R3** (Ubicuo) El esquema y la base de datos no deberán presentar drift.

### T1.2 Shared

- **T1.2-R1** (Ubicuo) `generateQuoteSchema` deberá aceptar `items` opcional como lista de `{ itemId, tariffValue > 0 }` y `vehicleTariffValue` opcional `> 0`, además de `value`, `observations` y `creditStudy`.
- **T1.2-R2** (Ubicuo) Las entidades `WasteRequestItem` y `WasteRequest` deberán exponer `listTariffValue` y `listVehicleTariffValue`.
- **T1.2-R3** (Ubicuo) `QuoteBreakdownItem` deberá incluir `listValue` e `isNegotiated`; `QuoteBreakdown` deberá incluir `listVehicleTariffValue`, `adjustment` y `vehicleIsNegotiated`.
- **T1.2-R4** (Ubicuo) `customStatement` deberá incluir la acción `negotiateTariff` en `wasteRequest`, otorgada a `admin` y `comercial` y no a `member`.

## Fase 2 — Backend

### T2.1 Resolución de tarifas

- **T2.1-R1** (Evento) Cuando se cree, envíe o edite una solicitud con tarifa de residuo, el sistema deberá guardar `listTariffValue` con el valor de `TarifaResiduo.value` y `tariffValue` con el valor seleccionable (negociado del cliente si existe).
- **T2.1-R2** (Evento) Cuando se resuelva la tarifa de vehículo, el sistema deberá guardar `listVehicleTariffValue` con `TarifaVehiculo.value` y `vehicleTariffValue` con el valor seleccionable.
- **T2.1-R3** (Estado) Mientras un ítem no tenga tarifa, el sistema deberá dejar `listTariffValue`, `tariffValue` y `lineValue` en `null`.

### T2.2 Generar cotización

- **T2.2-R1** (Evento) Cuando se genere una cotización con valores por ítem o por viaje, el sistema deberá guardarlos como `tariffValue`/`vehicleTariffValue` y recalcular `lineValue` (con conversión de unidades), `transportValue` y el total.
- **T2.2-R2** (No deseado) Si un `itemId` no pertenece a la solicitud o el ítem no tiene `tarifaResiduoId`, entonces el sistema deberá responder 400.
- **T2.2-R3** (No deseado) Si se envía `vehicleTariffValue` y la solicitud no tiene `tarifaVehiculoId`, entonces el sistema deberá responder 400.
- **T2.2-R4** (No deseado) Si dos ítems con la misma `tarifaResiduoId` quedan con valores distintos, entonces el sistema deberá responder 400 sin cambiar la solicitud.
- **T2.2-R5** (No deseado) Si el usuario no tiene `wasteRequest:negotiateTariff` y algún valor difiere del actual, entonces el sistema deberá responder 403.
- **T2.2-R6** (Ubicuo) El sistema deberá guardar `quotedValue` con el valor enviado por el comercial.
- **T2.2-R7** (No deseado) Si `quotedValue` difiere del total recalculado y no hay observaciones, entonces el sistema deberá responder 400.
- **T2.2-R8** (Ubicuo) La auditoría de la cotización deberá registrar los valores por ítem y de transporte antes y después.

### T2.3 Desglose

- **T2.3-R1** (Ubicuo) `buildQuoteBreakdown` deberá devolver por ítem `listValue`, `unitValue`, `isNegotiated` y `lineValue`, y para transporte `listVehicleTariffValue`, `vehicleTariffValue` y `vehicleIsNegotiated`.
- **T2.3-R2** (Ubicuo) `adjustment` deberá ser `quotedValue − total` cuando ambos existan y sean distintos, y `null` en otro caso.
- **T2.3-R3** (Ubicuo) El correo de cotización y la vista del portal deberán usar ese desglose.

### T2.4 Propagación al cliente

- **T2.4-R1** (Evento) Cuando el cliente acepte la cotización, el sistema deberá hacer upsert de `ClienteTarifaResiduo(clientId, tarifaResiduoId)` con `negotiatedValue = tariffValue`, `validFrom = hoy` y `validUntil = null` para cada ítem cuyo `tariffValue` difiera de `listTariffValue`.
- **T2.4-R2** (Evento) Cuando el cliente acepte la cotización y el valor por viaje difiera del de lista, el sistema deberá hacer el mismo upsert en `ClienteTarifaVehiculo`.
- **T2.4-R3** (Evento) Cuando el valor aplicado sea igual al de lista y el cliente tenga una asignación para esa tarifa, el sistema deberá dejar su `negotiatedValue` en `null`.
- **T2.4-R4** (Evento) Cuando el cliente rechace la cotización, el sistema no deberá modificar tarifas del cliente.
- **T2.4-R5** (Ubicuo) La propagación deberá ocurrir en la misma transacción que el cambio de estado de aceptación.
- **T2.4-R6** (Evento) Cuando el cliente cree una nueva solicitud con esa tarifa, el sistema deberá precargar el valor negociado.

### T2.5 Specs

- **T2.5-R1** (Ubicuo) La suite existente de `apps/api` deberá pasar.

## Fase 3 — Frontend

### T3.1 Formulario de cotización

- **T3.1-R1** (Ubicuo) El formulario deberá mostrar por residuo: nombre, tratamiento, cantidad, unidad, valor de lista, valor negociado editable y subtotal; y para transporte: viajes, valor de lista, valor por viaje editable y subtotal.
- **T3.1-R2** (Evento) Cuando se edite un valor, el formulario deberá recalcular subtotales y total sugerido sin esperar al servidor.
- **T3.1-R3** (Ubicuo) El total cotizado deberá precargarse con el total sugerido y ser editable; si difieren, deberá mostrar la línea "Ajuste comercial" y exigir observaciones.
- **T3.1-R4** (Estado) Mientras el usuario no tenga `wasteRequest:negotiateTariff`, los valores por ítem y por viaje deberán mostrarse de solo lectura.
- **T3.1-R5** (Ubicuo) Los valores que difieran del de lista deberán marcarse como "Negociado".

### T3.2 Desglose visible

- **T3.2-R1** (Ubicuo) El detalle interno de la solicitud y el detalle del portal deberán mostrar valor de lista, valor aplicado, marca de negociado y línea de ajuste cuando exista.

## Fase 4 — Verificación

### T4.1 Automática

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar, y `prisma migrate diff` no deberá mostrar drift.

### T4.2 Manual

- **T4.2-R1** (Evento) Cuando el usuario cotice con valores negociados y ajuste, acepte en el portal, revise la ficha del cliente, cree una nueva solicitud y pruebe un rechazo, cada paso deberá comportarse según la spec.
