# Plan: animación del estado vacío de pesaje

Spec: [spec.md](./spec.md)

Experimento reversible. Rollback: restaurar `<Truck />` en `WeighingTab.tsx` y borrar `TruckDustAnimation.tsx`.

## Fase 1 — Componente
- [x] 1.1 Crear `TruckDustAnimation.tsx`: camión con rebote leve, 5 partículas de polvo con tiempos distintos, línea de suelo punteada en movimiento, `aria-hidden`, soporte `prefers-reduced-motion`.

## Fase 2 — Integración
- [x] 2.1 Sustituir el `<Truck />` del estado vacío en `WeighingTab.tsx` por `<TruckDustAnimation />` y limpiar el import si queda sin uso.

## Fase 3 — Verificación
- [x] 3.1 `tsc -b --noEmit` y eslint de los dos archivos sin errores.
- [ ] 3.2 Revisión visual del usuario: criterios 1–8. Decisión: conservar o hacer rollback.
