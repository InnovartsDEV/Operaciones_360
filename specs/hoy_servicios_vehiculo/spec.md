# Vista "Hoy" del conductor: todos los servicios programados al vehículo

## Historia de usuario

El conductor usa la vista **Hoy** del portal (`/conductor/hoy`) para saber qué recolecciones hacer en el día y a dónde ir. Hoy solo ve los servicios asignados a él como conductor. Los servicios programados a su **vehículo** sin conductor asignado no aparecen, y entonces deja de atender recolecciones. La vista debe listar todo lo programado al vehículo del conductor para el día, venga de una **ruta fija**, de un **servicio puntual** o de una **solicitud de residuos**, e identificar el origen de cada uno.

## Contexto técnico (estado actual)

- Frontend: `apps/web/src/routes/conductor/hoy.tsx` (`DriverTodayPage`) consulta `driverTodayQueryOptions()` (`apps/web/src/lib/driver-portal.ts`, `GET /api/driver-portal/services/today`). Separa los servicios con `splitTodayServices` y pinta cada uno con `components/driver-portal/DriverServiceCard.tsx`.
- Backend: `driver-portal.controller.ts` (`@Roles(['driver'])`) llama a `DriverPortalService.getTodayServices`, que hace `resolveContext` → `servicesForDay` → `toLocatedItems`.
  - `resolveContext` arma `DriverServiceScope = { organizationId, driverId, fixedRouteIds }` desde el `Driver` activo y sus rutas fijas.
  - `servicesForDay` materializa las rutas fijas del día (`RouteScheduleService.materializeForDate`) y llama a `findForDriverOnDate`.
- Filtro actual (`driverScopeWhere`, `prisma-scheduled-service.repository.ts`): `driverId = conductor` **o** (`driverId IS NULL` **y** `fixedRouteId IN rutas del conductor`). No mira `vehicleId`.
- Modelo: `ScheduledService` es único para ruta fija y puntual (`sourceType: FIXED_ROUTE | AD_HOC`), con `vehicleId` obligatorio y `driverId` opcional. Las solicitudes enlazan su servicio mediante `WasteRequest.scheduledServiceId`.
- Conductor sin asignar: `ScheduledServicesService` asigna conductor automáticamente solo si el vehículo tiene exactamente una asignación activa en `VehicleAssigned`. Con 0 o 2+ asignaciones, o con conductor escrito como texto libre, el servicio queda con `driverId = null` y desaparece de Hoy.
- La relación conductor ↔ vehículo vive en `VehicleAssigned` (`isActive`, `deletedAt`) y en `FixedRoute.vehicleId`. `DriverPortalService` no usa `VehicleAssigned`.
- Las operaciones del conductor sobre un servicio (`findOwnService`, avance de estado, recolección) validan la pertenencia con ese mismo scope.

## Decisiones

| Tema | Decisión |
|---|---|
| Alcance | Servicios del día (no cancelados) cuyo `vehicleId` sea un vehículo del conductor, además de los que ya ve hoy |
| Vehículos del conductor | `VehicleAssigned` activo y no borrado del conductor, más `FixedRoute.vehicleId` de sus rutas fijas |
| Operación | El conductor puede abrir, avanzar estado y registrar recolección de cualquier servicio que vea en Hoy (mismo scope) |
| Varios conductores en un vehículo | Todos ven los mismos servicios y cualquiera puede operarlos (aceptado) |
| Origen visible | Cada tarjeta muestra el origen: **Ruta fija**, **Puntual** o **Solicitud** |
| Próximos | `services/upcoming` también incluye los puntuales futuros del vehículo |
| Solicitudes sin servicio | Una solicitud `PROGRAMADA` siempre debe tener `ScheduledService`. Si aparece una sin él, se corrige en su origen (programación), no con una consulta extra en Hoy |

## Alcance funcional

### Shared / tipos
- `DriverServiceItem` agrega `origin: 'FIXED_ROUTE' | 'AD_HOC' | 'WASTE_REQUEST'`. `WASTE_REQUEST` cuando el servicio tiene una `WasteRequest` enlazada.

### Backend
- `DriverServiceScope` agrega `vehicleIds: string[]`, resuelto en `resolveContext`.
- `driverScopeWhere` agrega `OR vehicleId IN vehicleIds`. Si `vehicleIds` está vacío, el filtro queda como hoy.
- `findDriverUpcomingAdHoc` usa el mismo criterio de vehículo.
- `toItems` calcula `origin`.

### Frontend
- `DriverServiceCard` muestra un badge de origen.
- Hoy cambia el texto vacío a "No hay servicios programados para tu vehículo hoy."
- Orden, separación (próximo / siguientes / completados) y banner de disposición sin cambios.

## Fuera de alcance
- Cambiar la autoasignación de conductor en `ScheduledServicesService`.
- Portal del cliente y vistas de administración.
- Notificaciones nuevas.

## Criterios de aceptación
1. Vehículo con 2 conductores asignados y un servicio puntual de hoy sin `driverId`: ambos conductores lo ven en Hoy.
2. Una solicitud `PROGRAMADA` para hoy en el vehículo aparece con el badge "Solicitud".
3. Una ruta fija de hoy del vehículo aparece con el badge "Ruta fija", aunque su conductor titular sea otro.
4. Un servicio de otro vehículo y de otro conductor no aparece.
5. Los servicios cancelados no aparecen.
6. El conductor puede abrir el detalle, avanzar estado y registrar recolección de los servicios nuevos visibles. Un servicio fuera del scope responde 404/403.
7. Un conductor sin vehículos asignados ve lo mismo que hoy.
8. "Próximos" incluye los puntuales futuros del vehículo.
