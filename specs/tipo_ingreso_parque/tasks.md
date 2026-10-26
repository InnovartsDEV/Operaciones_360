# Requisitos EARS por tarea — Tipo de ingreso al parque

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Tipo compartido

### T1.1. Tipos compartidos

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exponer `ParkEntryType = 'RUTA_FIJA' | 'PUNTUAL' | 'SIN_SOLICITUD'` y `PARK_ENTRY_TYPE_LABEL` con "Ruta fija", "Puntual" y "Sin solicitud".
- **T1.1-R2** (Ubicuo) `parkEntryTypeOf({ sourceType, isClientDelivery })` deberá devolver `SIN_SOLICITUD` si `isClientDelivery` es verdadero, `RUTA_FIJA` si `sourceType` es `FIXED_ROUTE` y `PUNTUAL` en cualquier otro caso.
- **T1.1-R3** (Ubicuo) `PlateServiceOrigin` y el valor `SOLICITUD` deberán desaparecer; `PlatePendingService` deberá exponer `parkEntryType`.
- **T1.1-R4** (Ubicuo) La vista de entrada deberá incluir `parkEntryType`, y la vista de viaje y `PlateHistoryItem` deberán incluir `parkEntryTypes` (distintos, en el orden Ruta fija, Puntual, Sin solicitud).
- **T1.1-R5** (Ubicuo) `packages/shared` deberá compilar y ser consumido por api y web sin errores de tipos.

---

## Fase 2 — API

### T2.1. Consulta de placa

- **T2.1-R1** (Evento) Cuando se consulte una placa con viaje pendiente de ingreso, cada servicio pendiente deberá traer su `parkEntryType` calculado con `parkEntryTypeOf`.

### T2.2. Vistas de viaje e historial

- **T2.2-R1** (Evento) Cuando se listen viajes (`/weighing` o historial del vehículo), cada entrada deberá traer el `parkEntryType` de su servicio.
- **T2.2-R2** (Estado) Mientras un viaje no tenga entradas, `parkEntryTypes` deberá calcularse con sus servicios pendientes de ingreso; si no tiene ninguno, deberá ser una lista vacía.
- **T2.2-R3** (Ubicuo) Los servicios de las entradas de todos los viajes de una consulta deberán cargarse en una sola lectura, no uno por viaje. Los viajes pendientes sin entradas (uno abierto por vehículo) consultan sus servicios pendientes por separado.
- **T2.2-R4** (Ubicuo) El tipo deberá derivarse del servicio en cada consulta, sin columnas ni migraciones nuevas.

### T2.3. Tiquete

- **T2.3-R1** (Ubicuo) `TicketData` deberá incluir `entryType` con las etiquetas de los tipos del viaje unidas por " / ".
- **T2.3-R2** (Evento) Cuando se genere el tiquete de entrada o de salida, el PDF deberá mostrar la fila "Tipo de ingreso", sin alterar "Origen".
- **T2.3-R3** (Ubicuo) El resumen de pesaje del portal (`ClientTripSummaryService`) deberá incluir el tipo de ingreso.

---

## Fase 3 — Web

### T3.1. Consulta de placa

- **T3.1-R1** (Ubicuo) Los servicios pendientes deberán mostrar la insignia con `PARK_ENTRY_TYPE_LABEL`.
- **T3.1-R2** (Ubicuo) Cada fila del historial del vehículo deberá mostrar las insignias de sus tipos.

### T3.2. Historial de pesajes

- **T3.2-R1** (Ubicuo) La tabla de `WeighingTab` deberá tener la columna "Tipo de ingreso" con una insignia por tipo.
- **T3.2-R2** (Ubicuo) La tarjeta y el diálogo de detalle del viaje deberán mostrar las mismas insignias.
- **T3.2-R3** (No deseado) Si un viaje no tiene tipos, entonces deberá mostrar "—".

### T3.3. Portal

- **T3.3-R1** (Ubicuo) `routes/portal/pesajes.$tripId.tsx` deberá mostrar "Tipo de ingreso" con el valor del resumen.

---

## Fase 4 — Verificación

### T4.1. Verificación automática

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test`, `tsc` de web y el lint de los archivos tocados deberán terminar sin errores.
- **T4.1-R2** (Ubicuo) Solo se deberán actualizar las pruebas existentes que se rompan; no se escriben pruebas nuevas.

### T4.2. Revisión manual

- **T4.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–8 de la spec.
