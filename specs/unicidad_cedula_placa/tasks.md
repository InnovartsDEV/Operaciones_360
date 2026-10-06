# Requisitos EARS por tarea — Unicidad por cédula y por placa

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

### T1. Migración: backfill, pre-chequeo y índices únicos parciales

- **T1-R1** (Evento) Cuando se aplique la migración, el sistema deberá normalizar `vehicles.plate` (sin espacios ni guiones, en mayúsculas) antes de crear los índices.
- **T1-R2** (Evento) Cuando se aplique la migración, el sistema deberá aplicar `trim` a `drivers.number_document`, `transportation_companies.number_document` y `driver_crew_members.document_number`.
- **T1-R3** (Evento) Cuando se aplique la migración, el sistema deberá pasar a mayúsculas `drivers.number_document` de los conductores con `type_document = 'PASAPORTE'`.
- **T1-R4** (No deseado) Si tras el backfill existen vehículos activos con la misma placa en una organización, entonces la migración deberá abortar con un error que liste organización, valor y cantidad, sin modificar datos de negocio más allá del backfill de normalización.
- **T1-R5** (No deseado) Si tras el backfill existen conductores activos o empresas activas con el mismo `tipo + número` en una organización, o auxiliares con el mismo documento, entonces la migración deberá abortar con un error equivalente al de T1-R4.
- **T1-R6** (Ubicuo) La base de datos deberá tener un índice único `vehicles (organization_id, plate)` que excluya registros con `deleted_at` no nulo.
- **T1-R7** (Ubicuo) La base de datos deberá tener índices únicos `drivers` y `transportation_companies (organization_id, type_document, number_document)` que excluyan registros con `deleted_at` no nulo.
- **T1-R8** (Ubicuo) La base de datos deberá tener un índice único `driver_crew_members (organization_id, document_number)`.
- **T1-R9** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift tras aplicar la migración (los índices parciales no se declaran en `schema.prisma`).
- **T1-R10** (Evento) Cuando un registro con `deleted_at` no nulo comparta llave con uno activo, la base de datos deberá permitirlo.

### T2. Shared: helper de normalización de documento

- **T2-R1** (Ubicuo) `@repo/shared` deberá exportar `normalizeTypedDocumentNumber` que reciba el tipo de documento (o `null`) y el número.
- **T2-R2** (Evento) Cuando se normalice un número, el sistema deberá eliminar espacios al inicio y al final.
- **T2-R3** (Evento) Cuando el tipo sea `PASAPORTE`, el sistema deberá además devolver el número en mayúsculas.
- **T2-R4** (Evento) Cuando el tipo no sea `PASAPORTE` o sea `null`, el sistema no deberá alterar las mayúsculas del número.
- **T2-R5** (Ubicuo) `@repo/shared` deberá exportar `normalizePlate` para uso de api y web.
- **T2-R6** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T3. Vehículos: placa única

- **T3-R1** (Evento) Cuando se cree un vehículo, el sistema deberá guardar la placa normalizada con `normalizePlate`.
- **T3-R2** (No deseado) Si la placa queda vacía tras normalizar, entonces el sistema deberá rechazar la operación con 400.
- **T3-R3** (No deseado) Si ya existe un vehículo no eliminado de la misma organización con la misma placa normalizada, entonces el sistema deberá rechazar la creación con 409 y el mensaje `Ya existe un vehículo con la placa "<placa>".`.
- **T3-R4** (Evento) Cuando se actualice un vehículo con una placa distinta a la actual, el sistema deberá validar unicidad excluyendo al propio vehículo.
- **T3-R5** (Evento) Cuando se actualice un vehículo sin cambiar su placa, el sistema no deberá validar unicidad ni rechazar la operación.
- **T3-R6** (Estado) Mientras el vehículo existente con la misma placa esté inactivo, el mensaje de 409 deberá indicar que está inactivo y sugerir reactivarlo.
- **T3-R7** (Estado) Mientras el vehículo con la misma placa esté eliminado, el sistema deberá permitir crear uno nuevo.
- **T3-R8** (Evento) Cuando la misma placa exista en otra organización, el sistema deberá permitir la creación.
- **T3-R9** (No deseado) Si la base de datos rechaza la operación con `P2002` por una petición simultánea, entonces el sistema deberá responder 409 con el mismo mensaje y no 500.
- **T3-R10** (Ubicuo) Las respuestas de vehículos deberán devolver la placa normalizada.
- **T3-R11** (Ubicuo) Las pruebas del servicio de vehículos deberán pasar.

### T4. Conductores: tipo + documento únicos

