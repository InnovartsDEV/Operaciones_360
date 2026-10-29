# Requisitos EARS por tarea — Pesaje de salida opcional y tara por vehículo

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos

### T1.1. Migración

- **T1.1-R1** (Ubicuo) La migración deberá renombrar `vehicles.requires_weighing` a `requires_exit_weighing` conservando los valores, con `true` por defecto.
- **T1.1-R2** (Ubicuo) El esquema deberá incluir `Vehicle.tareWeight` (`tare_weight`, `Decimal(12,2)`, opcional).
- **T1.1-R3** (Ubicuo) El esquema deberá incluir `DisposalTrip.tareWeight` (`tare_weight`, `Decimal(12,2)`, opcional) y `DisposalTrip.netWeightMethod` (`net_weight_method`, enum `NetWeightMethod { ENTRADA_SALIDA, ENTRADA_TARA }`, opcional).
- **T1.1-R4** (Ubicuo) La migración deberá poner `net_weight_method = 'ENTRADA_SALIDA'` en los viajes con `net_weight` no nulo.
- **T1.1-R5** (Ubicuo) La migración no deberá modificar ningún otro dato.

### T1.2. Tipos compartidos

- **T1.2-R1** (Ubicuo) `Vehicle` y los esquemas de crear y actualizar vehículo deberán usar `requiresExitWeighing: boolean` y `tareWeight: number | null`.
- **T1.2-R2** (No deseado) Si `requiresExitWeighing` es `false` y `tareWeight` es nulo o ≤ 0, entonces el esquema Zod deberá fallar con "Configure la tara del vehículo cuando no requiere pesaje de salida."
- **T1.2-R3** (Ubicuo) La tara deberá aceptar hasta 2 decimales y ser mayor que 0.
- **T1.2-R4** (Ubicuo) Los tipos del pesaje (`entities/disposal-trip.ts`) y del portal (`ClientPortalWeighing`) deberán exponer `tareWeight` y `netWeightMethod`, y reemplazar `requiresWeighing` por `requiresExitWeighing`.
- **T1.2-R5** (Ubicuo) `packages/shared` deberá compilar y ser consumido por api y web sin errores de tipos.

---

## Fase 2 — Vehículo

### T2.1. API

- **T2.1-R1** (Ubicuo) La entidad, el repositorio y el servicio de vehículos deberán leer y guardar `requiresExitWeighing` y `tareWeight`.
- **T2.1-R2** (No deseado) Si una actualización deja el vehículo en "No" sin tara (considerando los valores ya guardados), entonces el sistema deberá responder 400 con el mensaje de T1.2-R2.
- **T2.1-R3** (Ubicuo) La herramienta de IA de vehículos deberá usar los campos nuevos.
- **T2.1-R4** (Ubicuo) Los cambios deberán quedar en la auditoría de vehículos existente.

### T2.2. Web

- **T2.2-R1** (Ubicuo) `VehicleForm` deberá mostrar "¿Requiere pesaje de salida en báscula?" con Sí/No y el campo "Tara (kg)".
- **T2.2-R2** (Ubicuo) El formulario deberá explicar el cálculo: Sí → "Peso neto = entrada − salida"; No → "Peso neto = entrada − tara del vehículo".
- **T2.2-R3** (No deseado) Si el usuario elige "No" sin tara válida, entonces el formulario deberá mostrar el error junto al campo y no enviar.
- **T2.2-R4** (Ubicuo) La lista de vehículos deberá mostrar "Sin pesaje de salida" en los vehículos en "No" y el aviso "Falta tara" cuando no tengan tara.

---

## Fase 3 — Pesaje (API)

### T3.1. Entrada

- **T3.1-R1** (Evento) Cuando se registre la entrada de un vehículo en "Sí", el sistema deberá guardar `netWeightMethod = ENTRADA_SALIDA` y dejar `netWeight` vacío.
- **T3.1-R2** (Evento) Cuando se registre la entrada de un vehículo en "No" con tara, el sistema deberá guardar `tareWeight` = tara actual del vehículo, `netWeightMethod = ENTRADA_TARA` y `netWeight` = entrada − tara, redondeado como `computeNetWeight`.
- **T3.1-R3** (No deseado) Si el vehículo está en "No" sin tara, entonces el sistema deberá responder 409 con "El vehículo no tiene una tara configurada. Configure la tara del vehículo antes de realizar el cálculo del peso neto." y no registrar la entrada.
- **T3.1-R4** (No deseado) Si entrada − tara < 0, entonces el sistema deberá responder 400 con "El peso de entrada no puede ser menor a la tara del vehículo."
- **T3.1-R5** (Ubicuo) El formulario de entrada deberá mostrar ese mensaje antes de enviar cuando el vehículo esté en "No" sin tara.

