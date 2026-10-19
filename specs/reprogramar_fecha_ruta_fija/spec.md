# Reprogramar la fecha de un servicio de ruta fija

## Historia de usuario

En "Programación semanal" se puede editar un servicio (`ScheduledServiceEditForm`), pero en los servicios de **ruta fija** la fecha está bloqueada: para moverlos de día hay que excluir y crear un puntual, perdiendo el número de servicio, la ruta y la tripulación. Se necesita poder cambiar la fecha de un servicio de ruta fija específico (un solo día de un cliente), sin romper la lógica de exclusiones ni que la ruta vuelva a generar el servicio en el día original.

> Este spec reemplaza la decisión "Fecha en ruta fija: no editable" de `specs/edicion_programacion_semanal/spec.md`. El resto de esa spec sigue vigente.

## Contexto técnico (estado actual)

- `ScheduledService` de ruta fija se **materializa** en `RouteScheduleService.materializeForDate`: por cada ruta activa del día de la semana dentro de su vigencia (`findActiveByWeekday`) y cada parada no excluida (`RouteExclusion` de esa fecha), `upsert` por la clave única `(fixedRouteStopId, serviceDate)`. Si ya existe la fila, la devuelve sin tocarla.
- `RouteExclusion` (`fixedRouteStopId`, `date`, `reason`, único por par). `excludeService` crea la exclusión y borra el servicio de esa parada/fecha; rechaza si ya hay recolección registrada.
- `ScheduledServicesService.update` (`scheduled-services.service.ts`): rechaza `serviceDate` y `clientId` en ruta fija con 400. Para los demás valida estado (`PROGRAMADO`/`CONFIRMADO`), choque de horario del vehículo excluyendo el propio servicio, y notifica `MODIFICACION` cuando cambia la fecha.
- `ScheduledServiceEditForm.tsx`: `dateLocked` para ruta fija.
- Portal del conductor, ruta planeada, báscula (`ensureOpenTrip`) y servicios atrasados leen `ScheduledService` por `serviceDate`: un servicio movido aparece automáticamente en el día nuevo.

## Problema de negocio a resolver

Si solo se cambia `serviceDate` de D1 a D2:
1. Al volver a cargar la semana de D1, `materializeForDate(D1)` no encuentra fila `(parada, D1)` y **crea un servicio nuevo** → duplicado.
2. Si la ruta también atiende a ese cliente en D2, choca con la clave única `(parada, D2)`, o la materialización de D2 "absorbe" el servicio movido sin que nadie lo note.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Qué se mueve | La misma fila `ScheduledService` (conserva número, ruta, parada, tripulación) |
| Día original | Queda excluido automáticamente con motivo "Reprogramado al …" |
| Choque en la nueva fecha | Si la ruta ya atiende esa parada ese día (servicio existente o que se materializaría), 409; el usuario debe excluir primero el otro |

## Decisiones adicionales (a validar si no convienen)

- **Vínculo de exclusión automática**: `RouteExclusion` gana `rescheduledServiceId String? @db.Uuid` (FK a `ScheduledService`, `onDelete: SetNull`). Distingue exclusiones automáticas de manuales y permite deshacer.
- **Fecha nueva válida**: distinta de la actual y mayor o igual a hoy (zona Bogotá). No se exige que sea día de la ruta ni que esté dentro de la vigencia de la ruta (es un ajuste puntual).
- **Choque con la ruta en la fecha nueva** (409, mensaje de M5; si es otro servicio de la parada, mensaje de M16):
  - existe un `ScheduledService` con `(parada, fecha nueva)`, en cualquier estado; o
  - la ruta está activa ese día de la semana, dentro de su vigencia, y la parada no tiene exclusión para esa fecha (se materializaría).
