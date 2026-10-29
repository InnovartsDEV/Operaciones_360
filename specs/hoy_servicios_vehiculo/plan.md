# Plan: vista "Hoy" del conductor con todos los servicios del vehículo

Spec: [spec.md](./spec.md)

## Fase 1 — API: alcance por vehículo
- [x] 1.1 `DriverServiceScope` (`fixed-routes/domain/ports/scheduled-service.repository.port.ts`): agregar `vehicleIds: string[]`.
- [x] 1.2 `DriverPortalService.resolveContext`: resolver `vehicleIds` = `VehicleAssigned` activo y no borrado del conductor ∪ `FixedRoute.vehicleId` de sus rutas (sin duplicados).
- [x] 1.3 `driverScopeWhere` (`prisma-scheduled-service.repository.ts`): agregar `OR vehicleId IN vehicleIds` cuando la lista no esté vacía. Revisar que `findForDriverOnDate`, `findOwnService`, el avance de estado y la recolección usen ese scope.
- [x] 1.4 `findDriverUpcomingAdHoc`: incluir los puntuales futuros con `vehicleId IN vehicleIds`.
- [x] 1.5 Verificar que `confirmScheduling` → `scheduleAdHoc` siempre deja `WasteRequest.scheduledServiceId`. Reportar si hay un camino que no lo hace (sin consulta extra en Hoy).

## Fase 2 — API: origen del servicio
- [x] 2.1 `DriverServiceItem` agrega `origin: 'FIXED_ROUTE' | 'AD_HOC' | 'WASTE_REQUEST'`. El tipo va donde vive hoy (`@repo/shared` o local); reconstruir shared si aplica.
- [x] 2.2 `toItems`: calcular `origin` (`WASTE_REQUEST` si existe `WasteRequest` enlazada al servicio; si no, `sourceType`), sin N+1.

## Fase 3 — Frontend
- [x] 3.1 `apps/web/src/lib/driver-portal.ts`: tipo `DriverServiceItem` con `origin`.
- [x] 3.2 `DriverServiceCard.tsx`: badge de origen (Ruta fija / Puntual / Solicitud).
- [x] 3.3 `routes/conductor/hoy.tsx`: texto vacío "No hay servicios programados para tu vehículo hoy."

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` sin errores nuevos (sin specs nuevos; ajustar mocks existentes si cambian las firmas).
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–8.
