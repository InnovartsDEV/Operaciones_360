# Requisitos EARS por tarea — Ajuste del reparto de peso de un viaje finalizado

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Shared

### T1.1. Schema del ajuste

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar `adjustAllocationSchema` y el tipo `AdjustAllocation` con `reason` y `entries: { entryId, allocatedKg }[]`.
- **T1.1-R2** (No deseado) Si `reason` tiene menos de 5 o más de 500 caracteres tras recortar espacios, entonces la validación deberá rechazarlo.
- **T1.1-R3** (No deseado) Si `entryId` no es un UUID o `allocatedKg` no es un número mayor a 0, entonces la validación deberá rechazarlo.
- **T1.1-R4** (No deseado) Si `entries` está vacío, supera `DISPOSAL_TRIP_MAX_ENTRIES` o repite un `entryId`, entonces la validación deberá rechazarlo indicando la fila.

### T1.2. Permiso

- **T1.2-R1** (Ubicuo) El recurso `weighing` deberá incluir la acción `adjustAllocation` en `customStatement` y `adminPermissions`.
- **T1.2-R2** (Ubicuo) `basculaPermissions`, `comercialPermissions` y `memberPermissions` no deberán incluir `adjustAllocation`.

---

## Fase 2 — Dominio

### T2.1. `planAllocationAdjustment`

- **T2.1-R1** (Ubicuo) La función deberá ser pura: sin Prisma, sin servicios de Nest y sin efectos.
- **T2.1-R2** (No deseado) Si el viaje no está `FINALIZADO`, entonces deberá devolver `TRIP_NOT_FINALIZED`.
- **T2.1-R3** (No deseado) Si el viaje no tiene `netWeight`, entonces deberá devolver `NET_WEIGHT_MISSING`.
- **T2.1-R4** (No deseado) Si el viaje no tiene entries, entonces deberá devolver `NO_ENTRIES`.
- **T2.1-R5** (No deseado) Si un `entryId` no pertenece al viaje, entonces deberá devolver `UNKNOWN_ENTRY`; si se repite, `DUPLICATE_ENTRY`; si falta una entry del viaje, `MISSING_ENTRY`.
- **T2.1-R6** (No deseado) Si un valor redondeado a 2 decimales es 0 o menor, o no es finito, entonces deberá devolver `INVALID_KG`.
- **T2.1-R7** (No deseado) Si la suma de lo asignado, comparada en centavos, no es igual al neto, entonces deberá devolver `SUM_MISMATCH` con `expectedKg` y `actualKg`.
- **T2.1-R8** (No deseado) Si todas las entries ya tienen `allocatedNetWeight` y es igual al nuevo valor, entonces deberá devolver `NO_CHANGES`.
- **T2.1-R9** (Evento) Cuando la entrada sea válida, la función deberá devolver por entry `entryId`, `clientId`, `wasteTypeId`, `declaredKg`, `previousAllocatedNetWeight` y `allocatedNetWeight`, en el orden de las entries del viaje.
- **T2.1-R10** (Ubicuo) La función no deberá modificar `declaredKg` ni `declaredKgSource`.

### T2.2. Motivo de completado

- **T2.2-R1** (Ubicuo) `ServiceCompletionReason` deberá incluir `AJUSTE_REPARTO`.
- **T2.2-R2** (Ubicuo) `WasteRequestCompletionAdapter` deberá seguir funcionando sin cambios.

---

## Fase 3 — Persistencia

### T3.1. Puerto

- **T3.1-R1** (Ubicuo) `DisposalTripRepositoryPort` deberá declarar `adjustAllocation(input: AdjustTripAllocationInput): Promise<DisposalTrip>` con `organizationId`, `tripId`, `expectedUpdatedAt` y `entries: { entryId, allocatedNetWeight }[]`.

### T3.2. Repositorio Prisma

- **T3.2-R1** (Ubicuo) `adjustAllocation` deberá ejecutarse en una sola transacción.
- **T3.2-R2** (No deseado) Si el viaje no existe en la organización, no está `FINALIZADO` o su `updatedAt` difiere de `expectedUpdatedAt`, entonces deberá lanzar `DisposalTripConflictError` sin modificar nada.
- **T3.2-R3** (No deseado) Si una entry no pertenece al viaje y la organización, entonces deberá lanzar `DisposalTripConflictError` y revertir la transacción.
- **T3.2-R4** (Ubicuo) Deberá actualizar solo `allocatedNetWeight` de cada entry y el `updatedAt` del viaje.
- **T3.2-R5** (Evento) Cuando termine, deberá devolver el viaje con sus entries actualizadas.

