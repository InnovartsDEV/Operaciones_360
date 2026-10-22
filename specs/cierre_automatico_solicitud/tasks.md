# Requisitos EARS por tarea — Cierre automático de la solicitud al finalizar el pesaje

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Aviso desde route-scheduling

### T1.1. Puerto

- **T1.1-R1** (Ubicuo) `route-scheduling/domain/ports/service-completion.port.ts` deberá declarar `SERVICE_COMPLETION_PORT` y `onServicesCompleted({ organizationId, serviceIds, ticketNumber, reason })`, con `reason` `'PESAJE_FINALIZADO' | 'RECOLECCION_SIN_PESAJE'`.
- **T1.1-R2** (Ubicuo) `route-scheduling` no deberá importar código de `bioger-360`.

### T1.2. Llamadas

- **T1.2-R1** (Evento) Cuando `registerExit` deje un viaje en `FINALIZADO`, el sistema deberá llamar `onServicesCompleted` con los `scheduledServiceId` de todos los entries del viaje y su número de tiquete.
- **T1.2-R2** (Evento) Cuando el conductor registre la recolección y el servicio quede en `EJECUTADO` porque el vehículo no requiere pesaje, el sistema deberá llamar `onServicesCompleted` con ese servicio y `ticketNumber: null`.
- **T1.2-R3** (No deseado) Si el puerto falla, entonces el sistema deberá registrar el error en el log y responder como si la salida o el registro hubieran sido normales.
- **T1.2-R4** (Opcional) Donde el puerto no esté registrado, el sistema deberá seguir funcionando sin cerrar solicitudes.

---

## Fase 2 — Cierre en bioger-360

### T2.1. Servicio de cierre

- **T2.1-R1** (Evento) Cuando se reciba el aviso, el sistema deberá pasar a `CERRADA` cada solicitud de la organización cuyo `scheduledServiceId` esté en la lista y cuyo estado sea `PROGRAMADA`.
- **T2.1-R2** (Ubicuo) La actualización deberá estar condicionada a `status = PROGRAMADA` en la misma escritura, para no cerrar dos veces ni pisar un cambio manual.
- **T2.1-R3** (Ubicuo) El sistema deberá guardar `statusChangedAt` y `statusReason` = "Cierre automático: pesaje finalizado (tiquete N.º <n>)" o "Cierre automático: recolección registrada", según `reason`.
- **T2.1-R4** (Evento) Cuando se cierre una solicitud, el sistema deberá registrar auditoría `wasteRequest.autoClosed` con `actorUserId: null`, el servicio y el número de tiquete.
- **T2.1-R5** (No deseado) Si una solicitud no está en `PROGRAMADA`, entonces el sistema no deberá modificarla.

### T2.2. Adaptador

- **T2.2-R1** (Ubicuo) `scheduling-integration` deberá registrar y exportar `SERVICE_COMPLETION_PORT` con un adaptador que delegue en `WasteRequestsService.closeForCompletedServices`.
- **T2.2-R2** (Ubicuo) El registro no deberá crear dependencias circulares entre módulos (la API debe arrancar).

---

## Fase 3 — Verificación

### T3.1. Verificación automática

- **T3.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados deberán terminar sin errores.
- **T3.1-R2** (Ubicuo) Solo se deberán actualizar las pruebas existentes que se rompan; no se escriben pruebas nuevas.

### T3.2. Revisión manual

- **T3.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–7 de la spec.
