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
- **Choque con la ruta en la fecha nueva** (409 "La ruta ya atiende a este cliente el {fecha}. Exclúyelo primero para mover este servicio."):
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

## Criterios de aceptación
1. Un servicio de ruta fija `PROGRAMADO`/`CONFIRMADO` permite cambiar la fecha a hoy o una fecha futura.
2. Tras moverlo de D1 a D2 y recargar ambas semanas, el servicio aparece solo en D2, con el mismo número de servicio, y D1 no se regenera.
3. Si la ruta ya atiende a ese cliente en D2 (servicio existente o día de ruta sin exclusión), responde 409 y no cambia nada.
4. Mover un servicio de vuelta a su día original elimina la exclusión automática y no genera duplicados.
5. Una fecha pasada o igual a la actual del servicio se rechaza con 400.
6. Si el vehículo tiene choque de horario en D2, responde 409 con el mensaje de choque.
7. El conductor y la tripulación reciben notificación de modificación con la nueva fecha.
8. El portal del conductor y la báscula ven el servicio en D2.
9. La fila y el detalle del servicio muestran "Reprogramado desde D1".
10. El cliente sigue sin poder cambiarse en servicios de ruta fija.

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
- `pnpm check-types`, lint web/api, `pnpm --filter api test`.
- Revisión manual del usuario.