---

## Fase 4 — Aplicación y HTTP

### T4.1. Servicio

- **T4.1-R1** (No deseado) Si el viaje no existe en la organización, entonces el servicio deberá responder 404.
- **T4.1-R2** (No deseado) Si el plan devuelve `TRIP_NOT_FINALIZED`, `NET_WEIGHT_MISSING` o `NO_ENTRIES`, entonces deberá responder 409 con un mensaje en español.
- **T4.1-R3** (No deseado) Si el plan devuelve `UNKNOWN_ENTRY`, `DUPLICATE_ENTRY`, `MISSING_ENTRY`, `INVALID_KG`, `SUM_MISMATCH` o `NO_CHANGES`, entonces deberá responder 400 con un mensaje en español; el de `SUM_MISMATCH` deberá incluir la suma enviada y el neto.
- **T4.1-R4** (No deseado) Si el repositorio lanza `DisposalTripConflictError`, entonces el servicio deberá responder 409 con su mensaje.
- **T4.1-R5** (Evento) Cuando el ajuste se guarde, el servicio deberá registrar `disposalTrip.allocationAdjusted` con placa, tiquete, neto, motivo y los cambios por entry.
- **T4.1-R6** (Evento) Cuando el ajuste se guarde, el servicio deberá invocar el puerto de completado con motivo `AJUSTE_REPARTO`.
- **T4.1-R7** (No deseado) Si el recálculo de avance falla, entonces el servicio deberá registrar el error en el log y responder el ajuste como exitoso.
- **T4.1-R8** (Ubicuo) El servicio deberá devolver la vista del viaje actualizado.

### T4.2. Controlador

- **T4.2-R1** (Ubicuo) `WeighingController` deberá exponer `PATCH /weighing/trips/:id/allocation` con body `AdjustAllocationDto`.
- **T4.2-R2** (No deseado) Si el usuario no tiene `weighing:adjustAllocation`, entonces el endpoint deberá responder 403.
- **T4.2-R3** (Ubicuo) El endpoint deberá usar la organización activa de la sesión y el usuario de la sesión como actor.

---

## Fase 5 — Frontend

### T5.1. Etiqueta del permiso

- **T5.1-R1** (Ubicuo) `ACTION_LABELS` deberá mostrar `adjustAllocation` como "Ajustar reparto".

### T5.2. Formulario de ajuste

- **T5.2-R1** (Opcional) Donde el usuario tenga `weighing:adjustAllocation` y el viaje esté `FINALIZADO`, el detalle del viaje deberá mostrar la acción "Ajustar reparto".
- **T5.2-R2** (Ubicuo) El formulario deberá mostrar una fila por entry con cliente, generador, residuo, kg declarados, kg asignados actuales y un campo de kg asignados nuevos prellenado con el valor actual.
- **T5.2-R3** (Estado) Mientras se editen los kg, el formulario deberá mostrar la suma asignada contra el neto del viaje y la diferencia.
- **T5.2-R4** (Estado) Mientras la suma no sea igual al neto, falte el motivo o algún valor sea 0 o menor, el botón de guardar deberá estar deshabilitado.
- **T5.2-R5** (Evento) Cuando el ajuste se guarde, la pantalla deberá cerrar el formulario, actualizar el detalle y la lista del viaje y mostrar un aviso de éxito.
- **T5.2-R6** (No deseado) Si el backend responde error, entonces el formulario deberá mostrar su mensaje y conservar lo escrito.
- **T5.2-R7** (Ubicuo) El formulario deberá funcionar en modo claro, oscuro y móvil.

---

## Fase 6 — Verificación

### T6.1. Prueba existente de permisos

- **T6.1-R1** (Ubicuo) `role-permissions.spec.ts` deberá esperar `adjustAllocation` en la lista `weighing` de admin y no en la de bascula.

### T6.2. Tipos, suite y lint

- **T6.2-R1** (Ubicuo) `pnpm check-types` y la suite existente de `apps/api` deberán pasar; el lint lo corre el usuario.

### T6.3. Pruebas del usuario

- **T6.3-R1** (Ubicuo) Las pruebas que defina el usuario deberán pasar.

### T6.4. Revisión manual

- **T6.4-R1** (Evento) Cuando el usuario revise un viaje compartido finalizado en local o QA, los criterios de aceptación 1 a 14 del spec deberán cumplirse.
