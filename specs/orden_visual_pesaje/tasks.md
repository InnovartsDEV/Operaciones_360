# Requisitos EARS por tarea — Reorden visual de la vista de pesaje

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Limpieza

### T1.1. Quitar KPI

- **T1.1-R1** (Ubicuo) La vista de pesaje no deberá renderizar `StatStrip` ni ningún otro KPI.
- **T1.1-R2** (Ubicuo) `WeighingTab.tsx` no deberá conservar el cálculo `stats` ni el import de `StatStrip`.
- **T1.1-R3** (Ubicuo) El componente `StatStrip` deberá seguir existiendo para las demás vistas que lo usan.
- **T1.1-R4** (Ubicuo) Los imports que queden sin uso tras la eliminación deberán retirarse sin romper `formatWeightKg`, que se sigue usando en tabla y detalle.

---

## Fase 2 — Barra de filtros

### T2.1. Estado como lista desplegable

- **T2.1-R1** (Ubicuo) El sistema deberá mostrar el filtro de estado como un `Select` shadcn con `Label` asociado por `htmlFor`/`id`.
- **T2.1-R2** (Ubicuo) El `Select` deberá ofrecer las opciones Todos, Pendiente ingreso, En planta y Finalizado.
- **T2.1-R3** (Estado) Mientras `filters.status` sea `null`, el `Select` deberá mostrar "Todos".
- **T2.1-R4** (Evento) Cuando el usuario elija una opción de estado distinta de Todos, el sistema deberá actualizar `filters.status` con ese `DisposalTripStatus` y consultar de nuevo los viajes.
- **T2.1-R5** (Evento) Cuando el usuario elija Todos, el sistema deberá poner `filters.status` en `null` sin pasar un valor vacío a `SelectItem`.
- **T2.1-R6** (Ubicuo) El sistema no deberá renderizar los chips de estado ni conservar `aria-pressed`, `role="group"` o `aria-labelledby` asociados a ellos.
- **T2.1-R7** (Ubicuo) El filtro de estado deberá ser operable con teclado.

### T2.2. Una sola fila: buscador, estado, fecha

- **T2.2-R1** (Ubicuo) El buscador no deberá estar dentro de un contenedor con borde ni fondo de tarjeta.
- **T2.2-R2** (Ubicuo) El sistema no deberá mostrar el párrafo de ayuda bajo el buscador ni dejar `aria-describedby` apuntando a él.
- **T2.2-R3** (Ubicuo) El buscador deberá conservar `Label`, ícono `Search`, `type="search"`, `autoComplete="off"`, `spellCheck={false}` y `maxLength={100}`.
- **T2.2-R4** (Estado) Mientras el ancho sea de escritorio (`sm` o mayor), el sistema deberá mostrar buscador, estado y fecha en una sola fila, en ese orden, alineados por la base.
- **T2.2-R5** (Estado) Mientras el ancho sea móvil, el sistema deberá apilar los tres controles a ancho completo sin desbordar horizontalmente.
- **T2.2-R6** (Evento) Cuando haya una fecha seleccionada, el sistema deberá mostrar "Volver a hoy" al final de la fila y, al pulsarlo, poner `filters.date` en `null`.
- **T2.2-R7** (Ubicuo) El `DatePicker` deberá conservar su `Label`, placeholder y comportamiento actuales.
- **T2.2-R8** (Evento) Cuando el usuario escriba en el buscador, el sistema deberá filtrar con `matchesTripSearch` sin perder el foco del input.
- **T2.2-R9** (Ubicuo) El mensaje de estado vacío deberá conservar el texto y la condición actuales (`search.trim() || filters.status`).

---

## Fase 3 — Verificación

### T3.1. Tipos y lint

- **T3.1-R1** (Ubicuo) `pnpm check-types` y `pnpm --filter web lint` deberán pasar sin errores nuevos.

### T3.2. Revisión manual

- **T3.2-R1** (Evento) Cuando el usuario revise la vista en escritorio y móvil, los criterios de aceptación 1 a 10 del spec deberán cumplirse.
