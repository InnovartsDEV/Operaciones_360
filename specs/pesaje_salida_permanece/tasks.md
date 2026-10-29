# Requisitos EARS por tarea — El viaje finalizado permanece en la tabla de pesaje

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — API

### T1.1. Filtro de listado con rango de salida del día

- **T1.1-R1** (Ubicuo) El filtro de listado del puerto del repositorio deberá aceptar un rango opcional de salida (`exitedFrom` inclusivo, `exitedTo` exclusivo).
- **T1.1-R2** (Evento) Cuando la consulta no traiga fecha, el servicio deberá calcular el rango como el inicio y el fin del día actual en la zona America/Bogota y pasarlo al repositorio.
- **T1.1-R3** (Evento) Cuando la consulta traiga fecha explícita, el servicio no deberá pasar el rango de salida ni activar `includeOpen`.
- **T1.1-R4** (Ubicuo) El cálculo del rango deberá usar la hora de Bogotá y no la hora UTC del servidor.

### T1.2. Repositorio: incluir finalizados con salida hoy

- **T1.2-R1** (Evento) Cuando `findMany` reciba `includeOpen` y el rango de salida, el sistema deberá devolver además los viajes `FINALIZADO` con `exitAt` dentro del rango.
- **T1.2-R2** (Estado) Mientras un viaje cumpla más de una condición del filtro (por ejemplo `serviceDate` de hoy y salida hoy), el sistema deberá devolverlo una sola vez.
- **T1.2-R3** (No deseado) Si un viaje `FINALIZADO` tiene `exitAt` fuera del rango y `serviceDate` distinta de la consultada, entonces el sistema no deberá devolverlo.
- **T1.2-R4** (Evento) Cuando el filtro traiga `status`, el sistema deberá seguir restringiendo el resultado a ese estado.
- **T1.2-R5** (Ubicuo) El sistema no deberá requerir migración ni cambios de esquema Prisma.
- **T1.2-R6** (Ubicuo) El orden del listado deberá seguir siendo `serviceDate` descendente y luego `createdAt` descendente.

### T1.3. Pruebas del API

- **T1.3-R1** (Ubicuo) Deberá existir una prueba de un viaje finalizado hoy con `serviceDate` anterior que aparezca en la vista por defecto.
- **T1.3-R2** (Ubicuo) Deberá existir una prueba de un viaje finalizado ayer con `serviceDate` anterior que no aparezca en la vista por defecto.
- **T1.3-R3** (Ubicuo) Deberá existir una prueba de que una consulta con fecha explícita no agrega la rama de salida.
- **T1.3-R4** (Ubicuo) Deberá existir una prueba del cálculo del rango del día en Bogotá cerca de la medianoche (por ejemplo 23:30 hora Bogotá).
- **T1.3-R5** (Ubicuo) Las pruebas de `disposal-trips` deberán pasar.

---

## Fase 2 — Web

### T2.1. Fila finalizada en la tabla

- **T2.1-R1** (Evento) Cuando el API devuelva un viaje `FINALIZADO`, la tabla y las tarjetas móviles deberán mostrarlo con la insignia "Finalizado", el peso de salida y la hora de salida.
- **T2.1-R2** (Estado) Mientras el viaje esté `FINALIZADO`, el sistema no deberá mostrar acciones de ingreso ni de salida.
- **T2.1-R3** (Evento) Cuando se guarde la salida de un viaje, el sistema deberá volver a consultar el listado y mantener la fila visible sin recarga manual.
- **T2.1-R4** (Estado) Mientras haya viajes finalizados visibles, el sistema no deberá mostrar el estado vacío.
- **T2.1-R5** (Evento) Cuando se busque por placa un viaje finalizado, el sistema deberá conservar el aviso informativo de viaje ya finalizado.

---

## Fase 3 — Verificación

### T3.1. Verificación técnica

- **T3.1-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar.

### T3.2. Revisión manual

- **T3.2-R1** (Evento) Cuando el usuario registre la salida de un viaje de hoy, la fila deberá quedar en "Finalizado" y visible.
- **T3.2-R2** (Evento) Cuando el usuario registre la salida de un viaje con `serviceDate` anterior, la fila deberá quedar en "Finalizado" y visible.
- **T3.2-R3** (Ubicuo) Los criterios de aceptación 1 a 9 del spec deberán cumplirse.
