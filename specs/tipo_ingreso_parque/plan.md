# Plan: Tipo de ingreso al parque

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Tipo compartido
- [x] 1.1 `@repo/shared`: `ParkEntryType`, `PARK_ENTRY_TYPE_LABEL`, `parkEntryTypeOf`; reemplazo de `PlateServiceOrigin`; campos `parkEntryType` / `parkEntryTypes` en las vistas de viaje, entrada e historial.

## Fase 2 — API
- [x] 2.1 Consulta de placa: servicios pendientes con `parkEntryTypeOf`.
- [x] 2.2 `toViews`: tipo por entrada y por viaje (incluidos los viajes sin entradas); historial del vehículo.
- [x] 2.3 Tiquete: `entryType` en `TicketData`, fila "Tipo de ingreso" en el PDF y dato en `ClientTripSummaryService`.

## Fase 3 — Web
- [x] 3.1 `PlateLookupPanel`: etiquetas nuevas en servicios pendientes e insignia en el historial.
- [x] 3.2 `WeighingTab`: columna, insignia en la tarjeta y en el detalle.
- [x] 3.3 Portal `pesajes.$tripId`: tipo de ingreso.

## Fase 4 — Verificación
- [x] 4.1 `pnpm check-types`, `pnpm --filter api test` (actualizando las pruebas existentes afectadas), `tsc` de web y lint de los archivos tocados sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–8.
