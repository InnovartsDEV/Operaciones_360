# Plan: Tara obligatoria por vehículo y peso lleno declarado en kg

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Tara obligatoria
- [x] 1.1 `@repo/shared`: regla `vehicleNeedsTare` sin depender del pesaje de salida, mensaje nuevo y tara obligatoria al crear (Bioger y cliente).
- [x] 1.2 API: validación en `VehiclesService` y `ClientFleetService` (crear/editar) y parámetro `taraKg` en la herramienta de IA.
- [x] 1.3 Báscula (API): `registerEntry` bloquea cualquier vehículo sin tara.
- [x] 1.4 Web: tara obligatoria en `VehicleForm` y `ClientVehicleForm`; "Falta tara" y bloqueo de entrada en `WeighingEntryForm` para todo vehículo sin tara.

## Fase 2 — Peso lleno declarado
- [x] 2.1 `@repo/shared`: tipo `declaredWeight` en `WeighingTripDetail` y suma de descargas a kg con conteo de no convertidas.
- [x] 2.2 API: unidades con su factor en el repositorio, `declaredWeight` en `buildDetail` y `declaredWeightKg` en la auditoría de entrada.
- [x] 2.3 Web: prellenado de "Peso lleno" e ícono con tooltip junto al campo.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types`, `pnpm --filter api test` (actualizando las pruebas existentes afectadas) y lint de los archivos tocados sin errores.
- [ ] 3.2 Revisión manual del usuario: criterios de aceptación 1–9.