- **Volver al día original**: si la fecha nueva tiene una exclusión automática con `rescheduledServiceId` = este servicio, se borra esa exclusión y no hay choque. Si tiene una exclusión **manual**, se permite el movimiento y la exclusión se conserva (impide que la ruta regenere otro servicio).
- **Movimientos encadenados** (D1→D2→D3): se crea exclusión automática en D2 solo si la ruta atendería esa parada ese día; la de D1 se conserva.
- **Atomicidad**: actualización de fecha + alta/baja de exclusiones en una transacción, con el chequeo de estado editable. Violación de la clave única `(parada, fecha)` por concurrencia → 409 con el mismo mensaje.
- **Exclusión del día original ya existente**: si ya había exclusión manual en D1 (caso raro), no se duplica.
- **Excluir el servicio movido** con la acción "Excluir": sigue funcionando igual (crea exclusión en D2 y borra el servicio). La exclusión automática de D1 se conserva, así el cliente queda sin servicio esa semana, que es lo que pidió el usuario.
- **Indicador en la UI**: `ScheduleServiceRow` gana `rescheduledFrom: string | null` (fecha original, derivada de la exclusión automática). La fila muestra badge "Reprogramado desde {fecha}" y el detalle lo indica.
- **Notificación**: la existente `MODIFICACION` (cambio de fecha) a conductor y tripulación.
- **Auditoría**: la ya existente en `PATCH /scheduled-services/:id`; además el `metadata` incluye fecha anterior y nueva.
- **Cliente**: sigue bloqueado en ruta fija.
- **Permiso**: `scheduledService:update` (sin permiso nuevo).

## Alcance funcional

### 1. Datos
- Migración Prisma: `route_exclusions.rescheduled_service_id` (nullable, FK, índice).

### 2. API
- `ScheduledServicesService.update`: permitir `serviceDate` en ruta fija con las validaciones anteriores (fecha válida, choque con la ruta, choque de horario del vehículo ya existente).
- Repositorio: operación transaccional "reprogramar servicio de ruta fija" (actualiza fecha, crea exclusión automática en el día original si corresponde, borra la exclusión automática del día destino si es de este servicio).
- Chequeo de "la ruta atendería esta parada en la fecha" reutilizando la regla de `findActiveByWeekday` + exclusiones.
- Listado de programación y detalle: `rescheduledFrom`.
- Mensaje 400 de "La fecha y el cliente no se pueden editar…" pasa a cubrir solo el cliente.

### 3. UI
- `ScheduledServiceEditForm`: fecha editable en ruta fija (mínimo hoy) con nota "El día original quedará excluido de la ruta"; manejo del 409 de choque con la ruta.
- `route-schedule.tsx` y `ScheduleServiceDetailDialog.tsx`: badge "Reprogramado desde …".

## Fuera de alcance
- Mover todos los servicios de una ruta o de un día (edición masiva).
- Permitir dos servicios de la misma parada el mismo día.
- Cambiar los días o la vigencia de la ruta fija.
- Mover servicios en estados distintos de `PROGRAMADO`/`CONFIRMADO`.
- Pantalla para listar o borrar exclusiones.
- Validar choque de horario del conductor o la tripulación en la fecha nueva (hoy ningún servicio, puntual o de ruta, lo valida; solo el vehículo).
- Advertir si el cliente tiene servicios de otras paradas o rutas en la fecha nueva (la regla es por parada).
- Exigir estado a "Registrar resultado" (`recordResult`), que hoy guarda resultado sin validar ni cambiar estado. Comportamiento previo; aquí solo se protege la reprogramación y la exclusión.

## Mitigación de hallazgos (revisión 2026-10-16)

Revisión del código sin commit contra 15 hallazgos reportados. Resultado:

