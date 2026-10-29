# Requisitos EARS por tarea — Orden visual de la tabla de programación semanal

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Componentes

### T1.1 Chips en una sola línea

- **T1.1-R1** (Opcional) Donde se use la variante de una línea, `WasteTypeChips` deberá mostrar los chips y el "+N" sin saltos de línea.
- **T1.1-R2** (Ubicuo) El chip visible deberá recortarse con "…" a un ancho fijo, y el "+N" deberá quedar siempre visible a su lado.
- **T1.1-R3** (Evento) Cuando el usuario pase el mouse o enfoque el "+N", el sistema deberá mostrar la lista de los tipos ocultos.
- **T1.1-R4** (Ubicuo) Los usos actuales sin la variante (formulario y tarjeta de ruta fija, "Editar servicio", detalle) no deberán cambiar.

---

## Fase 2 — Tabla

### T2.1 Fecha y vehículo

- **T2.1-R1** (Ubicuo) La celda Fecha deberá mostrar el día en la primera línea y "hora · placa" en la segunda, en gris pequeño.
- **T2.1-R2** (Ubicuo) La tabla de escritorio no deberá tener columna Vehículo.
- **T2.1-R3** (Estado) Mientras la vista sea móvil, la tarjeta deberá seguir mostrando la placa como subtítulo.

### T2.2 Servicio y dirección

- **T2.2-R1** (Ubicuo) La celda Servicio deberá mostrar el cliente en la primera línea y "dirección · ruta o número de servicio" en la segunda, recortada con texto completo en tooltip.
- **T2.2-R2** (Estado) Mientras el servicio no tenga dirección, la segunda línea deberá mostrar solo la ruta o el número.
- **T2.2-R3** (Ubicuo) La tabla de escritorio no deberá tener columna Dirección.
- **T2.2-R4** (Estado) Mientras la vista sea móvil, la tarjeta deberá seguir mostrando la dirección.

### T2.3 Residuo, Conductor y Estado

- **T2.3-R1** (Ubicuo) La celda Residuo deberá mostrar como máximo 1 chip más "+N" en una sola línea.
- **T2.3-R2** (Estado) Mientras el servicio no tenga tipos, la celda deberá mostrar "—".
- **T2.3-R3** (Ubicuo) Todas las filas deberán tener la misma altura, sin importar la cantidad de residuos.
- **T2.3-R4** (Ubicuo) A 1280 px con el sidebar abierto, las columnas Conductor y Estado deberán verse completas sin desplazamiento horizontal.

### T2.4 Desplazamiento horizontal

- **T2.4-R1** (Ubicuo) A 1280 px con el sidebar abierto la tabla deberá caber en su contenedor (columnas recortadas con tooltip), sin cambiar el `overflow-x-clip` del componente global de tabla.
- **T2.4-R2** (Ubicuo) El cambio no deberá afectar el encabezado fijo, la paginación ni el menú de acciones.

---

## Fase 3 — Verificación

### T3.1 Chequeos automáticos

- **T3.1-R1** (Ubicuo) `pnpm check-types` y `pnpm --filter web lint` no deberán reportar errores nuevos.

### T3.2 Revisión manual

- **T3.2-R1** (Evento) Cuando el usuario revise la vista, los criterios de aceptación 1–7 del spec deberán cumplirse.