### T3.2. Descarga y salida

- **T3.2-R1** (Evento) Cuando se confirme la descarga (conductor o báscula) de un viaje `ENTRADA_TARA`, el sistema deberá dejarlo `FINALIZADO` en la misma escritura y registrar auditoría `disposalTrip.finalizedByUnload`.
- **T3.2-R2** (Estado) Mientras un viaje sea `ENTRADA_SALIDA`, el sistema deberá mantener el flujo actual: la descarga no finaliza el viaje y la salida exige la descarga confirmada.
- **T3.2-R3** (No deseado) Si se intenta registrar la salida de un viaje `ENTRADA_TARA`, entonces el sistema deberá responder 409 con "Este vehículo no requiere pesaje de salida."
- **T3.2-R4** (Ubicuo) La báscula no deberá ofrecer "Registrar salida" para viajes `ENTRADA_TARA`.

### T3.3. Sin rama "no pasa por báscula"

- **T3.3-R1** (Evento) Cuando el conductor registre la recolección, el sistema deberá dejar el servicio en `PENDIENTE_INGRESO` y abrir o reutilizar el viaje, para cualquier vehículo.
- **T3.3-R2** (No deseado) Si se intenta marcar `EJECUTADO` a mano un servicio que opera el conductor, entonces el sistema deberá responder 409 con "El servicio se completa cuando el vehículo ingresa a báscula."
- **T3.3-R3** (Ubicuo) El aviso de recolección al cliente deberá seguir saliendo al registrar la recolección.

---

## Fase 4 — Reportes y vistas

### T4.1. Tiquete y exportación

- **T4.1-R1** (Ubicuo) El tiquete de salida de un viaje `ENTRADA_TARA` deberá generarse al quedar `FINALIZADO` y mostrar "Tara del vehículo" en lugar de "Peso salida", y "Método: entrada − tara".
- **T4.1-R2** (Ubicuo) El tiquete de un viaje `ENTRADA_SALIDA` deberá verse como hoy, con "Método: entrada − salida".
- **T4.1-R3** (Ubicuo) La exportación XLSX deberá incluir las columnas "Tara" y "Método de cálculo".
- **T4.1-R4** (Ubicuo) El tiquete deberá seguir imprimiéndose bien en el ancho configurado.

### T4.2. Báscula y conductor

- **T4.2-R1** (Ubicuo) `WeighingTab` y los detalles de pesaje deberán mostrar "Peso salida" o "Tara del vehículo" según el método, y el neto con su método.
- **T4.2-R2** (Ubicuo) `PlateLookupPanel` deberá mostrar como "Tara" la tara configurada del vehículo, o "Sin tara" si no hay, y la insignia "Sin pesaje de salida" cuando aplique.
- **T4.2-R3** (Ubicuo) El portal del conductor deberá mostrar el viaje `ENTRADA_TARA` como finalizado tras confirmar la descarga, sin pedir pasar a pesaje de salida.

### T4.3. Portal de clientes

- **T4.3-R1** (Ubicuo) `/portal/pesajes/:tripId` deberá mostrar "Peso 2" o "Tara del vehículo" según el método, el peso neto y el método de cálculo.
- **T4.3-R2** (Estado) Mientras el viaje no esté `FINALIZADO`, el portal deberá mostrar el segundo peso y el neto como "Pendiente", igual que hoy.

---

## Fase 5 — Verificación

### T5.1. Verificación automática

- **T5.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados deberán terminar sin errores.
- **T5.1-R2** (Ubicuo) Solo se deberán actualizar las pruebas existentes que se rompan; no se escriben pruebas nuevas.

### T5.2. Revisión manual

- **T5.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–8 de la spec.
