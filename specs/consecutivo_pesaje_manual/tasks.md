# Requisitos EARS por tarea — Consecutivo de pesajes manuales

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Persistencia

### T1.1. Esquema y migración

- **T1.1-R1** (Ubicuo) El esquema deberá tener un contador de consecutivos por organización con el último número asignado.
- **T1.1-R2** (Ubicuo) Cada `ScheduledServiceDischarge` deberá tener `organizationId` y `consecutive` obligatorios.
- **T1.1-R3** (Ubicuo) La combinación `organizationId` + `consecutive` deberá ser única.
- **T1.1-R4** (Evento) Cuando se aplique la migración, el sistema deberá numerar las descargas existentes por organización, ordenadas por `createdAt` y luego `id`, empezando en 1.
- **T1.1-R5** (Evento) Cuando termine el backfill, el contador de cada organización deberá quedar en el mayor número asignado.
- **T1.1-R6** (Ubicuo) La migración no deberá modificar `DisposalTrip.ticketNumber` ni `DisposalTripTicketCounter`.

### T1.2. Asignación en el repositorio

- **T1.2-R1** (Evento) Cuando se registre un resultado con una descarga de un residuo sin descarga previa, el sistema deberá asignarle el siguiente número del contador de su organización.
- **T1.2-R2** (Evento) Cuando se vuelva a registrar el resultado y un residuo ya tenía descarga, el sistema deberá conservar su consecutivo.
- **T1.2-R3** (Ubicuo) El sistema no deberá reutilizar el consecutivo de una descarga eliminada.
- **T1.2-R4** (Ubicuo) La asignación deberá ocurrir en la misma transacción que el registro del resultado.
- **T1.2-R5** (No deseado) Si la transacción del registro falla, entonces el contador no deberá quedar incrementado.
- **T1.2-R6** (Ubicuo) El contador deberá incrementarse de forma atómica para que dos registros concurrentes de la misma organización no obtengan el mismo número.
- **T1.2-R7** (Ubicuo) Los contadores de organizaciones distintas deberán ser independientes.
- **T1.2-R8** (Ubicuo) La entidad, los puertos y los mappers de resultado y servicio programado deberán exponer `consecutive` en cada descarga.
- **T1.2-R9** (Ubicuo) El comportamiento existente de unidad de medida (`previousUnits`) y del resto del resultado no deberá cambiar.

---

## Fase 2 — Contrato compartido

### T2.1. Entidad compartida

- **T2.1-R1** (Ubicuo) La entidad de descarga en `@repo/shared` deberá incluir `consecutive` numérico.
- **T2.1-R2** (Ubicuo) `packages/shared` deberá reconstruirse sin errores de tipos en `apps/api` ni `apps/web`.

---

## Fase 3 — Reporte Excel

### T3.1. Consulta en lote y armado de filas

- **T3.1-R1** (Ubicuo) El servicio deberá resolver los consecutivos de todas las entries del rango con una sola consulta en lote por (`scheduledServiceId`, `wasteTypeId`).
- **T3.1-R2** (Ubicuo) Cada fila deberá incluir `consecutivo_manual` con el consecutivo de la descarga de su servicio y residuo.
- **T3.1-R3** (Estado) Mientras la entry no tenga descarga manual asociada, `consecutivo_manual` deberá quedar vacío.
- **T3.1-R4** (Ubicuo) El resultado no deberá incluir consecutivos de otra organización.
- **T3.1-R5** (Ubicuo) El resto de campos, orden y filtros de las filas existentes no deberán cambiar.

### T3.2. Columna en el .xlsx

- **T3.2-R1** (Ubicuo) El archivo deberá tener 19 columnas, siendo la 19 `consecutivo_manual`, después de `observaciones`.
- **T3.2-R2** (Ubicuo) Las 18 columnas originales deberán conservar nombre, orden y formato.
- **T3.2-R3** (Ubicuo) `consecutivo_manual` deberá ser una celda numérica entera, sin separador de miles.
- **T3.2-R4** (Ubicuo) La columna nueva deberá estar cubierta por el encabezado en negrita y el autofiltro.
- **T3.2-R5** (Estado) Mientras no haya filas, el archivo deberá contener solo los 19 encabezados.

---

## Fase 4 — Verificación

### T4.1. Pruebas, tipos y lint

- **T4.1-R1** (Ubicuo) Deberán existir pruebas del repositorio (asignación, conservación por residuo, número nuevo, transacción fallida, aislamiento por organización).
- **T4.1-R2** (Ubicuo) Deberán existir pruebas del servicio de exportación (columna, vacío sin descarga, consulta en lote) y del adaptador (19 encabezados, columna numérica).
- **T4.1-R3** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint` deberán pasar sin errores nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario registre recolecciones con descargas, las re-registre y abra el Excel de báscula, los criterios de aceptación 1 a 9 del spec deberán cumplirse.
