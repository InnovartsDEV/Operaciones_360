# Plan: programar recolección en dos pasos

Spec: [spec.md](./spec.md) · Requisitos: [tasks.md](./tasks.md)

## Fase 1 — API (solo lectura)
- [x] 1.1 Tipo compartido de la lista de disponibilidad por vehículo; reconstruir `@repo/shared`.
- [x] 1.2 `GET /api/waste-requests/:id/vehicles-availability?date&pickupTime` reutilizando `checkAvailability`.

## Fase 2 — Frontend
- [x] 2.1 Estructura de wizard (estado de paso, indicador, Atrás/Siguiente/Confirmar).
- [x] 2.2 Paso 1: avisos, carga de la solicitud, fecha y hora, selector de vehículos con pistas.
- [x] 2.3 Paso 1: panel de disponibilidad del vehículo elegido (barra, texto, servicios, choque, estado) y bloqueo de "Siguiente".
- [x] 2.4 Paso 2: conductor, correo, resumen y confirmación.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types`, lint web/api, `pnpm --filter api test`.
- [ ] 3.2 Revisión manual del usuario: criterios 1–8.
