# Requisitos EARS por tarea — Animación del estado vacío de pesaje

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Componente

### T1.1. `TruckDustAnimation`

- **T1.1-R1** (Ubicuo) El sistema deberá exponer `TruckDustAnimation` desde `apps/web/src/components/TruckDustAnimation.tsx`, sin props obligatorias.
- **T1.1-R2** (Ubicuo) El componente deberá renderizar el `Truck` de lucide, 5 partículas de polvo y una línea de suelo punteada dentro de un contenedor con `overflow-hidden`.
- **T1.1-R3** (Estado) Mientras `prefers-reduced-motion` no esté activo, el camión deberá tener un rebote leve en `y` en loop infinito.
- **T1.1-R4** (Estado) Mientras `prefers-reduced-motion` no esté activo, cada partícula deberá animar `opacity` (0 → ~0.5 → 0), `scale` (~0.4 → ~1.6) y desplazamiento hacia la izquierda y arriba, en loop infinito.
- **T1.1-R5** (Ubicuo) Las partículas deberán diferir en `delay`, `duration` y tamaño para no verse sincronizadas.
- **T1.1-R6** (Estado) Mientras `prefers-reduced-motion` no esté activo, la línea de suelo deberá desplazarse hacia la izquierda en loop lineal.
- **T1.1-R7** (Estado) Mientras `prefers-reduced-motion` esté activo, el componente deberá mostrar el camión estático, sin partículas ni movimiento.
- **T1.1-R8** (Ubicuo) El componente deberá usar solo tokens del tema (p. ej. `text-muted-foreground`, `bg-muted-foreground/30`), sin colores fijos.
- **T1.1-R9** (Ubicuo) Las animaciones deberán usar únicamente `transform` y `opacity`.
- **T1.1-R10** (Ubicuo) El conjunto deberá llevar `aria-hidden="true"`.
- **T1.1-R11** (Ubicuo) El código no deberá contener comentarios.

---

## Fase 2 — Integración

### T2.1. Reemplazo en el estado vacío

- **T2.1-R1** (Evento) Cuando el estado vacío de pesaje se muestre, el sistema deberá renderizar `TruckDustAnimation` en lugar del `Truck` estático.
- **T2.1-R2** (Ubicuo) El texto y la condición del estado vacío no deberán cambiar.
- **T2.1-R3** (Ubicuo) Si `Truck` queda sin uso en `WeighingTab.tsx`, su import deberá retirarse.
- **T2.1-R4** (Ubicuo) No deberá haber cambios en otros archivos distintos de los dos indicados.
- **T2.1-R5** (Estado) Mientras el ancho sea móvil, el componente no deberá provocar desborde horizontal.

---

## Fase 3 — Verificación

### T3.1. Tipos y lint

- **T3.1-R1** (Ubicuo) `tsc -b --noEmit` y eslint sobre `TruckDustAnimation.tsx` y `WeighingTab.tsx` deberán pasar sin errores.

### T3.2. Revisión visual y decisión

- **T3.2-R1** (Evento) Cuando el usuario revise en claro/oscuro, móvil/escritorio y con reduced-motion, los criterios de aceptación 1 a 8 del spec deberán cumplirse.
- **T3.2-R2** (Evento) Cuando el usuario decida no conservar la animación, el sistema deberá revertir restaurando el `<Truck />` original y eliminando `TruckDustAnimation.tsx`.