| # | Hallazgo | Veredicto | Mitigación |
|---|---|---|---|
| 1 | "Excluir" un servicio movido a un día con exclusión manual | Real: 409 en inglés "already excluded", el servicio queda vivo en un día excluido | M2 |
| 2 | `rescheduledFrom` ambiguo en movimientos encadenados | Parcial: la regla actual (exclusión automática más antigua) es correcta salvo al volver al día original tras una cadena | M4 |
| 3 | Carrera materialización ↔ movimiento/exclusión | Real: `materializeForDate` lee exclusiones una vez y hace `upsert` parada por parada; si el movimiento o la exclusión hace commit en medio, se crea un duplicado en D1. `excludeService` además no es transaccional | M1, M2 |
| 4 | Reprogramaciones concurrentes | Parcial: la segunda falla con P2002 y un mensaje engañoso, o gana en silencio si D1 no es día de ruta | M3 |
| 5 | Mover servicio con recolección registrada | Parcial: viaje de báscula no aplica (solo `PENDIENTE_INGRESO`), pero `recordResult` deja servicios `PROGRAMADO` con resultado | M3, M2 |
| 6 | Zona horaria | Ya resuelto (`todayInBogota` / `bogotaTodayDate`, fechas `YYYY-MM-DD`) | — |
| 7 | Mensaje dice "cliente", valida "parada" | Real (texto) | M5 |
| 8 | Choque de conductor/tripulación | Fuera de alcance (ver arriba) | — |
| 9 | Hora al mover | Se define abajo | Decisión |
| 10 | Servicio atrasado movido a hoy | Funciona, sin prueba | M6 |
| 11 | Criterio 5 ambiguo | Real (texto) | Criterio 5 reescrito |
| 12 | Deshacer después de que D1 pasó | Bloqueado por "≥ hoy"; la UI no lo ofrece (`minDate`) | Decisión |
| 13 | Notificación dentro de la transacción | Ya resuelto: se envía después del commit con `Promise.allSettled` | — |
| 14 | N+1 en `rescheduledFrom` | Ya resuelto: una consulta `IN (ids)` por listado | — |
| 15 | La materialización "absorbe" el servicio movido | Funciona (`upsert` devuelve la fila existente), sin prueba | M6 |

### Bugs confirmados en pruebas (QA 2026-10-16)

| QA | Sev. | Bug | Causa | Mitigación |
|---|---|---|---|---|
| 1 | Alta | No se puede excluir un servicio movido a un día con exclusión manual (409 "This service is already excluded…") | `excludeService` rechaza si ya hay exclusión, aunque exista servicio | M2 |
| 2 | Alta | La UI no muestra los mensajes de negocio (409 → "ya existe un registro con esos datos", 400 → "Revisa los datos ingresados") | `translateApiMessage` (`apps/web/src/lib/i18n-errors.ts`) solo deja pasar `SAFE_MESSAGE_PATTERNS`; ningún mensaje de edición/reprogramación/exclusión de servicios está ahí (tampoco el choque de horario del vehículo) | M7 |
| 3 | Media | `serviceDate: "2026-11-31"` se acepta y queda 01/12/2026 | `updateScheduledServiceSchema.serviceDate` es `z.string().min(1)` y `parseDateOnly` usa `new Date(...)`, que desborda días inexistentes | M8 |
| 4 | Media | "Excluir" reintenta 3 veces un 409 (4 POST, ~8 s, la tarjeta desaparece y reaparece) | `retry: 3` fijo en los `setMutationDefaults` de `features/scheduling/api/mutations.ts` (excluir, cancelar, reasignar, prioridad, activar ruta) | M9 |
| 5 | Media | El perdedor de dos PATCH simultáneos recibe "La ruta ya atiende a este cliente el 24/10" (día que no es de ruta) | P2002 de la exclusión de origen se traduce como choque con la ruta | M3 |
| 6 | Baja | El error del formulario de edición queda fuera de la vista | El `Alert` de `save.error` está arriba del formulario y el botón abajo | M10 |

### Decisiones de la mitigación

- **Lock por parada (M1)**: toda operación que crea/borra servicios o exclusiones de una parada toma `pg_advisory_xact_lock(hashtext('fixed-route-stop:' || <parada>))` dentro de su transacción: `upsert` de materialización, reprogramación y exclusión. El `upsert` de materialización vuelve a verificar la exclusión `(parada, fecha)` **después** del lock y, si existe, no crea nada (devuelve `null`). El prefiltro con `findExcludedStopIds` se conserva como optimización.
- **Exclusión transaccional (M2)**: `excludeService` pasa a una operación de repositorio en una transacción con el lock:
  - servicio con recolección registrada (estado completado **o** resultado guardado) → 409 "No se puede excluir un servicio que ya tiene la recolección registrada.";
  - ya hay exclusión y existe servicio en `(parada, fecha)` → se borra el servicio y se devuelve la exclusión existente (sin error);
  - ya hay exclusión y no hay servicio → 409 "Este servicio ya está excluido para esa fecha.";
  - si no → crea la exclusión y borra el servicio.
