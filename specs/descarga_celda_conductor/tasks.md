# Requisitos EARS por tarea — Confirmación de descarga en celda

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos

### T1.1 Prisma y migración

- **T1.1-R1** (Ubicuo) El esquema deberá declarar el enum `DisposalUnloadSource` con los valores `CONDUCTOR` y `BASCULA`.
- **T1.1-R2** (Ubicuo) `DisposalTrip` deberá tener las columnas opcionales `unloaded_at`, `unloaded_source`, `unloaded_by_driver_id` (FK a `drivers`, `ON DELETE SET NULL`), `unloaded_by_member_id`, `unload_lat` y `unload_lng`.
- **T1.1-R3** (Ubicuo) `DisposalTripStatus`, el índice parcial `disposal_trips_open_vehicle_key` y las demás columnas de `DisposalTrip` no deberán cambiar.
- **T1.1-R4** (Evento) Cuando se aplique la migración, el sistema deberá asignar a los viajes en `EN_PLANTA` `unloaded_at = COALESCE(entry_at, now())` y `unloaded_source = 'BASCULA'`.
- **T1.1-R5** (Evento) Cuando se aplique la migración, el sistema no deberá modificar viajes en `PENDIENTE_INGRESO` ni `FINALIZADO`.
- **T1.1-R6** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración.

### T1.2 Contratos compartidos

- **T1.2-R1** (Ubicuo) `DisposalTrip` y `PlateLookupOpenTrip` deberán incluir `unloadedAt: string | null` y `unloadedSource: 'CONDUCTOR' | 'BASCULA' | null`.
- **T1.2-R2** (Ubicuo) `DriverDisposalTrip` deberá incluir `unloadedAt: string | null`.
- **T1.2-R3** (Ubicuo) `@repo/shared` deberá exportar un esquema Zod de confirmación del conductor con `lat` y `lng` opcionales y numéricos.
- **T1.2-R4** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2.1 Repositorio de viajes

- **T2.1-R1** (Ubicuo) El repositorio deberá mapear `unloadedAt` y `unloadedSource` en cada `DisposalTrip` que devuelve.
- **T2.1-R2** (Ubicuo) El repositorio deberá exponer `confirmUnload` que actualice el viaje solo si está en `EN_PLANTA` y `unloadedAt` es nulo, y devuelva el viaje actualizado o `null` si no se cumplió la condición.
- **T2.1-R3** (Ubicuo) `registerExit` del repositorio deberá exigir en la condición de actualización `status = EN_PLANTA` y `unloadedAt` no nulo.
- **T2.1-R4** (Ubicuo) La suite existente del repositorio deberá pasar (ajustando solo fixtures).

### T2.2 Báscula: confirmación y bloqueo de salida

- **T2.2-R1** (Evento) Cuando un usuario con `weighing:registerExit` llame `POST /api/weighing/trips/:id/unload` sobre un viaje `EN_PLANTA` sin confirmar, el sistema deberá guardar `unloadedAt = now`, `unloadedSource = BASCULA` y `unloadedByMemberId` del actor.
- **T2.2-R2** (Evento) Cuando la báscula confirme la descarga, el sistema deberá registrar auditoría `disposalTrip.unloadConfirmed` con `source: 'BASCULA'` y la placa.
- **T2.2-R3** (No deseado) Si el viaje no está en `EN_PLANTA`, entonces el sistema deberá responder 409 "Solo se puede confirmar la descarga de un viaje en planta.".
- **T2.2-R4** (No deseado) Si el viaje ya tiene descarga confirmada, entonces el sistema deberá responder 409 "La descarga de este viaje ya fue confirmada." sin modificar datos.
- **T2.2-R5** (No deseado) Si se registra el pesaje de salida de un viaje sin descarga confirmada, entonces el sistema deberá responder 409 "El conductor aún no confirma la descarga en celda." sin modificar datos.
- **T2.2-R6** (No deseado) Si el viaje no existe en la organización activa, entonces el sistema deberá responder 404.
- **T2.2-R7** (Ubicuo) La consulta por placa deberá devolver `unloadedAt` y `unloadedSource` del viaje abierto.
- **T2.2-R8** (Ubicuo) La suite existente de `disposal-trips` deberá pasar (ajustando fixtures de `registerExit` con `unloadedAt`).

### T2.3 Portal del conductor

