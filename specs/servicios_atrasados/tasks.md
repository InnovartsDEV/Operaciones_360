# Requisitos EARS por tarea — Servicios atrasados

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Regla compartida

### T1.1. Función de atraso en `@repo/shared`

- **T1.1-R1** (Ubicuo) El sistema deberá exponer desde `@repo/shared` una función pura que indique si un servicio está atrasado a partir de fecha, hora de recogida, duración, estado y la hora actual.
- **T1.1-R2** (Estado) Mientras el estado sea `PENDIENTE_INGRESO`, `EJECUTADO` o `CANCELADO`, la función deberá devolver que no está atrasado.
- **T1.1-R3** (Estado) Mientras exista hora de recogida, la función deberá considerar atrasado el servicio cuando la hora actual de Bogotá sea posterior a `pickupTime + durationMinutes` (duración 0 si es nula) del día del servicio.
- **T1.1-R4** (Estado) Mientras no exista hora de recogida, la función deberá considerar atrasado el servicio solo cuando el día del servicio en Bogotá haya terminado.
- **T1.1-R5** (Ubicuo) La función no deberá depender de la zona horaria del entorno de ejecución.
- **T1.1-R6** (Ubicuo) La función deberá recibir la hora actual como parámetro para ser determinista en pruebas.
- **T1.1-R7** (Ubicuo) El sistema no deberá modificar `driver-kpis.ts` ni la lógica del KPI "a tiempo".
- **T1.1-R8** (Ubicuo) La función deberá tener spec unitaria que cubra estados, ventana, sin hora, borde exacto y cambio de día.
- **T1.1-R9** (Ubicuo) El código nuevo no deberá incluir comentarios.

---

## Fase 2 — Programación

### T2.1. Badge "Atrasado"

- **T2.1-R1** (Estado) Mientras un servicio esté atrasado, el sistema deberá mostrar un badge "Atrasado" junto al badge de estado en la tabla de programación.
- **T2.1-R2** (Estado) Mientras un servicio esté atrasado, el sistema deberá mostrar el badge "Atrasado" en el diálogo de detalle.
- **T2.1-R3** (Ubicuo) El sistema deberá seguir mostrando el estado original del servicio.
- **T2.1-R4** (Ubicuo) El badge deberá distinguirse por texto, no solo por color, y usar los tokens de color del tema existentes.
- **T2.1-R5** (Estado) Mientras un servicio no esté atrasado, el sistema no deberá mostrar el badge.

### T2.2. Filtro "Atrasados"

- **T2.2-R1** (Ubicuo) El sistema deberá aceptar un parámetro booleano `overdue` en el listado paginado de programación.
- **T2.2-R2** (Evento) Cuando `overdue` sea verdadero, el sistema deberá devolver solo servicios no completados ni cancelados cuya fecha límite (hora de Bogotá) ya pasó, con el mismo criterio de la función compartida.
- **T2.2-R3** (Ubicuo) El filtro deberá combinarse con los demás filtros y con la paginación y el total.
- **T2.2-R4** (Opcional) Donde el usuario active "Atrasados" en la UI, el sistema deberá listar únicamente servicios atrasados; al desactivarlo, volver a todos.
- **T2.2-R5** (Ubicuo) El modo sin conexión deberá aplicar el mismo filtro sobre las filas locales con la función compartida.

---

## Fase 3 — Portal del conductor (web)

### T3.1. Badge en tarjeta y detalle

- **T3.1-R1** (Estado) Mientras un servicio esté atrasado, el sistema deberá mostrar el badge "Atrasado" en `DriverServiceCard`.
- **T3.1-R2** (Estado) Mientras un servicio esté atrasado, el sistema deberá mostrar el badge "Atrasado" en el detalle del servicio.
- **T3.1-R3** (Ubicuo) El sistema deberá conservar el badge de estado y la línea de tiempo existentes.
- **T3.1-R4** (Ubicuo) El sistema no deberá cambiar las acciones disponibles al conductor sobre el servicio.

---

## Fase 4 — Verificación

### T4.1. Chequeos automáticos

- **T4.1-R1** (Evento) Cuando se ejecute `pnpm check-types`, el sistema deberá terminar sin errores.
- **T4.1-R2** (Evento) Cuando se ejecute `pnpm --filter web lint`, el sistema deberá terminar sin errores nuevos.
- **T4.1-R3** (Evento) Cuando se ejecuten los tests de programación y de la función compartida, el sistema deberá terminar sin fallos.
- **T4.1-R4** (Ubicuo) El código nuevo no deberá incluir comentarios.

### T4.2. Revisión manual del usuario

- **T4.2-R1** (Ubicuo) Un servicio no completado con ventana vencida deberá verse "Atrasado" en programación y en el portal.
- **T4.2-R2** (Ubicuo) Un servicio completado, cancelado o aún vigente no deberá verse "Atrasado".
- **T4.2-R3** (Ubicuo) El filtro "Atrasados" deberá listar solo servicios atrasados.
