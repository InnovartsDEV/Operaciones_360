# Requisitos EARS por tarea — Vigencia en rutas fijas

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Formulario

### T1.1. Desbloquear selectores y error en línea

- **T1.1-R1** (Ubicuo) El sistema no deberá asignar `min` ni `max` a los inputs de fecha de vigencia en función del valor del otro campo.
- **T1.1-R2** (Evento) Cuando el usuario elija una fecha de inicio, el sistema deberá permitir seleccionar cualquier fecha en el campo de fin, y viceversa.
- **T1.1-R3** (No deseado) Si ambas fechas tienen valor y `fin < inicio`, entonces el sistema deberá mostrar "La fecha de fin no puede ser anterior a la de inicio." junto al campo de fin.
- **T1.1-R4** (No deseado) Si el rango es inválido, entonces el sistema no deberá enviar el formulario hasta que se corrija.
- **T1.1-R5** (Evento) Cuando el usuario corrija el rango, el sistema deberá ocultar el error sin necesidad de recargar.
- **T1.1-R6** (Ubicuo) El sistema deberá permitir editar libremente ambas fechas al editar una ruta existente que ya las tenga.
- **T1.1-R7** (Ubicuo) El sistema deberá permitir borrar cualquiera de las dos fechas para volver a "sin límite".
- **T1.1-R8** (Ubicuo) El sistema deberá seguir enviando `startDate`/`endDate` como `null` cuando el campo esté vacío.
- **T1.1-R9** (Ubicuo) El error en línea deberá estar asociado al input (`aria-invalid` y `aria-describedby`).

### T1.2. Etiquetas y ayudas

- **T1.2-R1** (Ubicuo) El sistema deberá rotular los campos "Inicio de operación (opcional)" y "Fin de operación (opcional)".
- **T1.2-R2** (Ubicuo) El sistema deberá mostrar bajo "inicio" una ayuda que indique que vacío significa que la ruta ya está operando.
- **T1.2-R3** (Ubicuo) El sistema deberá mostrar bajo "fin" una ayuda que indique que vacío significa que la ruta no tiene fecha de cierre.
- **T1.2-R4** (Ubicuo) El sistema deberá mostrar un texto general que explique que fuera del rango la ruta no genera servicios en la programación, con un ejemplo concreto.
- **T1.2-R5** (Ubicuo) Los textos deberán estar en español y sin jerga técnica.
- **T1.2-R6** (Ubicuo) Cada ayuda deberá estar vinculada a su input mediante `aria-describedby`.
- **T1.2-R7** (Ubicuo) El sistema deberá conservar los `id` de los inputs y la disposición responsive en dos columnas desde `sm`.

---

## Fase 2 — Tarjeta

### T2.1. Texto sin fechas en `FixedRouteCard`

- **T2.1-R1** (Estado) Mientras `startDate` y `endDate` sean nulos, el sistema deberá mostrar "Sin límite de fechas" en la tarjeta.
- **T2.1-R2** (Estado) Mientras exista al menos una fecha, el sistema deberá conservar el formato actual ("Desde X", "Hasta X" o "X — Y").
- **T2.1-R3** (Ubicuo) El sistema no deberá alterar el resto del layout de la tarjeta.

---

## Fase 3 — Verificación

### T3.1. Chequeos automáticos

- **T3.1-R1** (Evento) Cuando se ejecute `pnpm check-types`, el sistema deberá terminar sin errores.
- **T3.1-R2** (Evento) Cuando se ejecute `pnpm --filter web lint`, el sistema deberá terminar sin errores nuevos.
- **T3.1-R3** (Ubicuo) El código nuevo no deberá incluir comentarios.

### T3.2. Revisión manual del usuario

- **T3.2-R1** (Evento) Cuando el usuario elija inicio y luego fin (o al revés), el sistema no deberá deshabilitar fechas en ninguno de los selectores.
- **T3.2-R2** (Evento) Cuando el usuario deje `fin < inicio`, el sistema deberá mostrar el error en línea y no permitir guardar.
- **T3.2-R3** (Evento) Cuando el usuario guarde con rango válido, solo inicio, solo fin o sin fechas, el sistema deberá guardar correctamente.
- **T3.2-R4** (Ubicuo) Las etiquetas y ayudas deberán ser comprensibles para el usuario sin explicación adicional.
- **T3.2-R5** (Ubicuo) Una ruta sin fechas deberá mostrar "Sin límite de fechas" y una con fechas deberá mantener su formato.
