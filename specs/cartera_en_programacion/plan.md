# Plan: aviso de cartera vencida al programar servicios

Spec: [spec.md](./spec.md)

## Fase 1 — Backend: estado de cartera por cliente
- [x] 1.1 Agregar en `SiesaAccountStatementService` el método que valida el cliente de la organización y devuelve `{ hasOverdue, checkFailed }` sin detalle de facturas.
- [x] 1.2 Exponer `GET siesa/clients/:clientId/cartera-status` en `SiesaController`, sin permiso adicional a la organización activa.

## Fase 2 — Frontend: aviso en formularios
- [x] 2.1 Crear el hook `useClientCartera` en `features/scheduling/integration/client-cartera.ts`.
- [x] 2.2 Crear el componente `ClientCarteraNotice` con los estados Vencida / No se pudo verificar.
- [x] 2.3 Mostrar el aviso en `ScheduledServiceForm` y `ScheduledServiceEditForm`.
- [x] 2.4 Mostrar el aviso por parada y el resumen en `FixedRouteForm`.

## Fase 3 — Pruebas
- [x] 3.1 Pruebas unitarias del método de servicio.

## Fase 4 — Verificación
- [ ] 4.1 `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–10.
