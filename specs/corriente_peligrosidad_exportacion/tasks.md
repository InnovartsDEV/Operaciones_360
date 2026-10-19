# Requisitos EARS por tarea — Corriente de peligrosidad y dirección en el export de pesaje

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos para las columnas nuevas

### T1.1. Consultas en lote del repositorio

- **T1.1-R1** (Ubicuo) El puerto del repositorio de pesaje deberá ofrecer una consulta que, dados ids de tipo de residuo de una organización, devuelva `codigo_respel` y `peligroso` de cada uno.
- **T1.1-R2** (Ubicuo) El puerto del repositorio de servicios programados deberá ofrecer `findByIds(organizationId, ids)` que devuelva los `ScheduledService` necesarios para resolver su dirección.
- **T1.1-R3** (Evento) Cuando se invoque cualquiera de las dos consultas, el sistema deberá resolver todos los ids en una sola consulta por tipo, sin consulta por id.
- **T1.1-R4** (No deseado) Si un id no existe en la organización, entonces la consulta deberá omitirlo sin lanzar error.
- **T1.1-R5** (Ubicuo) Las consultas deberán filtrar por `organizationId`.

### T1.2. Resolver de dirección disponible para pesaje

- **T1.2-R1** (Ubicuo) `ServiceAddressResolver` deberá ser exportado por el módulo de rutas fijas y estar disponible para inyección en `disposal-trips.module.ts`.
- **T1.2-R2** (Ubicuo) El módulo de pesaje no deberá importar código de `bioger-360`.
- **T1.2-R3** (Ubicuo) El comportamiento de resolución existente (solicitud → parada → cliente → última solicitud → `null`) no deberá cambiar.

---

## Fase 2 — Armado y render

### T2.1. Filas con corriente de peligrosidad, origen y dirección

- **T2.1-R1** (Ubicuo) `DisposalTripExportRow` deberá declarar `direccion`, `corriente_peligrosidad` y `origen`, y ya no deberá declarar `corriente`.
- **T2.1-R2** (Estado) Mientras el tipo de residuo de la entry sea peligroso y tenga `codigo_respel`, el sistema deberá poner ese código tal cual en `corriente_peligrosidad`.
- **T2.1-R3** (Estado) Mientras el tipo de residuo no sea peligroso o no tenga `codigo_respel`, el sistema deberá dejar `corriente_peligrosidad` vacía.
- **T2.1-R4** (Ubicuo) El sistema deberá poner en `origen` el nombre del parámetro de `originId`, igual que hacía antes la columna `corriente`.
- **T2.1-R5** (Evento) Cuando exista una dirección resuelta para el `scheduledServiceId` de la entry, el sistema deberá ponerla en `direccion`.
- **T2.1-R6** (No deseado) Si no hay dirección resuelta, entonces el sistema deberá dejar `direccion` vacía, sin error.
- **T2.1-R7** (Ubicuo) El sistema no deberá incluir barrio en ninguna columna.
- **T2.1-R8** (Ubicuo) El sistema no deberá combinar corriente de peligrosidad, origen y dirección en un mismo campo.
- **T2.1-R9** (Ubicuo) El sistema deberá resolver tipos de residuo, direcciones y demás nombres en lote, sin consultas por fila.
- **T2.1-R10** (Ubicuo) Las demás columnas deberán conservar su valor y formato actuales.

### T2.2. Renderer y specs existentes

- **T2.2-R1** (Ubicuo) El renderer deberá escribir 21 columnas con encabezados exactos, en el orden `id_registro, fecha_entrada, hora_entrada, fecha_salida, hora_salida, placa, tipo_vehiculo, conductor, cliente, generador, direccion, residuo, corriente_peligrosidad, origen, Manifiesto, tratamiento, peso_entrada, peso_salida, peso_neto, observaciones, consecutivo_manual`.
- **T2.2-R2** (Ubicuo) `direccion` deberá tener un ancho mayor que `corriente_peligrosidad`.
- **T2.2-R3** (Ubicuo) El autofiltro deberá cubrir las 21 columnas.
- **T2.2-R4** (Ubicuo) Los specs existentes del servicio y del renderer del export deberán actualizarse al nuevo contrato y pasar, sin añadir specs nuevos.

---

## Fase 3 — Verificación

### T3.1. Comprobaciones automáticas

- **T3.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T3.1-R2** (Ubicuo) `pnpm --filter api lint` deberá terminar sin errores.
- **T3.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar completo.

### T3.2. Revisión manual

- **T3.2-R1** (Evento) Cuando el usuario exporte un rango con residuos peligrosos y no peligrosos, el sistema deberá mostrar el código en `corriente_peligrosidad` solo en los peligrosos.
- **T3.2-R2** (Evento) Cuando el usuario abra el archivo, el sistema deberá mostrar `direccion` y `origen` como columnas separadas.
- **T3.2-R3** (Estado) Mientras el usuario contraste el archivo con el formato de conciliación y liquidación, el sistema deberá cumplir sus nombres y orden de columnas, o el usuario deberá indicar los ajustes.
