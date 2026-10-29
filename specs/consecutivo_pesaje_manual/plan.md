# Plan: consecutivo de pesajes manuales

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Persistencia
- [x] 1.1 Esquema Prisma y migración: contador por organización, `organizationId` y `consecutive` en `ScheduledServiceDischarge`, unicidad por organización y backfill de descargas existentes.
- [x] 1.2 Asignación del consecutivo al escribir descargas en el repositorio de resultados, conservando el número previo por `wasteTypeId`; exponer `consecutive` en entidad, puertos y mappers.

## Fase 2 — Contrato compartido
- [x] 2.1 Agregar `consecutive` a la entidad de descarga en `@repo/shared` y reconstruir el paquete.

## Fase 3 — Reporte Excel
- [x] 3.1 Consulta en lote de consecutivos por (`scheduledServiceId`, `wasteTypeId`) y campo `consecutivo_manual` en `buildRows`.
- [x] 3.2 Columna 19 `consecutivo_manual` en el adaptador xlsx.

## Fase 4 — Verificación
- [x] 4.1 Pruebas unitarias nuevas y `pnpm check-types`, `pnpm --filter api test`, `pnpm --filter web lint` sin errores.
- [x] 4.2 Revisión manual del usuario: criterios de aceptación 1–9 abriendo el Excel.