- **Reprogramación (M3)**, dentro de la transacción y después del lock, antes de tocar exclusiones:
  - el servicio debe seguir en `(fecha origen, estado editable)`; si no → 409 "El servicio cambió mientras lo editabas. Recarga e intenta de nuevo." (bloqueo optimista por `serviceDate`);
  - si tiene resultado guardado → 409 "No se puede mover un servicio que ya tiene la recolección registrada.".
- **Regla de `rescheduledFrom` (M4)**: es la fecha original = la exclusión automática **más antigua** del servicio. Al mover un servicio a su fecha original (la exclusión automática de destino es la más antigua del servicio), se borra esa exclusión y las demás exclusiones automáticas del servicio se **desvinculan** (`rescheduledServiceId = null`, conservan motivo): siguen bloqueando esos días (no aparecen servicios fantasma, incluso en fechas pasadas) y el badge desaparece.
- **Mensaje de choque (M5)**: "La ruta ya tiene programada esta parada el {fecha}. Exclúyela primero para mover este servicio."
- **Mensajes visibles (M7)**: los mensajes de negocio de editar, reprogramar y excluir servicios se definen como constantes en `@repo/shared` (como `DRIVER_SERVICE_STALE_STATUS_MESSAGE`); la API los usa y `SAFE_MESSAGE_PATTERNS` los deja pasar (regex por prefijo en los que llevan fecha o datos). Cubre: fecha pasada, fecha igual a la actual, servicio sin parada, choque con la parada, servicio cambiado, servicio con recolección (mover y excluir), ya excluido, choque de horario del vehículo, estado no editable, cliente no editable en ruta fija y fecha inválida.
- **Fecha de calendario estricta (M8)**: `serviceDate` (crear y editar servicio) valida en Zod el formato `AAAA-MM-DD` y que la fecha exista. `parseDateOnly` rechaza fechas que no sobreviven el ida y vuelta (`2026-11-31`, `2026-02-30`) con 400 "La fecha no es válida." — aplica a todos sus usos.
- **Reintentos (M9)**: las mutaciones de programación reintentan solo errores transitorios (sin conexión, 5xx), hasta 3 veces; un 4xx falla de inmediato y revierte el cambio optimista.
- **Error visible (M10)**: el error de guardado del formulario de edición se muestra justo encima de los botones del pie, con `role="alert"`.
- **Hora (hallazgo 9)**: al mover se conserva `pickupTime`; el usuario puede cambiarla en el mismo formulario. El choque de horario del vehículo se valida con la fecha y hora finales.
- **Deshacer (hallazgo 12)**: volver al día original solo es posible mientras sea hoy o futuro. Si ya pasó, el servicio se queda donde está; no se ofrece "deshacer" en la UI.

### Bugs confirmados en pruebas (QA 2026-10-19)

| QA | Sev. | Bug | Causa | Mitigación |
|---|---|---|---|---|
| 7 | Media | El choque de horario del vehículo ignora los servicios de ruta fija: SRV-000016 (ruta fija) movido al 29/10 08:00 con SRV-000005 (ruta fija, DEMO123, 08:00) → 200 | `VehicleAvailabilityService.findTimeConflict` (y `checkAvailability`) solo compara contra servicios `AD_HOC` | M11 |
| 8 | Media-baja | El mensaje de choque del vehículo muestra el UUID ("la recolección 01a1545f-…") en vez de SRV-000035 | `findConflictAmong` usa `label ?? id`; los puntuales sin etiqueta caen al id | M12 |
| 9 | Baja | Solo hay choque con hora exacta (08:00 vs 08:15 pasa); `durationMinutes` se envía pero vuelve `null` | Regla actual por igualdad de `pickupTime`; `durationMinutes` no está en los esquemas y Zod lo descarta | Decisión (M13) |
| 10 | Baja | Fecha inválida responde "serviceDate: La fecha no es válida."; con `serviceDate: null` el mensaje sale en inglés | El pipe global de Zod antepone la ruta a cada issue (formato que la web ya traduce); `calendarDateSchema` no define mensaje para tipo inválido | M14 |
| 11 | Baja | Excluir B en un día con la exclusión automática de A reutiliza esa exclusión: se pierde el motivo y, cuando A vuelve a su día, la exclusión se borra y el cliente recupera el servicio | `excludeStopOnDate` devuelve la exclusión existente sin convertirla en manual | M15 |
| 12 | Baja | Con B en el día original de A, A recibe "La ruta ya tiene programada esta parada el 26/10…" aunque lo que hay es otro servicio movido | El choque por servicio existente usa el mismo mensaje que el choque con la ruta | M16 |
| 13 | Baja | `GET /route-schedule/week` no devuelve `rescheduledFrom`; la lista y el detalle sí | `getWeek` devuelve servicios del repositorio sin el enriquecimiento de `schedule-services.service.ts` | M17 |

