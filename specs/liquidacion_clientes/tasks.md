# Requisitos EARS por tarea — Liquidación mensual de clientes (fase 1)

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Modelo de datos

### T1.1. Modelos y enums

- **T1.1-R1** (Ubicuo) `LiquidationStatus` deberá tener los valores `BORRADOR`, `APROBADA` y `ANULADA`.
- **T1.1-R2** (Ubicuo) `LiquidationLineType` deberá tener los valores `PESAJE` y `MANUAL`.
- **T1.1-R3** (Ubicuo) `Liquidation` deberá guardar `organizationId`, `clientId` (FK a `Client`), `periodYear`, `periodMonth`, `cutoffDate`, `status`, `total`, autor y fecha de creación, aprobación y anulación, `annulReason` y la foto de cartera al aprobar (`carteraHasOverdue`, `carteraCheckFailed`, `carteraOverrideUsed`).
- **T1.1-R4** (Ubicuo) `LiquidationLine` deberá guardar `liquidationId`, `organizationId`, `type`, `active`, `disposalTripEntryId` y `clienteTarifaVersionId` (nullable), `serviceDate`, `ticketNumber`, `plate`, `wasteTypeId`, `treatmentId`, `description`, `weightKg`, `quantity`, `measurementUnitId`, `unitPrice`, `amount` y `pendingReason`.
- **T1.1-R5** (Ubicuo) Los montos deberán usar `Decimal(14, 2)` y las cantidades `Decimal(14, 4)`.

### T1.2. Migración e índices

- **T1.2-R1** (Ubicuo) Deberá existir un índice único parcial sobre `(organizationId, clientId, periodYear, periodMonth)` en `liquidations` donde `status = 'BORRADOR'`.
- **T1.2-R2** (Ubicuo) Deberá existir un índice único parcial sobre `disposalTripEntryId` en `liquidation_lines` donde `active = true`.
- **T1.2-R3** (Ubicuo) La migración deberá aplicarse sobre una base con datos sin modificar tablas existentes.

---

## Fase 2 — Shared

### T2.1. Schemas Zod

- **T2.1-R1** (Ubicuo) `@repo/shared` deberá exportar los schemas de liquidación, línea, `GenerateLiquidationsDto`, `ManualLineDto`, `AnnulLiquidationDto` y `GenerationSummary`.
- **T2.1-R2** (Ubicuo) `GenerateLiquidationsDto` deberá aceptar `year`, `month`, `cutoffDate` opcional y `clientIds` opcional.
- **T2.1-R3** (No deseado) Si `cutoffDate` está fuera del mes indicado, entonces la validación deberá rechazar el DTO.
- **T2.1-R4** (No deseado) Si una línea manual tiene cantidad o valor unitario negativos o descripción vacía, entonces la validación deberá rechazarla.

### T2.2. Permisos

- **T2.2-R1** (Ubicuo) `access-control.ts` deberá declarar el recurso `liquidation` con acciones `read`, `generate`, `update`, `approve` y `annul`.
- **T2.2-R2** (Ubicuo) Los roles con acceso comercial deberán recibir los permisos según la matriz que se acuerde; `superadmin` deberá conservar acceso total.

---

## Fase 3 — Dominio

### T3.1. `calcularLiquidacion`

- **T3.1-R1** (Ubicuo) La función deberá ser pura y no importar Prisma ni servicios de Nest.
- **T3.1-R2** (Evento) Cuando reciba una entry, la función deberá elegir la versión de tarifa `RESIDUO` del cliente con mismo `wasteTypeId` y `tratamientoId` cuya vigencia cubra la `serviceDate` (`validFrom ≤ fecha` y `validUntil` nulo o `≥ fecha`).
- **T3.1-R3** (Evento) Cuando haya más de una versión vigente, la función deberá preferir la que tenga `supersededAt` nulo.
- **T3.1-R4** (No deseado) Si después de esa preferencia sigue habiendo más de una versión, entonces la función deberá devolver la línea pendiente con motivo `CONFLICTO_TARIFA`.
- **T3.1-R5** (No deseado) Si no hay versión vigente, entonces la función deberá devolver la línea pendiente con motivo `SIN_TARIFA` y valor nulo.
- **T3.1-R6** (Ubicuo) La cantidad deberá ser `allocatedNetWeight` convertido de kg a la unidad de la tarifa con `convertQuantity`.
- **T3.1-R7** (No deseado) Si la unidad no tiene factor de conversión, entonces la función deberá devolver la línea pendiente con motivo `UNIDAD_SIN_FACTOR`.
- **T3.1-R8** (Ubicuo) El valor de la línea deberá ser `cantidad × valorAcordado`, redondeado a 2 decimales; el total deberá ser la suma de los valores de líneas no pendientes.

### T3.2. Pruebas del cálculo

- **T3.2-R1** (Ubicuo) Deberá haber pruebas para kg, toneladas, versión por fecha, versión reemplazada, conflicto, sin tarifa, unidad sin factor y redondeo.

---

## Fase 4 — Aplicación e infraestructura

### T4.1. Puertos y adaptador

- **T4.1-R1** (Ubicuo) El puerto de entries deberá devolver solo entries de la organización, con `clientId` del cliente, de viajes `FINALIZADO`, con `serviceDate` en el mes y `≤ cutoffDate`, y sin línea activa.
- **T4.1-R2** (Ubicuo) El puerto deberá informar aparte las entries del periodo sin `clientId` o sin `allocatedNetWeight`.
- **T4.1-R3** (Ubicuo) La revisión de cartera deberá usar el `CARTERA_CHECK_PORT` existente.

