# Plan: validación del residuo contra el cliente

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

> Implementar antes de `specs/consulta_placa_bascula/` (su flujo de ingreso en planta usa este catálogo).

## Fase 1 — Datos y contrato compartido
- [x] 1.1 Migración: atributo `ordinario`, `tipo_residuo` copiado a la descripción y borrado (definición + JSON); actualizar `seed.ts` y `seed-data/tipo-residuo.ts`.
- [x] 1.2 `@repo/shared`: `isOrdinaryWasteType`, tipo de residuo habilitado (`code`, `hazardous`, `ordinary`), mensajes de no habilitado y ordinario en `SAFE_MESSAGE_PATTERNS`; reconstruir.

## Fase 2 — API
- [x] 2.1 Ampliar `CLIENT_WASTE_TYPES_PORT` y su adaptador: código, clasificación, filtro ordinario por `domiciliary`.
- [x] 2.2 Servicio puntual (crear/editar) con el filtro ordinario y los mensajes nuevos.
- [x] 2.3 Registro del conductor (`recordCollection`) y "Registrar resultado" (`recordResult`) validados contra el catálogo + endpoint `driver-portal/services/:id/waste-types`.
- [x] 2.4 Báscula `registerEntry`: residuo del catálogo del cliente de la entrada; residuos habilitados en el detalle de viaje + `weighing/client-waste-types`.

## Fase 3 — Frontend
- [x] 3.1 Parámetros: columna **Clasificación** para `TIPO_RESIDUO`.
- [x] 3.2 Selector de residuo con código, nombre y badges; usarlo en `ScheduledServiceForm` / `ScheduledServiceEditForm`.
- [x] 3.3 `ScheduledServiceResultForm` y `CollectionRecordDialog` con residuos habilitados.
- [x] 3.4 `WeighingEntryForm`: residuos habilitados del cliente, tratamientos del residuo, aviso de cliente sin tarifas.

## Fase 4 — Ajustes de QA (2026-10-19)
- [x] 4.1 Tarifa sin tipo de residuo habilita todos los residuos activos en el catálogo.
- [x] 4.2 Migración `peligroso = true` para residuos con código RESPEL (+ seed).
- [x] 4.3 Fechas de consulta con `calendarDateSchema` (400 en vez de 500).

## Fase 5 — Verificación
- [x] 5.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 5.2 Revisión manual del usuario: criterios de aceptación 1–12.
