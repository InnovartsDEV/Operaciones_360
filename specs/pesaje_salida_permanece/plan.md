# Plan: el viaje finalizado permanece en la tabla de pesaje

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — API
- [x] 1.1 Extender el filtro de listado del puerto del repositorio con el rango de salida del día (`exitedFrom`/`exitedTo`) y calcular el rango Bogotá en `DisposalTripsService.list` cuando no hay fecha explícita.
- [x] 1.2 `findMany` del repositorio Prisma: agregar al `OR` la rama `FINALIZADO` con `exitAt` dentro del rango, sin duplicados.
- [x] 1.3 Pruebas unitarias del servicio y del repositorio para los casos del spec.

## Fase 2 — Web
- [x] 2.1 Verificar en `WeighingTab.tsx` que la fila finalizada muestra badge, peso y hora de salida, sin acciones; ajustar solo si falla.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` sin errores nuevos.
- [ ] 3.2 Revisión manual del usuario: criterios de aceptación 1–9.