### Decisiones de la mitigación (QA 2026-10-19)

- **Choque con ruta fija (M11)**: el choque de horario del vehículo compara contra todos los servicios del vehículo en la fecha (puntuales y de ruta fija) que tengan `pickupTime`, excluyendo el propio servicio y, en solicitudes, los de la misma solicitud. Aplica a crear y editar servicios y a `checkAvailability`.
- **Nombre del servicio en el choque (M12)**: el mensaje nombra el `serviceNumber` (`SRV-000035`); si no tiene, la etiqueta; nunca el UUID.
- **Regla de choque (M13)**: se mantiene el choque por **misma hora exacta**. El solapamiento por duración queda fuera de alcance (spec aparte); `durationMinutes` no se acepta en crear/editar servicio.
- **Fecha inválida (M14)**: se conserva el formato de errores de validación `campo: mensaje` del pipe global (la web lo traduce a la etiqueta del campo). `calendarDateSchema` usa "La fecha no es válida." también cuando el valor no es texto (`null`, número), sin mensajes en inglés.
- **Exclusión sobre exclusión automática ajena (M15)**: al excluir un servicio en un día cuya exclusión es automática (de este u otro servicio), la exclusión se vuelve **manual**: `rescheduledServiceId = null` y toma el motivo indicado (si no hay motivo, conserva el actual). El servicio dueño pierde el badge si era su exclusión más antigua. Si ese servicio vuelve después a ese día, se permite como con cualquier exclusión manual y la exclusión se conserva.
- **Mensaje de choque con otro servicio (M16)**: si en la fecha nueva ya hay otro servicio de la misma parada → 409 "Ya hay otro servicio de esta parada el {dd/mm/aaaa} ({SRV-…}). Muévelo o exclúyelo primero." El mensaje de M5 queda solo para el día que la ruta materializaría.
- **`rescheduledFrom` en la semana (M17)**: cada servicio de `GET /route-schedule/week` (y del día, `GET /route-schedule`) incluye `rescheduledFrom` calculado en lote, igual que la lista.

### Pregunta: ¿el conductor ve lo editado?

Sí, el portal del conductor lee `ScheduledService` directamente (sin copia): fecha, hora, vehículo, conductor, tripulación, etiqueta y carga se ven al recargar o volver a la pestaña (`refetchOnWindowFocus`, sin sondeo periódico en "Hoy"/"Próximos"). Solo los cambios operativos (fecha, hora, vehículo, conductor) envían notificación `MODIFICACION`; si cambia el conductor, el anterior recibe la desasignación. Limitación conocida: "Próximos" solo lista puntuales (`findDriverUpcomingAdHoc`), así que un servicio de ruta fija movido aparece al conductor el día nuevo en "Hoy", no antes.

