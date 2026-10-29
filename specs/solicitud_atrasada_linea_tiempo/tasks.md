# Requisitos EARS por tarea — Solicitud atrasada y línea de tiempo clara

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Regla y datos (shared + API)

### T1.1. Regla y tipos compartidos

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar `isWasteRequestOverdue`, que reciba estado, fecha y hora programadas, estado del servicio, `completedAt` del servicio y la hora actual, y devuelva un booleano.
- **T1.1-R2** (Estado) Mientras la solicitud esté `PROGRAMADA`, tenga fecha programada vencida en `America/Bogota` y el servicio no esté en `PENDIENTE_INGRESO` ni `EJECUTADO` ni tenga `completedAt`, la función deberá devolver `true`.
- **T1.1-R3** (Estado) Mientras la solicitud no tenga hora programada, la función deberá tomar como vencimiento el final del día programado en `America/Bogota`.
- **T1.1-R4** (No deseado) Si la solicitud no está `PROGRAMADA`, no tiene fecha programada o no tiene servicio, entonces la función deberá devolver `false`.
- **T1.1-R5** (Estado) Mientras el servicio esté `CANCELADO` y la fecha esté vencida, la función deberá devolver `true`.
- **T1.1-R6** (Ubicuo) `@repo/shared` deberá exportar `WasteRequestServiceProgress` con estado del servicio, `confirmedAt`, `startedAt`, `arrivedAt`, `completedAt` y `weighedAt`, todos opcionales en fecha.
- **T1.1-R7** (Ubicuo) Los DTO de solicitud de lista y detalle deberán incluir `overdue: boolean`, y los de detalle, `serviceProgress: WasteRequestServiceProgress | null`.

### T1.2. Lectura por lote en route-scheduling

> Nota de implementación: el avance del servicio y la fecha de pesaje se leen con un `include` de Prisma sobre la relación `WasteRequest.scheduledService` (y sus `disposalTripEntries` con viaje `FINALIZADO`) en el repositorio de `waste-requests`, en la misma consulta de la solicitud. Cumple R1 y R3 (una sola consulta, sin N+1); no se creó un método nuevo en `route-scheduling`.

- **T1.2-R1** (Ubicuo) `route-scheduling` deberá exportar un método que, dado `organizationId` y una lista de ids de servicio, devuelva en una sola consulta por tabla el estado y las fechas de cada servicio y el `exitAt` del viaje finalizado que lo lleva.
- **T1.2-R2** (Ubicuo) El método no deberá depender de tipos ni módulos de `bioger-360`.
- **T1.2-R3** (Estado) Mientras un servicio no tenga viaje finalizado, el método deberá devolver `weighedAt` nulo.

### T1.3. Cálculo en waste-requests

- **T1.3-R1** (Ubicuo) La lista interna, el detalle interno, la lista del portal y el detalle del portal deberán devolver `overdue` calculado con `isWasteRequestOverdue` y la hora actual del servidor.
- **T1.3-R2** (Ubicuo) Los detalles interno y del portal deberán devolver `serviceProgress` cuando la solicitud tenga servicio; si no, `null`.
- **T1.3-R3** (Ubicuo) Las listas deberán resolver el avance de todos sus servicios con una sola llamada por lote, sin una consulta por solicitud.
- **T1.3-R4** (Evento) Cuando la lista interna se pida con `overdue=true`, el sistema deberá devolver solo las solicitudes atrasadas, respetando la paginación y los demás filtros.
- **T1.3-R5** (No deseado) Si el valor de `overdue` en la consulta no es `true` ni `false`, entonces el sistema deberá responder 400.

---

## Fase 2 — Badge "Atrasada" (web)

### T2.1. Badge

- **T2.1-R1** (Estado) Mientras `overdue` sea `true`, la lista y el detalle del portal y la lista y el detalle internos deberán mostrar el badge "Atrasada" junto al badge de estado.
- **T2.1-R2** (Ubicuo) El badge deberá tener texto visible e icono, en tono rojo, sin depender solo del color.
- **T2.1-R3** (Ubicuo) El badge deberá ser un componente reutilizable en las cuatro vistas.

### T2.2. Filtro interno

- **T2.2-R1** (Evento) Cuando el usuario active "Solo atrasadas" en la lista interna, el sistema deberá pedir la lista con `overdue=true` y mostrar solo esas solicitudes.
- **T2.2-R2** (Ubicuo) El filtro deberá ser operable con teclado y combinarse con los filtros existentes.

### T2.3. Mensaje al cliente

- **T2.3-R1** (Estado) Mientras la solicitud esté atrasada, el detalle del portal deberá mostrar el encabezado "Tu recolección está retrasada" y el texto "La fecha programada ya pasó y el servicio aún no se ha realizado. Nuestro equipo te contactará para reprogramarlo."

---

## Fase 3 — Línea de tiempo del portal (web)

### T3.1. Armado de pasos

- **T3.1-R1** (Ubicuo) La función deberá devolver los pasos Recibida, Cotizada, Aceptada, Programada, En camino, Recolectada, Pesada en planta y Completada, cada uno con estado (`done`, `current`, `pending`, `warning`, `error`), título, descripción y fecha opcional.
- **T3.1-R2** (Ubicuo) Las fechas deberán salir de `submittedAt`, del `uploadedAt` del último documento `COTIZACION`, de `quoteRespondedAt`, de la fecha y hora programadas, de `startedAt`/`arrivedAt`, de `completedAt`, de `weighedAt` y de `statusChangedAt` en `CERRADA`.
- **T3.1-R3** (Estado) Mientras el conductor haya llegado al sitio sin completar, el paso "En camino" deberá titularse "En sitio" con la hora de llegada.
- **T3.1-R4** (Opcional) Donde la solicitud no requiera transporte, la función deberá omitir "En camino" y "Recolectada" y describir "Programada" como entrega.
- **T3.1-R5** (Estado) Mientras la solicitud esté `BLOQUEADA`, el paso actual deberá quedar en `warning` con el texto "En revisión" y el motivo visible para el cliente.
- **T3.1-R6** (Estado) Mientras la solicitud esté `RECHAZADA`, la función deberá cortar los pasos en el paso rechazado, marcado `error` con el motivo.
- **T3.1-R7** (Estado) Mientras la solicitud esté atrasada, el paso "Programada" deberá quedar en `error` con el texto "Atrasada" y la fecha vencida.

### T3.2. Componente vertical

- **T3.2-R1** (Ubicuo) El detalle del portal deberá mostrar la línea vertical en escritorio y en móvil, incluida en solicitudes bloqueadas y rechazadas.
- **T3.2-R2** (Ubicuo) La línea deberá ser una lista ordenada con `aria-current="step"` en el paso actual y con icono y texto por estado.
- **T3.2-R3** (Ubicuo) A 360 px de ancho no deberá haber scroll horizontal y la descripción de cada paso deberá medir al menos 13 px.
- **T3.2-R4** (Ubicuo) Las fechas deberán formatearse en `es-CO` y zona `America/Bogota`.
- **T3.2-R5** (Ubicuo) `RAIL_STEPS`, `railStepIndex` y `showsRail` deberán eliminarse si quedan sin uso.

---

## Fase 4 — Verificación

### T4.1. Tipos, pruebas y lint

- **T4.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados deberán pasar sin errores nuevos, actualizando solo las pruebas existentes afectadas.

### T4.2. Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise la RCH-00009 y una solicitud que recorra el flujo completo, deberán cumplirse los criterios de aceptación 1 a 10 del spec.
