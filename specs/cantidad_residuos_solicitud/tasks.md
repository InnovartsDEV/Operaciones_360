# Requisitos EARS por tarea — Campo de cantidad ampliado en la solicitud de recolección

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Ampliar campo y columna

### T1.1. Input de cantidad ampliado

- **T1.1-R1** (Ubicuo) El campo de cantidad de cada residuo deberá mostrar completo un número de hasta 7 caracteres con 2 decimales (p. ej. `12345.67`).
- **T1.1-R2** (Ubicuo) El campo deberá conservar `type="number"`, `step="0.01"`, `min={0}`, el `id` `wrw-quantity-{index}` y el placeholder `0`.
- **T1.1-R3** (Evento) Cuando el usuario digite una cantidad, el sistema deberá actualizar `approximateQuantity` igual que antes.
- **T1.1-R4** (Ubicuo) El cambio deberá aplicarse a todas las filas de residuos, tanto en crear como en editar solicitud.

### T1.2. Columna Cantidad

- **T1.2-R1** (Ubicuo) El mínimo de la columna Cantidad deberá acomodar el input ampliado, el gap y el select de unidad en una sola fila.
- **T1.2-R2** (Ubicuo) El select de unidad de medida deberá conservar su ancho y su comportamiento (incluido el bloqueo por tipo de residuo).
- **T1.2-R3** (Estado) Mientras el ancho sea de escritorio, la tabla no deberá mostrar scroll horizontal y las columnas Tipo de residuo, Tratamiento, Tarifa y Acciones deberán seguir legibles.
- **T1.2-R4** (Estado) Mientras el ancho sea móvil, la página no deberá tener scroll horizontal; solo la tabla podrá desplazarse dentro de su contenedor.

---

## Fase 2 — Ancho de la página

### T2.1. Contenedor `max-w-6xl`

- **T2.1-R1** (Ubicuo) El contenedor de la página de crear solicitud deberá usar `max-w-6xl` en lugar de `max-w-3xl`, conservando `mx-auto w-full`.
- **T2.1-R2** (Ubicuo) El contenedor de la página de editar solicitud deberá usar `max-w-6xl` en lugar de `max-w-3xl`, conservando `mx-auto w-full`.
- **T2.1-R3** (Estado) Mientras el ancho de pantalla sea menor que `max-w-6xl`, el contenedor deberá ocupar todo el ancho disponible sin generar scroll horizontal en la página.
- **T2.1-R4** (Ubicuo) Los demás pasos del wizard deberán mostrarse correctamente con el ancho nuevo, sin elementos estirados de forma rota ni cambios de contenido o validación.
- **T2.1-R5** (Ubicuo) Ninguna otra página del repo deberá cambiar de ancho.

---

## Fase 3 — Resumen según transporte

### T3.1. Visibilidad de Viajes según transporte

- **T3.1-R1** (Estado) Mientras `requiresTransport` sea falso, el resumen deberá mostrar únicamente Cantidad total y Suma de tarifas.
- **T3.1-R2** (Estado) Mientras `requiresTransport` sea falso, el sistema no deberá mostrar el input Viajes, el botón "Usar automático", la línea "N viajes × tarifa = total" ni el texto de ayuda sobre ingresar viajes.
- **T3.1-R3** (Estado) Mientras `requiresTransport` sea verdadero, el resumen deberá mostrar Cantidad total, Suma de tarifas, el input Viajes, "Usar automático" (si hay viajes manuales) y la línea de cálculo, como hoy.
- **T3.1-R4** (Estado) Mientras `showPricing` sea falso (formulario público), el sistema no deberá mostrar el bloque de resumen, sin cambios respecto a hoy.
- **T3.1-R5** (Ubicuo) El comportamiento deberá ser el mismo en crear y en editar solicitud.
- **T3.1-R6** (Ubicuo) Cantidad total y Suma de tarifas deberán calcularse igual que antes.

### T3.2. Limpieza de viajes manuales

- **T3.2-R1** (Evento) Cuando el usuario desmarque "Requiere que RCH transporte", el sistema deberá establecer `manualTrips` en `null`.
- **T3.2-R2** (Evento) Cuando el usuario vuelva a marcar "Requiere que RCH transporte", el sistema deberá calcular los viajes automáticamente según la capacidad del vehículo.
- **T3.2-R3** (No deseado) Si una solicitud en edición llega con `requiresTransport` falso y `manualTrips` con valor, entonces el sistema no deberá mostrar ese valor ni enviarlo como viajes de la solicitud.
- **T3.2-R4** (Ubicuo) Las demás acciones del checkbox (mostrar campos de tipo de vehículo, ubicación y validaciones de transporte) no deberán cambiar.

---

## Fase 4 — Verificación

### T4.1. Tipos y lint

- **T4.1-R1** (Ubicuo) `pnpm check-types` y `pnpm --filter web lint` deberán pasar sin errores nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise crear y editar solicitud en escritorio y móvil, y el formulario público, los criterios de aceptación 1 a 12 del spec deberán cumplirse.
