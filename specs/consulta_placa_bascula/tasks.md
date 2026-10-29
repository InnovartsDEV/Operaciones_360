# Requisitos EARS por tarea — Consulta por placa en báscula

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …

---

## Fase 1 — Contrato

### T1.1 Tipos y esquema compartidos

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar `PlateLookupResult` con `vehicle`, `openTrip`, `pendingServices`, `upcomingServices`, `lastWeighing` e `history`.
- **T1.1-R2** (Ubicuo) `vehicle` deberá incluir id, placa, nombre, tipo de vehículo, capacidad con unidad, `requiresWeighing`, `isActive` y conductores asignados.
- **T1.1-R3** (Ubicuo) Cada elemento de `pendingServices` deberá incluir los datos de `WeighingTripService` más `origin` (`RUTA_FIJA`, `PUNTUAL` o `SOLICITUD`).
- **T1.1-R4** (Ubicuo) El esquema de consulta deberá exigir `plate` no vacía (máx. 20 caracteres).

---

## Fase 2 — API

### T2.1 Consultas de viajes por vehículo

- **T2.1-R1** (Ubicuo) El repositorio deberá devolver el último viaje `FINALIZADO` de un vehículo ordenado por fecha de servicio y salida descendente.
- **T2.1-R2** (Ubicuo) El repositorio deberá devolver los últimos 10 viajes **finalizados** de un vehículo, de cualquier fecha, con sus entradas.
- **T2.1-R3** (Estado) Mientras el vehículo no tenga viajes finalizados, el último pesaje deberá ser `null`.

### T2.2 Consulta por placa

- **T2.2-R1** (Evento) Cuando se envíe `GET /api/weighing/plate-lookup?plate=…`, el sistema deberá normalizar la placa con `normalizePlate` y buscar el vehículo de la organización activa.
- **T2.2-R2** (No deseado) Si la placa no existe en la flota, entonces el sistema deberá responder 404 "La placa {placa} no está registrada en la flota.".
- **T2.2-R3** (Estado) Mientras el vehículo esté inactivo, el sistema deberá devolver la información con `isActive = false`.
- **T2.2-R4** (Evento) Cuando el vehículo tenga viaje abierto, `pendingServices` deberá contener sus servicios `PENDIENTE_INGRESO` con el mismo armado del detalle de viaje, incluidos cliente con NIT, manifiesto, tratamientos sugeridos y residuos habilitados.
- **T2.2-R5** (Ubicuo) `upcomingServices` deberá contener los servicios del vehículo de hoy (fecha de Bogotá) con estado `PROGRAMADO`, `CONFIRMADO`, `EN_RUTA` o `RECOLECTANDO`.
- **T2.2-R6** (Ubicuo) El endpoint deberá exigir el permiso `weighing:read` y no deberá crear ni modificar datos.

---

## Fase 3 — Frontend

### T3.1 Panel de consulta

- **T3.1-R1** (Ubicuo) `WeighingTab` deberá mostrar un campo "Consultar placa" arriba de la tabla, sin alterar la búsqueda existente de la tabla.
- **T3.1-R2** (Evento) Cuando el operador consulte una placa, el sistema deberá abrir un modal que muestre vehículo, tara, último pesaje, servicios pendientes, próximos servicios e historial colapsable.
- **T3.1-R3** (Estado) Mientras haya varios servicios pendientes, ninguno deberá venir marcado y el panel no deberá mostrar detalle de servicio.
- **T3.1-R3b** (Estado) Mientras haya un solo servicio pendiente, deberá venir marcado y su detalle deberá mostrarse.
- **T3.1-R3c** (Evento) Cuando el operador marque un servicio pendiente, el panel deberá mostrar solo los datos de ese servicio (cliente con NIT, generador, residuos, tratamientos permitidos, residuos habilitados, manifiesto) y la nota de que el pesaje cubre todos los pendientes del vehículo.
- **T3.1-R4** (Estado) Mientras no haya viaje abierto, el panel deberá mostrar "Sin servicios pendientes para esta placa hoy".
- **T3.1-R5** (Estado) Mientras el vehículo no tenga pesajes, tara y último pesaje deberán mostrar "Sin pesajes registrados".
- **T3.1-R6** (Estado) Mientras el vehículo esté inactivo, el panel deberá mostrar un aviso y ocultar las acciones.
- **T3.1-R7** (No deseado) Si la placa no está registrada, entonces el modal deberá mostrar el mensaje del API, y al cerrarlo el mensaje deberá desaparecer.
- **T3.1-R8** (Ubicuo) Los conductores deberán estar rotulados como del viaje, del servicio o asignado al vehículo, y la capacidad deberá mostrar su unidad o "sin unidad configurada".
- **T3.1-R9** (Ubicuo) El generador de un pendiente deberá indicar que es el cliente por defecto, y los residuos habilitados deberán listarse por código y nombre (hasta 12).

### T3.2 Acciones y enlace

- **T3.2-R1** (Evento) Cuando el viaje abierto esté `PENDIENTE_INGRESO` y el usuario tenga `weighing:registerEntry`, el panel deberá ofrecer "Registrar pesaje lleno", que abre el diálogo existente.
- **T3.2-R1b** (Estado) Mientras no haya un servicio marcado, "Registrar pesaje lleno" deberá estar deshabilitado.
- **T3.2-R2** (Evento) Cuando el viaje abierto esté `EN_PLANTA` y el usuario tenga `weighing:registerExit`, el panel deberá ofrecer "Registrar pesaje vacío", que abre el diálogo existente.
- **T3.2-R3** (Evento) Cuando el operador use "Ver en la tabla", la tabla deberá filtrarse por esa placa.

---

## Fase 4 — Verificación

### T4.1 Chequeos automáticos

- **T4.1-R1** (Ubicuo) `pnpm check-types`, lint web/api y `pnpm --filter api test` deberán terminar sin errores nuevos.

### T4.2 Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–10 del spec deberán cumplirse.
