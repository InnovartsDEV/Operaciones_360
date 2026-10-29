# Plan — Tarifa negociada en la cotización

Spec: [`spec.md`](./spec.md) · Requisitos: [`tasks.md`](./tasks.md)

## Fase 1 — Datos y contratos compartidos

- [x] **T1.1** Prisma: `WasteRequestItem.listTariffValue`, `WasteRequest.listVehicleTariffValue` (`Decimal(14,2)` nullable) + migración que copia los valores aplicados actuales.
- [x] **T1.2** `@repo/shared`: `generateQuoteSchema` con `items[{ itemId, tariffValue }]` y `vehicleTariffValue`; entidades con `listTariffValue`/`listVehicleTariffValue`; `QuoteBreakdown` con `listValue`, `isNegotiated` y `adjustment`; permiso `wasteRequest:negotiateTariff` para `admin` y `comercial`.

## Fase 2 — Backend

- [x] **T2.1** Resolución de tarifas: `resolveItemPricing`/`resolveVehicleTariff` devuelven también el valor de lista y se persiste en create/submit/update.
- [x] **T2.2** `generateQuote`: valida permiso y valores, rechaza tarifa repetida con valores distintos, recalcula `lineValue`/`transportValue`/total, guarda `quotedValue`, exige observaciones si hay ajuste, audita antes/después.
- [x] **T2.3** Desglose: `buildQuoteBreakdown` con lista, negociado y ajuste; correo de cotización y respuestas del portal lo usan.
- [x] **T2.4** Propagación: `applyClientDecision` (aceptación) hace upsert en `ClienteTarifaResiduo`/`ClienteTarifaVehiculo` (sin vencimiento; `null` si vuelve a lista); el rechazo no toca nada.
- [x] **T2.5** Ajustar specs existentes afectados.

## Fase 3 — Frontend

- [x] **T3.1** `WasteRequestQuoteForm`: tabla editable por residuo y transporte, total sugerido vs. total cotizado, línea de ajuste, observación obligatoria con ajuste, campos de solo lectura sin el permiso.
- [x] **T3.2** Detalle de solicitud (interno) y portal: desglose con valor de lista, negociado y ajuste.

## Fase 4 — Verificación

- [x] **T4.1** `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`; `prisma migrate diff` sin drift.
- [ ] **T4.2** Revisión manual del usuario: cotizar con valores negociados y ajuste, aceptar en portal y ver la tarifa en la ficha del cliente, crear nueva solicitud y verificar el valor precargado, rechazar y verificar que no cambie el cliente.