- **T4-R1** (Evento) Cuando se cree un conductor, el sistema deberá guardar el número de documento normalizado con `normalizeTypedDocumentNumber`.
- **T4-R2** (No deseado) Si ya existe un conductor no eliminado de la misma organización con el mismo tipo y número normalizado, entonces el sistema deberá rechazar la creación con 409 y el mensaje `Ya existe un conductor con el documento <tipo> <número>.`.
- **T4-R3** (Evento) Cuando existan conductores con el mismo número y tipos distintos (ej. CC y CE), el sistema deberá permitirlos.
- **T4-R4** (Evento) Cuando se actualice un conductor, el sistema deberá armar la llave con los valores del cuerpo completados con los del registro actual y validar unicidad solo si la llave cambia, excluyendo al propio conductor.
- **T4-R5** (Evento) Cuando solo cambie el tipo de documento o solo el número, el sistema deberá completar la llave con el otro valor del registro existente.
- **T4-R6** (Estado) Mientras el conductor existente con la misma llave esté inactivo, el mensaje de 409 deberá indicar que está inactivo y sugerir reactivarlo.
- **T4-R7** (Estado) Mientras el conductor con la misma llave esté eliminado, el sistema deberá permitir crear uno nuevo.
- **T4-R8** (No deseado) Si la base de datos rechaza la operación con `P2002`, entonces el sistema deberá responder 409 con el mismo mensaje y no 500.
- **T4-R9** (Ubicuo) El aprovisionamiento de acceso al portal del conductor (`driver-portal-provisioning`) deberá conservar su comportamiento actual.
- **T4-R10** (Ubicuo) Las pruebas del servicio de conductores deberán pasar.

### T5. Auxiliares: documento único

- **T5-R1** (Evento) Cuando se cree o actualice un auxiliar, el sistema deberá guardar el documento con `trim`.
- **T5-R2** (No deseado) Si ya existe un auxiliar de la misma organización con el mismo documento, entonces el sistema deberá rechazar la creación con 409 y el mensaje `Ya existe un auxiliar con el documento <número>.`.
- **T5-R3** (Evento) Cuando se actualice un auxiliar con un documento distinto al actual, el sistema deberá validar unicidad excluyendo al propio auxiliar.
- **T5-R4** (Evento) Cuando se actualice un auxiliar sin cambiar el documento, el sistema no deberá validar unicidad.
- **T5-R5** (Evento) Cuando el mismo documento exista en otra organización, el sistema deberá permitir la creación.
- **T5-R6** (Evento) Cuando se elimine un auxiliar, el sistema deberá liberar su documento para nuevas altas.
- **T5-R7** (No deseado) Si la base de datos rechaza la operación con `P2002`, entonces el sistema deberá responder 409 con el mismo mensaje y no 500.
- **T5-R8** (Ubicuo) Las pruebas del servicio de auxiliares deberán pasar.

### T6. Empresas transportadoras: tipo + documento únicos

- **T6-R1** (Evento) Cuando se cree o actualice una empresa, el sistema deberá guardar el número de documento con `trim`.
- **T6-R2** (No deseado) Si ya existe una empresa no eliminada de la misma organización con el mismo tipo y número, entonces el sistema deberá rechazar la creación con 409 y el mensaje `Ya existe una empresa transportadora con el documento <tipo> <número>.`.
- **T6-R3** (Evento) Cuando se actualice una empresa, el sistema deberá validar unicidad solo si la llave efectiva (tipo + número, completada con los valores actuales) cambia, excluyendo a la propia empresa.
- **T6-R4** (Estado) Mientras la empresa existente con la misma llave esté inactiva, el mensaje de 409 deberá indicar que está inactiva y sugerir reactivarla.
- **T6-R5** (Estado) Mientras la empresa con la misma llave esté eliminada, el sistema deberá permitir crear una nueva.
- **T6-R6** (No deseado) Si la base de datos rechaza la operación con `P2002`, entonces el sistema deberá responder 409 con el mismo mensaje y no 500.
- **T6-R7** (Ubicuo) Las pruebas del servicio de empresas deberán pasar.

### T7. Herramienta de IA: búsqueda de placa normalizada

- **T7-R1** (Evento) Cuando la herramienta de vehículos reciba una placa, el sistema deberá compararla con la placa de cada vehículo aplicando `normalizePlate` a ambos lados.
- **T7-R2** (Evento) Cuando se busque `abc 123`, `ABC-123` o `abc123`, el sistema deberá devolver el mismo vehículo.
- **T7-R3** (Ubicuo) Las pruebas de la herramienta (nuevas o existentes) deberán pasar.

---

## Fase 3 — Web

### T8. Mostrar el mensaje del 409 en los formularios

- **T8-R1** (Evento) Cuando el API responda 409 al guardar un vehículo, conductor, auxiliar o empresa, el formulario deberá mostrar el mensaje del servidor (alerta dentro del diálogo ya existente).
- **T8-R2** (Estado) Mientras se muestre el error de duplicado, el diálogo del formulario deberá permanecer abierto con los datos digitados.
- **T8-R3** (Evento) Cuando el alta de un auxiliar al catálogo desde `CrewEditor` responda 409, el sistema deberá considerarlo ya existente y continuar agregándolo a la tripulación sin mostrar error.
- **T8-R4** (No deseado) Si el alta del auxiliar desde `CrewEditor` falla con un error distinto de 409, entonces el sistema deberá mostrar un toast de error.
- **T8-R5** (Ubicuo) `pnpm --filter web lint` y `tsc -b` deberán pasar sin errores nuevos.

---

## Fase 4 — Verificación

### T9. Verificación final

- **T9-R1** (Ubicuo) `pnpm check-types`, `pnpm lint` y `pnpm --filter api test` deberán pasar.
- **T9-R2** (Evento) Cuando el usuario aplique la migración, `prisma migrate status` deberá reportar la base sin drift.
- **T9-R3** (Evento) Cuando se intente duplicar una placa, un documento de conductor, un documento de auxiliar o un documento de empresa desde la interfaz, el sistema deberá mostrar el mensaje del servidor.
- **T9-R4** (Ubicuo) Los criterios de aceptación 1 a 10 del spec deberán cumplirse.
