# Plan: orden visual de la tabla de programación semanal

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — Componentes
- [x] 1.1 `WasteTypeChips`: variante en una sola línea (sin salto, chip recortado, "+N" siempre visible).

## Fase 2 — Tabla
- [x] 2.1 Fecha + placa del vehículo en una celda; quitar columna Vehículo (conservar subtítulo móvil).
- [x] 2.2 Servicio + dirección en una celda; quitar columna Dirección (conservar línea móvil).
- [x] 2.3 Residuo con `max={1}` en una sola línea; anchos de Conductor y Estado.
- [x] 2.4 Tabla cabe en su contenedor (anchos + recorte); badge "Reprogramado" compacto. El contenedor global conserva `overflow-x-clip` por el encabezado fijo.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types`, `pnpm --filter web lint`.
- [x] 3.2 Revisión manual del usuario: criterios 1–7.
