# Plan: tipo de residuo en servicios puntuales

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Datos y contrato compartido
- [x] 1.1 Prisma: modelo `ScheduledServiceWasteType` (`scheduled_service_waste_types`), relación en `ScheduledService`, migración y `prisma generate`.
- [x] 1.2 `@repo/shared`: `wasteTypeIds` en `createScheduledServiceSchema` y `updateScheduledServiceSchema`; `wasteTypes` en la entidad `ScheduledService`; tipo de opciones por cliente; export y reconstruir `@repo/shared`.

## Fase 2 — API
- [x] 2.1 Puerto `CLIENT_WASTE_TYPES_PORT` en `route-scheduling` y adaptador en `bioger-360/scheduling-integration` (tarifas vigentes del cliente → tipos con nombre).
- [x] 2.2 Repositorio: persistir/reemplazar tipos de forma atómica y devolverlos en las lecturas (`route-schedule`, detalle, `findById`).
- [x] 2.3 `ScheduledServicesService.scheduleAdHoc`: validar tipos contra el puerto (omitir en origen solicitud) y persistir.
- [x] 2.4 `ScheduledServicesService.update`: reemplazo de tipos, bloqueo en servicios de solicitud, revalidación por cliente/fecha, sin notificación por cambio solo de tipos.
- [x] 2.5 Endpoint `GET /scheduled-services/client-waste-types` y DTO/Zod de `create`/`update` con `wasteTypeIds`.
- [x] 2.6 `waste-requests.service.ts`/`confirmScheduling`: pasar los tipos de los ítems de la solicitud al agendar.
- [x] 2.7 `driver-portal`: exponer tipos planeados del servicio.
- [x] 2.8 Notificaciones: tipos en payload `kind: 'SERVICIO'`, adaptador de correo y plantillas del módulo `mail`.
- [x] 2.9 Specs unitarios (service, adaptador, driver-portal, plantilla).

## Fase 3 — Frontend
- [x] 3.1 `useClientWasteTypes(clientId, serviceDate)` y query key en `features/scheduling/api`.
- [x] 3.2 `ScheduledServiceForm`: selector múltiple, obligatorio, limpieza al cambiar cliente/fecha, mensaje de vacío.
- [x] 3.3 `ScheduledServiceEditForm`: selector en puntual nativo, bloqueado con nota en solicitud, oculto en ruta fija.
- [x] 3.4 `/route-schedule` y detalle: mostrar tipos de residuo.
- [x] 3.5 `ScheduledServiceResultForm` y `CollectionRecordDialog`: precargar filas con tipos planeados.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–13.
