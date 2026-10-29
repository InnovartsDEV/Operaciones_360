# Requisitos EARS por tarea — Báscula sin celda de disposición

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contratos compartidos

### T1. Prisma: celda en la entrada, quitar celda de báscula y viaje

- **T1-R1** (Ubicuo) La base de datos deberá almacenar la celda de disposición de cada entrada de pesaje en `disposal_trip_entries.disposal_site_id`, con clave foránea a `disposal_sites` y política `restrict`.
- **T1-R2** (Ubicuo) La base de datos no deberá tener la columna `scales.disposal_site_id`.
- **T1-R3** (Ubicuo) La base de datos no deberá tener la columna `disposal_trips.disposal_site_id`.
- **T1-R4** (Evento) Cuando se aplique la migración, el sistema deberá copiar el `disposal_site_id` de cada viaje a todas sus entradas existentes antes de eliminar la columna del viaje.
- **T1-R5** (No deseado) Si un viaje no tenía `disposal_site_id` al migrar, entonces sus entradas deberán quedar con `disposal_site_id` nulo.
- **T1-R6** (No deseado) Si una celda está referenciada por alguna entrada de pesaje, entonces la base de datos deberá rechazar su eliminación física.
- **T1-R7** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración.

### T2. Shared: schemas y entidades

- **T2-R1** (Ubicuo) El schema de creación y actualización de báscula no deberá incluir `disposalSiteId`.
- **T2-R2** (Ubicuo) La entidad `Scale` compartida no deberá exponer `disposalSiteId`.
- **T2-R3** (Ubicuo) La entidad `DisposalTrip` compartida deberá exponer `disposalSites` como lista de `{ id, code, name }` y no deberá exponer `disposalSiteId`.
- **T2-R4** (Ubicuo) Cada entrada de pesaje en la entidad compartida deberá exponer `disposalSite` como `{ id, code, name }` o `null`.
- **T2-R5** (Ubicuo) Cada tratamiento sugerido del detalle de pesaje deberá exponer `disposalSite` como `{ id, code, name }` o `null`.
- **T2-R6** (Ubicuo) El schema de registro de pesaje lleno no deberá aceptar una celda enviada por el cliente.
- **T2-R7** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T3. Scales API sin celda

- **T3-R1** (Evento) Cuando se cree una báscula con código, nombre y capacidad máxima, el sistema deberá guardarla sin requerir celda de disposición.
- **T3-R2** (Evento) Cuando se actualice una báscula, el sistema deberá aceptar el cuerpo sin `disposalSiteId`.
- **T3-R3** (No deseado) Si el cuerpo de creación o actualización incluye `disposalSiteId`, entonces el sistema deberá ignorarlo sin guardarlo ni responder error (los schemas no son `.strict()`).
- **T3-R4** (Ubicuo) Las respuestas de listado y detalle de básculas no deberán incluir `disposalSiteId`.
- **T3-R5** (Evento) Cuando se inactive una celda de disposición, el sistema no deberá consultar ni advertir sobre básculas asociadas.
- **T3-R6** (Ubicuo) Las pruebas de `scales` y `disposal-sites` deberán pasar.

### T4. Puerto de catálogo con celda

- **T4-R1** (Ubicuo) El puerto `WasteTreatmentCatalogPort` deberá devolver, por cada tratamiento permitido de un residuo, su celda como `{ id, code, name }` o `null`.
- **T4-R2** (Evento) Cuando se consulten los tratamientos de un residuo, el adaptador deberá devolver la celda configurada en el par (residuo, tratamiento).
- **T4-R3** (No deseado) Si el par (residuo, tratamiento) no tiene celda, entonces el adaptador deberá devolver `disposalSite: null`.
- **T4-R4** (Ubicuo) El módulo `route-scheduling` no deberá importar código de `bioger-360`.

### T5. Disposal trips: celda por entrada

