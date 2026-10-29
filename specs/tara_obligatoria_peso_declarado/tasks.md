# Requisitos EARS por tarea — Tara obligatoria por vehículo y peso lleno declarado en kg

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Tara obligatoria

### T1.1. Tipos compartidos

- **T1.1-R1** (Ubicuo) `vehicleNeedsTare(vehicle)` deberá devolver `true` cuando `tareWeight` sea nulo o ≤ 0, sin importar `requiresExitWeighing`.
- **T1.1-R2** (Ubicuo) `VEHICLE_TARE_REQUIRED_MESSAGE` deberá ser "Configure la tara del vehículo.".
- **T1.1-R3** (No deseado) Si `createVehicleSchema` o `createClientVehicleSchema` reciben una tara nula o ≤ 0, entonces deberán fallar en `tareWeight` con `VEHICLE_TARE_REQUIRED_MESSAGE`.
- **T1.1-R4** (Ubicuo) La tara deberá seguir aceptando hasta 2 decimales.
- **T1.1-R5** (Ubicuo) `packages/shared` deberá compilar y ser consumido por api y web sin errores de tipos.

### T1.2. API de vehículos

- **T1.2-R1** (No deseado) Si una actualización de un vehículo Bioger deja la tara vacía (considerando los valores guardados), entonces `VehiclesService` deberá responder 400 con `VEHICLE_TARE_REQUIRED_MESSAGE`.
- **T1.2-R2** (No deseado) Si la creación o actualización de un vehículo de cliente (desde `/clients` o el portal) lo deja sin tara, entonces `ClientFleetService` deberá responder 400 con `VEHICLE_TARE_REQUIRED_MESSAGE`.
- **T1.2-R3** (Estado) Mientras un vehículo existente no tenga tara, el sistema deberá permitir editar sus demás campos solo si la misma edición incluye una tara válida.
- **T1.2-R4** (Ubicuo) La herramienta de IA `crear_vehiculo` deberá exigir `taraKg` (> 0) y `actualizar_vehiculo` deberá aceptar `taraKg` opcional.

### T1.3. Entrada a báscula

- **T1.3-R1** (No deseado) Si se registra la entrada de un vehículo sin tara, exija o no pesaje de salida, entonces el sistema deberá responder 409 con `VEHICLE_TARE_MISSING_MESSAGE` y no registrar la entrada.
- **T1.3-R2** (Estado) Mientras el vehículo exija pesaje de salida, el sistema deberá seguir guardando `netWeightMethod = ENTRADA_SALIDA` sin usar la tara en el neto.

### T1.4. Web

- **T1.4-R1** (Ubicuo) `VehicleForm` y `ClientVehicleForm` deberán mostrar "Tara (kg)" como obligatoria con cualquier valor de "¿Requiere pesaje de salida en báscula?".
- **T1.4-R2** (No deseado) Si el usuario intenta guardar sin tara válida, entonces el formulario deberá mostrar el error junto al campo y no enviar.
- **T1.4-R3** (Ubicuo) La lista, la tarjeta y el detalle de vehículos, y la consulta de placa, deberán mostrar "Falta tara" en todo vehículo sin tara.
- **T1.4-R4** (Estado) Mientras el vehículo del viaje no tenga tara, `WeighingEntryForm` deberá mostrar `VEHICLE_TARE_MISSING_MESSAGE` y deshabilitar el envío.

---

## Fase 2 — Peso lleno declarado

### T2.1. Tipos compartidos

- **T2.1-R1** (Ubicuo) `WeighingTripDetail` deberá incluir `declaredWeight: { kg: number | null; convertedCount: number; unconvertedCount: number }`.
- **T2.1-R2** (Ubicuo) `@repo/shared` deberá exponer una función que sume cantidades a kg con `factor_conversion` y cuente aparte las que no tienen unidad o factor.
- **T2.1-R3** (Ubicuo) La suma deberá redondearse a 2 decimales y devolver `kg = null` cuando ninguna cantidad se pueda convertir.

### T2.2. API

- **T2.2-R1** (Ubicuo) El repositorio de pesaje deberá devolver las unidades de las descargas con sus atributos.
- **T2.2-R2** (Evento) Cuando se consulte el detalle de un viaje, el sistema deberá calcular `declaredWeight` con todas las descargas de sus servicios.
- **T2.2-R3** (Evento) Cuando se registre la entrada, la auditoría `disposalTrip.entryRegistered` deberá incluir `declaredWeightKg`.
- **T2.2-R4** (Ubicuo) El peso registrado deberá seguir siendo el que envía el operador, no el declarado.

### T2.3. Web

- **T2.3-R1** (Evento) Cuando se abra el registro de entrada con `declaredWeight.kg` presente, `WeighingEntryForm` deberá prellenar "Peso lleno" con ese valor en formato de peso.
- **T2.3-R2** (Ubicuo) Junto al campo deberá ir un ícono con el tooltip "Peso declarado en ruta: X kg. Verifica con la báscula y ajústalo si es necesario.".
- **T2.3-R3** (Opcional) Donde `unconvertedCount > 0`, el tooltip deberá agregar "N residuos sin conversión a kg no están incluidos.".
- **T2.3-R4** (Evento) Cuando el operador digite o lea la báscula, el sistema deberá reemplazar el valor y mantener el ícono visible.
- **T2.3-R5** (No deseado) Si `declaredWeight.kg` es nulo, entonces el campo deberá arrancar vacío y sin ícono.
- **T2.3-R6** (Ubicuo) El ícono y su tooltip deberán ser accesibles con teclado y lector de pantalla.

---

## Fase 3 — Verificación

### T3.1. Verificación automática

- **T3.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados deberán terminar sin errores.
- **T3.1-R2** (Ubicuo) Solo se deberán actualizar las pruebas existentes que se rompan; no se escriben pruebas nuevas.

### T3.2. Revisión manual

- **T3.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–9 de la spec.
