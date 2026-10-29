# Plan: exportar pesaje a Excel

Spec: [spec.md](./spec.md)

## Fase 1 — Contrato compartido y dependencia
- [x] 1.1 Agregar `disposalTripExportQuerySchema` (rango `from`/`to`) a `@repo/shared` e instalar `exceljs` en `apps/api`.

## Fase 2 — Generación del Excel (API)
- [x] 2.1 Consulta del repositorio de viajes `FINALIZADO` por rango de `serviceDate` con sus entries, y servicio de aplicación que arma las filas con nombres resueltos en lote.
- [x] 2.2 Puerto y adaptador que renderizan el `.xlsx` (hoja `Pesaje`, 18 columnas, formato de pesos, encabezado, filtro y fila congelada).
- [x] 2.3 Endpoint `GET /api/weighing/trips/export?from=&to=` con permiso, DTO, validaciones y respuesta de archivo.

## Fase 3 — Web
- [x] 3.1 Utilidad en `lib/weighing.ts` para pedir el xlsx como `Blob` con sesión y guardarlo con el nombre recibido.
- [x] 3.2 Diálogo de exportación (rango desde/hasta) y botón "Exportar a Excel" en `WeighingTab`, con aviso de rango vacío.

## Fase 4 — Verificación
- [x] 4.1 Pruebas unitarias nuevas y `pnpm check-types`, `pnpm --filter api test`, `pnpm --filter web lint` sin errores.
- [ ] 4.2 Revisión manual del usuario: criterios de aceptación 1–9 abriendo el archivo en Excel.
