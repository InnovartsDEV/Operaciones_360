# Plan: liquidación mensual de clientes (fase 1)

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Modelo de datos
- [ ] 1.1 Enums `LiquidationStatus` y `LiquidationLineType`; modelos `Liquidation` y `LiquidationLine` en `schema.prisma`.
- [ ] 1.2 Migración con índices únicos parciales (un `BORRADOR` por cliente y mes; una línea activa por `disposalTripEntryId`).

## Fase 2 — Shared
- [ ] 2.1 Schemas Zod de liquidación, línea, DTOs y resumen de generación en `packages/shared`.
- [ ] 2.2 Recurso `liquidation` en `access-control.ts` y asignación a roles.

## Fase 3 — Dominio
- [ ] 3.1 `calcularLiquidacion` pura: selección de versión vigente, conversión de unidad, valor, pendientes.
- [ ] 3.2 Pruebas unitarias del cálculo.

## Fase 4 — Aplicación e infraestructura
- [ ] 4.1 Puertos y adaptador Prisma (repositorio, entries liquidables, versiones de tarifa).
- [ ] 4.2 `LiquidationsService.generar` con transacción por cliente y resumen.
- [ ] 4.3 `recalcular` y líneas manuales.
- [ ] 4.4 `aprobar` con revisión de cartera y `anular`.
- [ ] 4.5 `LiquidationsController`, permisos, auditoría y registro del módulo.
- [ ] 4.6 Pruebas unitarias del servicio.

## Fase 5 — Frontend
- [ ] 5.1 Ruta `/liquidations` con tabla y filtros + entrada en la navegación.
- [ ] 5.2 Diálogo de generación con resumen.
- [ ] 5.3 Detalle con líneas, pendientes, líneas manuales y acciones.

## Fase 6 — Verificación
- [ ] 6.1 `check-types`, `lint` y `test` sin errores nuevos.
- [ ] 6.2 Revisión manual del usuario: criterios de aceptación 1–14.