- **T2.3-R1** (Evento) Cuando el conductor llame `POST /api/driver-portal/disposal/:tripId/unload` sobre un viaje `EN_PLANTA` sin confirmar de un vehículo de su alcance, el sistema deberá guardar `unloadedAt = now`, `unloadedSource = CONDUCTOR`, `unloadedByDriverId` y `unloadLat`/`unloadLng` si llegaron.
- **T2.3-R2** (Evento) Cuando el conductor confirme, el sistema deberá registrar auditoría `disposalTrip.unloadConfirmed` con `source: 'CONDUCTOR'`.
- **T2.3-R3** (No deseado) Si el viaje no pertenece a la organización del conductor o a un vehículo de su alcance, entonces el sistema deberá responder 404 "Viaje no encontrado.".
- **T2.3-R4** (No deseado) Si el viaje no está en `EN_PLANTA`, entonces el sistema deberá responder 409 "Solo puedes confirmar la descarga de un viaje en planta.".
- **T2.3-R5** (No deseado) Si el viaje ya tiene descarga confirmada, entonces el sistema deberá responder 409 "La descarga de este viaje ya fue confirmada." sin modificar datos.
- **T2.3-R6** (No deseado) Si `lat` o `lng` no son números válidos, entonces el sistema deberá responder 400.
- **T2.3-R7** (Ubicuo) `GET /api/driver-portal/disposal` deberá incluir `unloadedAt` en `trip`.
- **T2.3-R8** (Ubicuo) La suite existente de `driver-portal` deberá pasar.

---

## Fase 3 — Frontend

### T3.1 Banner del conductor

- **T3.1-R1** (Estado) Mientras el viaje esté en `EN_PLANTA` sin descarga confirmada, el banner deberá mostrar el botón "Confirmar descarga en celda" con alto mínimo de 44 px.
- **T3.1-R2** (Evento) Cuando el conductor toque el botón, el sistema deberá abrir un diálogo de confirmación con "Cancelar" y "Sí, confirmar".
- **T3.1-R3** (Evento) Cuando el conductor confirme, el sistema deberá enviar la ubicación si está disponible y confirmar igual si no lo está.
- **T3.1-R4** (Evento) Cuando la confirmación tenga éxito, el sistema deberá mostrar un toast, refrescar `driverPortalKeys.all` y cerrar el diálogo.
- **T3.1-R5** (Estado) Mientras el viaje esté en `EN_PLANTA` con descarga confirmada, el banner deberá mostrar "Descarga confirmada a las {hora}. Pasa por la báscula de salida." en lugar del botón.
- **T3.1-R6** (No deseado) Si la API responde error, entonces el sistema deberá mostrar el mensaje en un toast y refrescar los datos del portal.
- **T3.1-R7** (Estado) Mientras el estado sea `GO_TO_DISPOSAL` o `FINALIZADO`, el banner deberá verse igual que antes.

### T3.2 Báscula

- **T3.2-R1** (Estado) Mientras un viaje esté en `EN_PLANTA` sin descarga confirmada, la tabla y el modal de placa deberán mostrar el indicador "Esperando descarga".
- **T3.2-R2** (Estado) Mientras un viaje esté en `EN_PLANTA` sin descarga confirmada, el sistema no deberá ofrecer "Registrar pesaje vacío" y deberá ofrecer "Confirmar descarga" a usuarios con `weighing:registerExit`.
- **T3.2-R3** (Evento) Cuando el operador use "Confirmar descarga", el sistema deberá pedir confirmación indicando la placa y que quedará registrado a su nombre.
- **T3.2-R4** (Evento) Cuando la confirmación de báscula tenga éxito, el sistema deberá refrescar los viajes y ofrecer "Registrar pesaje vacío".
- **T3.2-R5** (Estado) Mientras un viaje tenga descarga confirmada, el detalle deberá mostrar "Descarga confirmada {hora} · por el conductor" o "· por báscula" según `unloadedSource`.
- **T3.2-R6** (No deseado) Si `registerExit` responde 409 por descarga pendiente, entonces el diálogo de pesaje vacío deberá mostrar el mensaje de la API.
- **T3.2-R7** (Ubicuo) Las acciones de pesaje lleno, tiquetes y detalle no deberán cambiar.

---

## Fase 4 — Verificación

### T4.1 Verificación automática

- **T4.1-R1** (Ubicuo) `pnpm check-types` no deberá presentar errores nuevos.
- **T4.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` no deberán presentar errores nuevos.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T4.2 Revisión manual

- **T4.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–7 del spec.