- **T5-R1** (Evento) Cuando se registre un pesaje lleno, el sistema deberá guardar en cada entrada la celda del par (residuo, tratamiento) elegido.
- **T5-R2** (No deseado) Si el par (residuo, tratamiento) de alguna entrada no tiene celda, entonces el sistema deberá rechazar el registro con 400 indicando el tratamiento y el residuo, y pidiendo configurarla en Tratamientos.
- **T5-R3** (No deseado) Si el tratamiento no está asociado al residuo, entonces el sistema deberá rechazar el registro con 400 (validación existente).
- **T5-R4** (Evento) Cuando las entradas de un viaje apunten a celdas distintas, el sistema deberá registrar el pesaje sin error.
- **T5-R5** (Ubicuo) El sistema no deberá guardar celda en el viaje ni derivarla de la báscula.
- **T5-R6** (Evento) Cuando se registre un pesaje lleno, el sistema deberá auditar `disposalTrip.entryRegistered` con la celda de cada entrada y sin `disposalSiteId` de viaje.
- **T5-R7** (Evento) Cuando se registre un pesaje vacío, el sistema deberá aceptar cualquier báscula activa de la organización.
- **T5-R8** (Ubicuo) El sistema no deberá validar que la báscula de salida pertenezca al mismo sitio que el ingreso.
- **T5-R9** (Ubicuo) Las validaciones de peso, capacidad máxima de la báscula y fecha de salida deberán conservar su comportamiento actual.
- **T5-R10** (Evento) Cuando se consulte la lista o el detalle de un viaje, el sistema deberá devolver `disposalSites` con las celdas distintas de sus entradas.
- **T5-R11** (Estado) Mientras un viaje esté en `PENDIENTE_INGRESO`, el sistema deberá devolver `disposalSites` vacío.
- **T5-R12** (Evento) Cuando se consulte el detalle de pesaje de un viaje, cada tratamiento sugerido deberá incluir su celda.
- **T5-R13** (Ubicuo) Las pruebas de servicio y repositorio de disposal-trips deberán pasar, y `pnpm --filter api build` deberá compilar.

---

## Fase 3 — Web

### T6. Básculas sin celda en UI

- **T6-R1** (Ubicuo) El formulario de báscula no deberá mostrar selector de celda de disposición.
- **T6-R2** (Evento) Cuando el usuario complete código y nombre, el formulario de báscula deberá permitir guardar sin elegir celda.
- **T6-R3** (Ubicuo) La pantalla de Básculas deberá mostrar las básculas en una lista plana, sin agrupación por sitio.
- **T6-R4** (Ubicuo) La pantalla de Básculas no deberá mostrar la métrica "Sitios de disposición" ni el dato "Sitio" en tabla o tarjeta.
- **T6-R5** (Ubicuo) La pantalla de Básculas no deberá consultar el listado de celdas.

### T7. Pesaje lleno y vacío

- **T7-R1** (Ubicuo) El selector de báscula de los formularios de pesaje deberá listar todas las básculas activas en una lista plana.
- **T7-R2** (Ubicuo) El resumen del encabezado del pesaje lleno no deberá mostrar sitio de disposición tomado de la báscula.
- **T7-R3** (Evento) Cuando el operador elija el tratamiento de un residuo, el formulario de pesaje lleno deberá mostrar la celda resultante en solo lectura.
- **T7-R4** (Estado) Mientras el tratamiento elegido no tenga celda configurada, el formulario deberá mostrar la advertencia "Sin celda parametrizada" en esa fila.
- **T7-R5** (No deseado) Si alguna fila tiene un tratamiento sin celda, entonces el formulario deberá impedir el envío del pesaje lleno.
- **T7-R6** (Ubicuo) El formulario de pesaje vacío deberá listar todas las básculas activas sin filtrar por sitio.
- **T7-R7** (Ubicuo) El formulario de pesaje vacío deberá mostrar las celdas del viaje a partir de `trip.disposalSites`.
- **T7-R8** (Ubicuo) `pnpm --filter web check-types` y lint no deberán reportar errores en los archivos modificados.

### T8. Tabla y detalle del viaje

- **T8-R1** (Ubicuo) La tabla del operador deberá mostrar en "Sitio" los nombres de las celdas distintas del viaje.
- **T8-R2** (Estado) Mientras el viaje no tenga entradas, la tabla del operador deberá mostrar "—" en "Sitio".
- **T8-R3** (Evento) Cuando el usuario abra el detalle de un viaje, el sistema deberá mostrar la celda de cada servicio y residuo.
- **T8-R4** (No deseado) Si una entrada histórica no tiene celda, entonces el detalle deberá mostrar "—" para esa entrada.
- **T8-R5** (Ubicuo) `pnpm --filter web check-types` y lint no deberán reportar errores en los archivos modificados.

---

## Fase 4 — Cierre

### T9. Verificación y limpieza

- **T9-R1** (Ubicuo) El repositorio no deberá contener referencias a `Scale.disposalSiteId`, `trip.disposalSiteId`, `dependentScales` ni al mensaje "mismo sitio de disposición".
- **T9-R2** (Ubicuo) `specs/ingreso_a_bascula.spec.md` deberá reflejar que la celda se deriva de residuo + tratamiento y que la báscula de salida puede ser cualquiera activa.
- **T9-R3** (Ubicuo) `CLAUDE.md` no deberá afirmar que `Scale` pertenece a un `DisposalSite`.
- **T9-R4** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar sin errores.
