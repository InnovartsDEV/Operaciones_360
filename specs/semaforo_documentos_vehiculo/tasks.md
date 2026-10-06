# Requisitos EARS por tarea — Semáforo de documentos del vehículo

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Dato y lógica

### T1. Verificar que el listado de vehículos trae los documentos

- **T1-R1** (Ubicuo) El endpoint `GET /api/vehicles` deberá devolver, por cada vehículo, la lista `documents` con una entrada por tipo de documento y su `status` calculado.
- **T1-R2** (No deseado) Si el listado no incluyera `documents`, entonces el sistema deberá calcularlos con `toVehicleDocumentViews` igual que el detalle del vehículo.

### T2. Función de resumen semáforo

- **T2-R1** (Evento) Cuando algún documento tenga estado `VENCIDO`, el sistema deberá devolver nivel rojo con la etiqueta `doc: expirados`.
- **T2-R2** (Evento) Cuando ningún documento esté `VENCIDO` y alguno esté `SIN_DOCUMENTO`, el sistema deberá devolver nivel amarillo con la etiqueta `doc: faltan documentos`.
- **T2-R3** (Evento) Cuando todos los documentos estén `VIGENTE` o `POR_VENCER`, el sistema deberá devolver nivel verde con la etiqueta `doc: al día`.
- **T2-R4** (Evento) Cuando la lista de documentos esté vacía o ausente, el sistema deberá devolver nivel amarillo con la etiqueta `doc: faltan documentos`.
- **T2-R5** (Ubicuo) El mapa de estilos por nivel deberá reutilizar las clases verde, ámbar y rojo de `VEHICLE_DOCUMENT_STATUS_CLASS`.
- **T2-R6** (Ubicuo) `summarizeVehicleDocuments` y `VEHICLE_DOCUMENT_STATUS_CLASS` no deberán cambiar su comportamiento.
- **T2-R7** (Ubicuo) `tsc -b` y eslint deberán pasar sin errores.

---

## Fase 2 — Interfaz

### T3. Componente pastilla de documentos

- **T3-R1** (Ubicuo) El componente deberá mostrar un punto de color y el texto `doc: …` del resumen de los documentos recibidos.
- **T3-R2** (Ubicuo) El estado deberá entenderse por el texto sin depender del color.
- **T3-R3** (Ubicuo) El componente deberá renderizar en una sola línea y verse legible en modo claro y oscuro.

### T4. Selector del servicio puntual

- **T4-R1** (Ubicuo) Cada ítem del selector de vehículo (`#ss-vehicle`) deberá mostrar `placa — nombre` y, al lado de la placa, la pastilla de documentos.
- **T4-R2** (Evento) Cuando se elija un vehículo, el sistema deberá ejecutar `handleVehicleChange` con el mismo comportamiento previo.
- **T4-R3** (Ubicuo) El sistema deberá permitir elegir cualquier vehículo activo sin importar el color de su pastilla.
- **T4-R4** (Ubicuo) El selector no deberá mostrar vehículos inactivos (comportamiento actual).

### T5. Selector de la ruta fija

- **T5-R1** (Ubicuo) Cada ítem del selector de vehículo (`#route-vehicle`) deberá mostrar `placa — nombre` y, al lado de la placa, la pastilla de documentos.
- **T5-R2** (Ubicuo) El sistema deberá permitir elegir cualquier vehículo activo sin importar el color de su pastilla.
- **T5-R3** (Ubicuo) El guardado de la ruta fija deberá conservar su comportamiento actual.

---

## Fase 3 — Verificación

### T6. Verificación final

- **T6-R1** (Ubicuo) `pnpm --filter web exec tsc -b`, eslint sobre lo tocado y `pnpm check-types` deberán pasar.
- **T6-R2** (Evento) Cuando el usuario revise vehículos de cada caso (al día, por vencer, faltan documentos, vencido, vencido + faltante, sin documentos), cada uno deberá mostrar la pastilla esperada en ambos selectores.
- **T6-R3** (Ubicuo) `/vehicles` y el portal del conductor deberán verse igual que antes.
- **T6-R4** (Ubicuo) Los criterios de aceptación 1 a 9 del spec deberán cumplirse.
