# Plan: columna de cartera vencida en clientes

Spec: [spec.md](./spec.md)

## Fase 1 — Hook
- [x] 1.1 Crear `useClientsCartera` en `apps/web/src/hooks/use-clients-cartera.ts` (consulta por cliente, estado por `clientId`).

## Fase 2 — Tabla de clientes
- [x] 2.1 Agregar la columna "Cartera" en `clients.tsx` con estados cargando / Vencida / Al día / Sin verificar.
- [x] 2.2 Invalidar la consulta de cartera al sincronizar con Siesa.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types` y `pnpm lint` sin errores nuevos.
- [ ] 3.2 Revisión manual del usuario: criterios de aceptación 1–9.