### T4.2. Generar

- **T4.2-R1** (Evento) Cuando se genere un mes, el sistema deberá crear un `BORRADOR` por cada cliente con entries liquidables, cada uno en su propia transacción.
- **T4.2-R2** (No deseado) Si el cliente ya tiene un `BORRADOR` para ese mes, entonces el sistema deberá omitirlo e indicarlo en el resumen.
- **T4.2-R3** (No deseado) Si la generación de un cliente falla, entonces el sistema deberá registrar el error en el resumen y continuar con los demás.
- **T4.2-R4** (No deseado) Si dos generaciones concurrentes intentan liquidar la misma entry, entonces el índice único deberá impedir el doble cobro y el cliente afectado deberá aparecer con error en el resumen.
- **T4.2-R5** (Ubicuo) El resumen deberá listar clientes creados (con total y número de líneas pendientes), omitidos, con error y entries no liquidables.

### T4.3. Recalcular y líneas manuales

- **T4.3-R1** (Evento) Cuando se recalcule un `BORRADOR`, el sistema deberá reemplazar sus líneas `PESAJE` con el cálculo actual (incluyendo entries nuevas del periodo) y conservar las `MANUAL`.
- **T4.3-R2** (Estado) Mientras la liquidación esté en `BORRADOR`, el sistema deberá permitir agregar, editar y eliminar líneas `MANUAL` y recalcular el total.
- **T4.3-R3** (No deseado) Si la liquidación no está en `BORRADOR`, entonces el sistema deberá rechazar recalcular o cambiar líneas con 409.

### T4.4. Aprobar y anular

- **T4.4-R1** (No deseado) Si la liquidación tiene líneas pendientes, entonces el sistema deberá rechazar la aprobación con 409 y el detalle de pendientes.
- **T4.4-R2** (Evento) Cuando se apruebe, el sistema deberá consultar la cartera del cliente con `fresh: true`.
- **T4.4-R3** (No deseado) Si `hasOverdue` o `checkFailed` es verdadero y el cliente no tiene `allowOverdueCarteraActions`, entonces el sistema deberá rechazar la aprobación con 409 y un mensaje que diga el motivo.
- **T4.4-R4** (Opcional) Donde el cliente no esté `siesaVerified`, el sistema deberá aprobar sin bloquear por cartera.
- **T4.4-R5** (Evento) Cuando se apruebe, el sistema deberá guardar la foto de cartera, si se usó la excepción, autor y fecha.
- **T4.4-R6** (Evento) Cuando se anule una liquidación `BORRADOR` o `APROBADA`, el sistema deberá exigir motivo, marcar sus líneas `active = false` y dejar sus entries disponibles.
- **T4.4-R7** (No deseado) Si la liquidación ya está `ANULADA`, entonces el sistema deberá rechazar aprobar o anular con 409.

### T4.5. Controlador

- **T4.5-R1** (Ubicuo) El controlador deberá exponer listar, detalle, generar, recalcular, CRUD de líneas manuales, aprobar y anular, cada uno con su permiso `liquidation:*`.
- **T4.5-R2** (No deseado) Si el recurso pertenece a otra organización, entonces el sistema deberá responder 404.
- **T4.5-R3** (Evento) Cuando se genere, recalcule, cambien líneas manuales, apruebe o anule, el sistema deberá escribir el log de auditoría.

### T4.6. Pruebas del servicio

- **T4.6-R1** (Ubicuo) Deberá haber pruebas para borrador duplicado, complementaria, recalcular, aprobación con y sin cartera / excepción / `checkFailed` / `!siesaVerified`, anulación y error aislado por cliente.

---

## Fase 5 — Frontend

### T5.1. Listado

- **T5.1-R1** (Ubicuo) `/liquidations` deberá mostrar cliente, periodo, estado, total, líneas pendientes y fecha, con filtros por periodo, cliente y estado.
- **T5.1-R2** (Opcional) Donde el usuario no tenga `liquidation:read`, la entrada de navegación no deberá mostrarse.

### T5.2. Generación

- **T5.2-R1** (Evento) Cuando el usuario genere, el diálogo deberá mostrar el resumen: creadas, omitidas, con error y entries no liquidables.

### T5.3. Detalle

- **T5.3-R1** (Ubicuo) El detalle deberá agrupar las líneas de pesaje por residuo + tratamiento y mostrar ticket, placa, fecha, peso, cantidad, unidad, tarifa y valor.
- **T5.3-R2** (Estado) Mientras haya líneas pendientes, el detalle deberá resaltarlas con su motivo y deshabilitar "Aprobar".
- **T5.3-R3** (Evento) Cuando la aprobación se rechace por cartera, la pantalla deberá mostrar el motivo devuelto por el backend.
- **T5.3-R4** (Ubicuo) Las acciones deberán mostrarse según estado y permiso, y la vista deberá funcionar en modo claro, oscuro y móvil.

---

## Fase 6 — Verificación

### T6.1. Tipos, lint y pruebas

- **T6.1-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm test` deberán pasar sin errores nuevos.

### T6.2. Revisión manual

- **T6.2-R1** (Evento) Cuando el usuario revise un mes real en QA, los criterios de aceptación 1 a 14 del spec deberán cumplirse.
