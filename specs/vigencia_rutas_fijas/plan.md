# Plan: vigencia en rutas fijas

Spec: [spec.md](./spec.md)

## Fase 1 — Formulario
- [x] 1.1 Quitar `min`/`max` cruzado de los inputs de fecha en `FixedRouteForm.tsx` y mostrar error en línea cuando `fin < inicio`, impidiendo guardar.
- [x] 1.2 Reescribir etiquetas y textos de ayuda (por campo y general) para explicar el propósito de la vigencia y el significado de dejarla vacía.

## Fase 2 — Tarjeta
- [x] 2.1 `FixedRouteCard`: mostrar "Sin límite de fechas" cuando ambas fechas son nulas.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types` y `pnpm --filter web lint` sin errores.
- [ ] 3.2 Revisión manual del usuario: criterios de aceptación 1–6.
