# Plan: validación del residuo contra el cliente

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

> Implementar antes de `specs/consulta_placa_bascula/` (su flujo de ingreso en planta usa este catálogo).

## Fase 1 — Datos y contrato compartido
- [ ] 1.1 Migración: atributo `ordinario`, borrado de `tipo_residuo` (definición + JSON) con verificación previa; actualizar `seed.ts` y `seed-data/tipo-residuo.ts`.
- [ ] 1.2 `@repo/shared`: `isOrdinaryWasteType`, tipo de residuo habilitado (`code`, `hazardous`, `ordinary`), mensajes de no habilitado y ordinario en `SAFE_MESSAGE_PATTERNS`; reconstruir.

## Fase 2 — API
- [ ] 2.1 Ampliar `CLIENT_WASTE_TYPES_PORT` y su adaptador: código, clasificación, filtro ordinario por `domiciliary`.
- [ ] 2.2 Servicio puntual (crear/editar) con el filtro ordinario y los mensajes nuevos.
- [ ] 2.3 Registro del conductor (`recordCollection`) y "Registrar resultado" (`recordResult`) validados contra el catálogo + endpoint `driver-portal/services/:id/waste-types`.
- [ ] 2.4 Báscula `registerEntry`: residuo del catálogo del cliente de la entrada; residuos habilitados en el detalle de viaje + `weighing/client-waste-types`.

## Fase 3 — Frontend
- [ ] 3.1 Parámetros: columna **Clasificación** para `TIPO_RESIDUO`.
- [ ] 3.2 Selector de residuo con código, nombre y badges; usarlo en `ScheduledServiceForm` / `ScheduledServiceEditForm`.
- [ ] 3.3 `ScheduledServiceResultForm` y `CollectionRecordDialog` con residuos habilitados.
- [ ] 3.4 `WeighingEntryForm`: residuos habilitados del cliente, tratamientos del residuo, aviso de cliente sin tarifas.

## Fase 4 — Verificación
- [ ] 4.1 `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–9.
