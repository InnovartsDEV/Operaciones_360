# Cierre automático de la solicitud al finalizar el pesaje

## Historia de usuario

Cuando una solicitud ya fue recolectada y pesada en planta, sigue en `PROGRAMADA` hasta que alguien del equipo la cierra a mano con "Cambiar estado". Mientras tanto, el cliente ve en la línea de tiempo del portal "Estamos cerrando tu servicio." y la solicitud puede quedar marcada como atrasada. Se necesita que la solicitud pase sola a `CERRADA` cuando termina el pesaje de su servicio, para que el cliente vea el paso "Completada" sin depender de una acción manual.

## Contexto técnico (estado actual)

- Estados: `WASTE_REQUEST_STATUS_TRANSITIONS` (`packages/shared/src/schemas/waste-request.ts`) ya permite `PROGRAMADA → CERRADA`. Hoy solo se hace a mano en `WasteRequestsService.changeStatus` (motivo obligatorio), desde el tablero (`waste-requests.tsx`, "Cambiar estado") o con la herramienta de IA.
- Una solicitud apunta a su servicio con `WasteRequest.scheduledServiceId`.
- Pesaje (`route-scheduling/disposal-trips`):
  - Al registrar la recolección, el servicio queda en `PENDIENTE_INGRESO` y se abre el viaje (`DisposalTrip`, `PENDIENTE_INGRESO`).
  - Al ingresar a báscula (peso 1), el viaje pasa a `EN_PLANTA` y sus servicios a `EJECUTADO` (`prisma-disposal-trip.repository.ts`). Cada servicio queda en un `DisposalTripEntry`.
  - Al registrar la salida (peso 2), `DisposalTripsService.registerExit` deja el viaje en `FINALIZADO` con `netWeight` y registra auditoría `disposalTrip.exitRegistered`.
  - Un vehículo con `requiresWeighing = false` no pasa por báscula: el servicio queda en `EJECUTADO` al registrar la recolección.
- Portal: el paso "Completada" de `apps/web/src/lib/portal-timeline.ts` se marca solo con `status === 'CERRADA'` y toma la fecha de `statusChangedAt`.
- Límites: `route-scheduling` avisa a `bioger-360` por puertos (por ejemplo, `SCHEDULED_SERVICE_CHANGE_PORT` → `WasteRequestScheduleSyncAdapter`). No importa código de `bioger-360`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Momento del cierre | Cuando el viaje de báscula que contiene el servicio de la solicitud queda `FINALIZADO` (peso 2 y peso neto registrados) |

## Decisiones adicionales (a validar si no convienen)

- **Solo desde `PROGRAMADA`**: se cierra solo si la solicitud está en `PROGRAMADA`. En cualquier otro estado (`CERRADA`, `RECHAZADA`, etc.) no se toca.
- **Vehículo sin pesaje**: si el vehículo no requiere pesaje, la solicitud se cierra al registrar el conductor la recolección, porque ese es el fin de su flujo.
- **Motivo y trazabilidad**: `statusReason` = "Cierre automático: pesaje finalizado (tiquete N.º <n>)" (o "Cierre automático: recolección registrada" sin pesaje). Se registra auditoría `wasteRequest.autoClosed` sin actor (`actorUserId: null`) con el viaje y el servicio.
- **Viaje compartido**: un viaje puede tener servicios de varias solicitudes; al finalizarlo se cierran todas las que estén en `PROGRAMADA`.
- **Fallo del cierre**: si el cierre falla, la salida de báscula queda registrada igual y el error se registra en el log. El cierre manual sigue disponible.
- **Sin aviso al cliente** en este spec: el cliente ve "Completada" en la línea de tiempo. Un aviso en la campana o por correo se puede agregar después reutilizando `ClientPortalNotification`.
- **Cierre manual**: se mantiene igual que hoy, con motivo obligatorio.

## Alcance funcional

### 1. Aviso de servicios finalizados (route-scheduling)
- Puerto nuevo `SERVICE_COMPLETION_PORT` en `route-scheduling/domain/ports/` con `onServicesCompleted({ organizationId, serviceIds, ticketNumber, reason })`.
- `DisposalTripsService.registerExit`, después de guardar la salida, llama al puerto con los `scheduledServiceId` de los entries del viaje.
- `DriverPortalService.recordCollection`, cuando el vehículo no requiere pesaje (servicio a `EJECUTADO`), llama al puerto con ese servicio.
- Los errores del puerto se registran en el log y no se propagan.

### 2. Cierre de solicitudes (bioger-360)
- Adaptador en `scheduling-integration` que delega en un método nuevo de `WasteRequestsService` (`closeForCompletedServices`): busca las solicitudes de esos servicios en `PROGRAMADA` y las pasa a `CERRADA` con `statusReason`, `statusChangedAt` y auditoría.
- Se usa una actualización condicionada al estado `PROGRAMADA` para que dos avisos seguidos no cierren dos veces ni pisen un cambio manual.

### 3. Portal y tablero
- Sin cambios de UI: el paso "Completada" del portal y el estado "Cerrada" del tablero salen del estado `CERRADA`.

## Fuera de alcance
- Notificar al cliente el cierre (campana o correo).
- Cerrar solicitudes de servicios ya pesados antes de este cambio (no hay migración de datos; se cierran a mano).
- Reabrir automáticamente si se anula o corrige un pesaje.
- Cierre de servicios de ruta fija (no tienen solicitud).

## Criterios de aceptación
1. Al registrar la salida de báscula de un viaje, cada solicitud en `PROGRAMADA` cuyo servicio está en ese viaje pasa a `CERRADA`.
2. La solicitud cerrada muestra el motivo "Cierre automático: pesaje finalizado (tiquete N.º <n>)" y queda en el registro de auditoría.
3. El cliente ve el paso "Completada" en la línea de tiempo del portal, con la fecha del cierre.
4. Una solicitud que no está en `PROGRAMADA` no cambia de estado.
5. Con un vehículo sin pesaje, la solicitud se cierra al registrar el conductor la recolección.
6. Si el cierre falla, la salida de báscula queda registrada igual.
7. El cierre manual desde "Cambiar estado" sigue funcionando igual.

## Archivos impactados (referencia)
- `apps/api/src/modules/route-scheduling/domain/ports/service-completion.port.ts` (nuevo)
- `apps/api/src/modules/route-scheduling/disposal-trips/application/disposal-trips.service.ts`
- `apps/api/src/modules/route-scheduling/driver-portal/application/driver-portal.service.ts`
- `apps/api/src/modules/bioger-360/scheduling-integration/` (adaptador y registro del puerto)
- `apps/api/src/modules/bioger-360/waste-requests/application/waste-requests.service.ts` (y su repositorio si hace falta la actualización condicionada)

## Pruebas esperadas
- Sin pruebas unitarias nuevas: actualizar solo las existentes que se rompan (`disposal-trips.service.spec.ts`, `driver-portal.service.spec.ts`) y verificar con `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint`.
- Verificación manual del usuario: llevar una solicitud hasta la salida de báscula y revisar el estado en el tablero y la línea de tiempo del portal; repetir con un vehículo sin pesaje.