## Criterios de aceptación
1. Un servicio de ruta fija `PROGRAMADO`/`CONFIRMADO` permite cambiar la fecha a hoy o una fecha futura.
2. Tras moverlo de D1 a D2 y recargar ambas semanas, el servicio aparece solo en D2, con el mismo número de servicio, y D1 no se regenera.
3. Si la ruta ya tiene programada esa parada en D2 (servicio existente o día de ruta sin exclusión), responde 409 con el mensaje de M5 y no cambia nada.
4. Mover un servicio de vuelta a su día original elimina la exclusión automática y no genera duplicados.
5. Una fecha anterior a hoy (zona Bogotá) o igual a la fecha que el servicio tiene actualmente se rechaza con 400.
6. Si el vehículo tiene otro servicio (puntual o de ruta fija) a la misma hora exacta en D2, responde 409 con el mensaje de choque, que nombra el número de servicio.
7. El conductor y la tripulación reciben notificación de modificación con la nueva fecha.
8. El portal del conductor y la báscula ven el servicio en D2.
9. La fila y el detalle del servicio muestran "Reprogramado desde D1".
10. El cliente sigue sin poder cambiarse en servicios de ruta fija.
11. Excluir un servicio movido a un día con exclusión manual borra el servicio, conserva la exclusión y no muestra error.
12. Si se carga la semana de D1 mientras se mueve o se excluye un servicio de D1, no aparece un servicio duplicado en D1.
13. Un servicio con resultado de recolección guardado no se puede mover (409) ni excluir (409).
14. Si dos usuarios mueven el mismo servicio a la vez, uno gana y el otro recibe 409 "El servicio cambió…"; no quedan exclusiones automáticas huérfanas.
15. Tras D1→D2→D3 y volver a D1, el servicio no muestra badge y ningún otro día queda con exclusión automática vinculada.
16. Un servicio atrasado (D1 ya pasó, sigue `PROGRAMADO`) se puede mover a hoy: deja de figurar como atrasado y D1 no se regenera.
17. Si la ruta pasa a atender el día al que se movió un servicio, la materialización no crea duplicado ni modifica el servicio movido.
18. Los mensajes de negocio de editar, reprogramar y excluir (400 y 409) se ven tal cual en la UI, no los genéricos.
19. Una fecha inexistente (`2026-11-31`) o que no sea texto se rechaza con 400 y el issue "serviceDate: La fecha no es válida." sin cambios.
20. Un 4xx al excluir, cancelar, reasignar, cambiar prioridad o activar una ruta se muestra de inmediato, sin reintentos, y la tarjeta vuelve a su estado.
21. El error de guardado del formulario de edición queda visible junto a los botones.
22. Crear o editar un servicio (puntual o de ruta fija) a la misma hora y vehículo que un servicio de ruta fija responde 409.
23. El mensaje de choque de horario nunca muestra un UUID.
24. Excluir un servicio en un día con la exclusión automática de otro servicio deja esa exclusión como manual con el motivo indicado; si el otro servicio vuelve a ese día, la exclusión se conserva.
25. Mover un servicio a un día donde está otro servicio de la misma parada responde 409 con el mensaje de M16.
26. La vista semanal muestra el badge "Reprogramado desde …" igual que la lista.

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma` + migración
- `apps/api/src/modules/route-scheduling/scheduled-services/application/scheduled-services.service.ts` (+ spec)
- `apps/api/src/modules/route-scheduling/fixed-routes/domain/ports/` (`scheduled-service.repository.port.ts`, `route-exclusion.repository.port.ts`, `fixed-route.repository.port.ts`)
- `apps/api/src/modules/route-scheduling/fixed-routes/infrastructure/persistence/` (repositorios Prisma)
- `apps/api/src/modules/route-scheduling/fixed-routes/application/schedule-services.service.ts`, `route-schedule.service.ts`
- `packages/shared/src/entities/schedule-services.ts`
- `apps/web/src/features/scheduling/components/ScheduledServiceEditForm.tsx`, `ScheduleServiceDetailDialog.tsx`, `apps/web/src/routes/route-schedule.tsx`

## Pruebas esperadas
- Unit: mover a día sin ruta, a día de ruta (409), a día con servicio existente (409), volver al original, movimiento encadenado, fecha pasada, exclusión manual en destino, concurrencia P2002 → 409, materialización de D1 tras mover no duplica.
- Mitigación: lock + re-verificación en `upsert` (exclusión creada entre prefiltro y `upsert` → no crea), exclusión con manual existente, exclusión con resultado, movimiento con resultado, movimiento con fecha origen obsoleta (409), vuelta al original tras cadena (desvincula), atrasado a hoy, absorción por cambio de días de la ruta.
- `pnpm check-types`, lint web/api, `pnpm --filter api test`.
- Revisión manual del usuario.
