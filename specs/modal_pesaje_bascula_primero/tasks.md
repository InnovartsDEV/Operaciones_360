# Requisitos EARS por tarea — Modales de pesaje: báscula primero, header y footer fijos

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Estructura con header y footer fijos

### T1.1. Estructura fija y traslado del scroll

- **T1.1-R1** (Ubicuo) Los modales de pesaje lleno y vacío deberán tener tres zonas: header, cuerpo con scroll y footer.
- **T1.1-R2** (Ubicuo) Solo el cuerpo deberá desplazarse verticalmente; no deberá haber doble scrollbar.
- **T1.1-R3** (Ubicuo) La altura máxima del modal deberá conservarse (`85vh` / `100svh - 2rem`).
- **T1.1-R4** (Ubicuo) Los demás modales que usan `DialogContent` y `DialogFooter` no deberán cambiar de aspecto ni de comportamiento.
- **T1.1-R5** (Estado) Mientras el contenido quepa sin scroll, el modal no deberá mostrar espacios vacíos adicionales respecto al actual.
- **T1.1-R6** (Estado) Mientras el ancho sea móvil, el Sheet inferior deberá mantener header y footer fijos, sin scroll horizontal, y el footer deberá respetar el safe-area inferior.

### T1.2. Entrada: header y footer fijos

- **T1.2-R1** (Estado) Mientras el cuerpo tenga scroll, el sistema deberá mantener visibles el título y la descripción (placa, viaje y fecha) en la parte superior.
- **T1.2-R2** (Estado) Mientras el cuerpo tenga scroll, el sistema deberá mantener visibles los botones Cancelar y "Registrar pesaje lleno" en la parte inferior.
- **T1.2-R3** (Evento) Cuando el usuario pulse "Registrar pesaje lleno" o presione Enter en un campo, el sistema deberá enviar el formulario aunque el botón esté fuera del elemento `<form>`.
- **T1.2-R4** (Estado) Mientras `save.isPending`, no haya conexión o `cannotSubmit` sea verdadero, el botón de registrar deberá permanecer deshabilitado.
- **T1.2-R5** (Ubicuo) El header deberá distinguirse del cuerpo con un borde inferior y el footer con su borde superior.

### T1.3. Salida: header y footer fijos

- **T1.3-R1** (Estado) Mientras el cuerpo tenga scroll, el sistema deberá mantener visibles el título y la descripción en la parte superior.
- **T1.3-R2** (Estado) Mientras el cuerpo tenga scroll, el sistema deberá mantener visibles los botones Cancelar y "Registrar pesaje vacío" en la parte inferior.
- **T1.3-R3** (Evento) Cuando el usuario pulse "Registrar pesaje vacío" o presione Enter en un campo, el sistema deberá enviar el formulario aunque el botón esté fuera del elemento `<form>`.
- **T1.3-R4** (Estado) Mientras `save.isPending` o no haya conexión, el botón de registrar deberá permanecer deshabilitado.
- **T1.3-R5** (Ubicuo) El header deberá distinguirse del cuerpo con un borde inferior y el footer con su borde superior.

---

## Fase 2 — Reorden del cuerpo

### T2.1. Entrada: báscula y peso primero

- **T2.1-R1** (Ubicuo) El primer elemento del cuerpo deberá ser el bloque Báscula de entrada + Peso lleno con el botón de leer báscula.
- **T2.1-R2** (Ubicuo) El resumen del viaje, las alertas, "Vehículo y conductor" y los servicios deberán aparecer después del bloque, en ese orden, y Observaciones al final.
- **T2.1-R3** (Ubicuo) El bloque deberá conservar la rejilla de 2 columnas en `sm`, etiquetas, ayuda de capacidad máxima y mensajes de error actuales.
- **T2.1-R4** (Estado) Mientras no haya báscula seleccionada o no haya conexión, "Leer báscula" deberá permanecer deshabilitado.
- **T2.1-R5** (Evento) Cuando la lectura de báscula tenga éxito, el sistema deberá rellenar el campo Peso lleno.
- **T2.1-R6** (Ubicuo) El orden de tabulación deberá empezar por la báscula y el peso.
- **T2.1-R7** (Ubicuo) El bloque no deberá ser sticky.
- **T2.1-R8** (Evento) Cuando el usuario envíe con errores, los mensajes de báscula, peso y campos de servicio deberán mostrarse en el mismo lugar que antes.

### T2.2. Salida: báscula y peso primero

- **T2.2-R1** (Ubicuo) El primer elemento del cuerpo deberá ser Báscula de salida seguida de Peso vacío con el botón de leer báscula.
- **T2.2-R2** (Ubicuo) Inmediatamente después deberán aparecer "Fecha y hora de salida" y la franja Peso lleno / Peso vacío / Peso neto, luego el resumen del viaje y al final Observaciones.
- **T2.2-R3** (Ubicuo) Etiquetas, ayuda de capacidad máxima, validaciones y aviso de fechas ("Revisar fechas") no deberán cambiar.
- **T2.2-R4** (Estado) Mientras no haya báscula seleccionada o no haya conexión, "Leer báscula" deberá permanecer deshabilitado.
- **T2.2-R5** (Evento) Cuando la lectura de báscula tenga éxito, el sistema deberá rellenar el campo Peso vacío y actualizar la franja de pesos y el peso neto.
- **T2.2-R6** (Ubicuo) El orden de tabulación deberá empezar por la báscula y el peso.

---

## Fase 3 — Verificación

### T3.1. Tipos y lint

- **T3.1-R1** (Ubicuo) `pnpm check-types` y `pnpm --filter web lint` deberán pasar sin errores nuevos.

### T3.2. Revisión manual

- **T3.2-R1** (Evento) Cuando el usuario revise ambos modales en escritorio y móvil, los criterios de aceptación 1 a 10 del spec deberán cumplirse.
