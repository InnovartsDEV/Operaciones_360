# Plan: modales de pesaje con báscula primero y header/footer fijos

Spec: [spec.md](./spec.md)

## Fase 1 — Estructura con header y footer fijos
- [x] 1.1 Definir la estructura fija (header / cuerpo con scroll / footer) sin afectar a otros usos de `DialogContent`/`DialogFooter`, y trasladar el scroll desde el contenedor en `WeighingTab.tsx` al cuerpo.
- [x] 1.2 Aplicar la estructura en `WeighingEntryForm` (header, cuerpo, footer asociado al formulario).
- [x] 1.3 Aplicar la estructura en `WeighingExitForm` (header, cuerpo, footer asociado al formulario).

## Fase 2 — Reorden del cuerpo
- [x] 2.1 Entrada: mover el bloque Báscula de entrada + Peso lleno + leer báscula al inicio del cuerpo.
- [x] 2.2 Salida: mover Báscula de salida + Peso vacío + leer báscula al inicio del cuerpo, seguido de fecha/hora de salida y franja de pesos.

## Fase 3 — Verificación
- [x] 3.1 `pnpm check-types` y `pnpm --filter web lint` sin errores.
- [ ] 3.2 Revisión manual del usuario: criterios de aceptación 1–10 en escritorio y móvil.
