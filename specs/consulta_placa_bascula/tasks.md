# Requisitos EARS por tarea — Consulta por placa en báscula

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos y contrato

### T1.1 Origen `PLANTA`

- **T1.1-R1** (Ubicuo) El enum `ScheduledServiceSource` deberá incluir `PLANTA`.
- **T1.1-R2** (Ubicuo) El esquema Prisma y la base de datos no deberán presentar drift.

### T1.2 Contrato compartido

- **T1.2-R1** (Ubicuo) `@repo/shared` deberá exportar `PlateLookupResult` con vehículo, viaje abierto, servicios pendientes, próximos servicios, último pesaje e historial.
- **T1.2-R2** (Ubicuo) El esquema de entrada de pesaje deberá exigir `serviceIds` con mínimo uno y sin duplicados.
- **T1.2-R3** (Ubicuo) `@repo/shared` deberá exportar el esquema `createPlantService` (cliente, generador, documento opcional, conductor opcional, mínimo una opción de residuo).
- **T1.2-R4** (Ubicuo) `@repo/shared` deberá compilar sin errores.

---

## Fase 2 — API

### T2.1 Consultas del repositorio

- **T2.1-R1** (Evento) Cuando se pida el último pesaje de un vehículo, el sistema deberá devolver su viaje `FINALIZADO` más reciente por fecha de salida.
- **T2.1-R2** (Evento) Cuando se pida el historial, el sistema deberá devolver los 10 viajes más recientes del vehículo con pesos, ticket, clientes y residuos.
- **T2.1-R3** (Ubicuo) Las consultas deberán estar limitadas a la organización.

### T2.2 Consulta por placa

- **T2.2-R1** (Evento) Cuando se consulte `GET /api/weighing/plate-lookup?plate=`, el sistema deberá normalizar la placa y buscar el vehículo en la organización.
- **T2.2-R2** (No deseado) Si la placa no está registrada, entonces el sistema deberá responder 404 "La placa {placa} no está registrada en la flota.".
- **T2.2-R3** (Evento) Cuando la placa exista, el sistema deberá devolver tipo de vehículo con capacidad, conductor asignado, viaje abierto, tara y datos del último pesaje, e historial.
- **T2.2-R4** (Evento) Cuando el vehículo tenga servicios `PENDIENTE_INGRESO` del día, cada uno deberá incluir número, origen, cliente con NIT, generador, residuos declarados o planeados, `wasteOptions` y manifiesto.
- **T2.2-R5** (Estado) Mientras la solicitud del servicio tenga `isWasteGenerator`, el generador deberá ser `wasteGeneratorName`; si no, el cliente.
- **T2.2-R6** (Evento) Cuando el vehículo tenga servicios del día aún no recolectados, el sistema deberá devolverlos como informativos.
- **T2.2-R7** (Ubicuo) El endpoint deberá requerir `weighing:read`.

### T2.3 Registro con servicios elegidos

- **T2.3-R1** (Evento) Cuando se registre el pesaje lleno, el sistema deberá incluir en el viaje solo los `serviceIds` enviados.
- **T2.3-R2** (No deseado) Si algún `serviceId` no está `PENDIENTE_INGRESO` para ese vehículo y fecha, entonces el sistema deberá responder 409 sin cambios.
- **T2.3-R3** (Ubicuo) La cobertura de residuos deberá validarse solo para los servicios elegidos.
- **T2.3-R4** (Estado) Mientras queden servicios no elegidos, estos deberán permanecer `PENDIENTE_INGRESO`.
- **T2.3-R5** (Evento) Cuando se registre la salida y el vehículo tenga servicios `PENDIENTE_INGRESO`, el sistema deberá abrir un viaje nuevo.

### T2.4 Ingreso en planta

- **T2.4-R1** (Evento) Cuando se envíe `POST /api/weighing/plant-services`, el sistema deberá validar las opciones de residuo con el catálogo del cliente para hoy.
- **T2.4-R2** (No deseado) Si el vehículo tiene servicios pendientes o un viaje abierto, entonces el sistema deberá responder 409.
- **T2.4-R3** (Evento) Cuando la petición sea válida, el sistema deberá crear un servicio origen `PLANTA`, fecha hoy, estado `PENDIENTE_INGRESO`, con los residuos elegidos, y abrir el viaje del vehículo.
- **T2.4-R4** (Ubicuo) El endpoint deberá requerir `weighing:registerEntry` y registrar la operación en auditoría.
- **T2.4-R5** (Estado) Mientras el vehículo esté inactivo, el sistema deberá rechazar el ingreso en planta con 409.

### T2.5 Origen `PLANTA` en el resto del sistema

- **T2.5-R1** (Estado) Mientras un servicio tenga origen `PLANTA`, el sistema deberá rechazar su edición desde la programación con 409.
- **T2.5-R2** (Evento) Cuando se cree un servicio `PLANTA`, el sistema no deberá enviar notificación de asignación.
- **T2.5-R3** (Ubicuo) Toda condición que distinga `FIXED_ROUTE`/`AD_HOC` deberá tratar `PLANTA` de forma explícita.

### T2.6 Pruebas

- **T2.6-R1** (Ubicuo) Las pruebas deberán cubrir placa inexistente, inactiva, sin pendientes, varios pendientes, subconjunto de servicios, reapertura tras salida e ingreso en planta válido e inválido.
- **T2.6-R2** (Ubicuo) `pnpm --filter api test` deberá pasar.

---

## Fase 3 — Frontend

### T3.1 Panel de consulta

- **T3.1-R1** (Ubicuo) `WeighingTab` deberá mostrar un buscador "Consultar placa" sobre la tabla.
- **T3.1-R2** (Evento) Cuando se consulte una placa, el panel deberá mostrar vehículo y tipo, tara y último pesaje, servicios pendientes, próximos servicios e historial colapsable.
- **T3.1-R3** (No deseado) Si la consulta responde 404, entonces el panel deberá mostrar el mensaje del servidor.
- **T3.1-R4** (Estado) Mientras el vehículo esté inactivo, el panel deberá mostrar aviso y deshabilitar acciones.

### T3.2 Selección de servicios

- **T3.2-R1** (Estado) Mientras haya varios servicios pendientes, ninguno deberá estar preseleccionado y "Registrar pesaje lleno" deberá estar deshabilitado hasta elegir uno.
- **T3.2-R2** (Estado) Mientras haya un solo servicio pendiente, deberá mostrarse seleccionado de forma visible.
- **T3.2-R3** (Ubicuo) `WeighingEntryForm` deberá mostrar solo los servicios elegidos y enviar sus `serviceIds`.
- **T3.2-R4** (Ubicuo) Las precargas de cada fila deberán venir solo de su propio servicio.
- **T3.2-R5** (Evento) Cuando se use la acción de la tabla, el sistema deberá abrir el mismo flujo de selección.

### T3.3 Formulario de ingreso en planta

- **T3.3-R1** (Estado) Mientras el vehículo no tenga pendientes ni viaje abierto, el panel deberá ofrecer "Ingreso en planta".
- **T3.3-R2** (Ubicuo) El formulario deberá pedir cliente, generador (precargado con el cliente), conductor (asignado por defecto) y opciones de residuo del catálogo del cliente.
- **T3.3-R3** (Evento) Cuando se guarde, el sistema deberá abrir el pesaje lleno del viaje creado.

### T3.4 Badge de origen

- **T3.4-R1** (Ubicuo) `ServiceTypeBadge` deberá mostrar "En planta" para el origen `PLANTA`.

---

## Fase 4 — Verificación

### T4.1 Chequeos automáticos

- **T4.1-R1** (Ubicuo) `pnpm check-types` deberá terminar sin errores.
- **T4.1-R2** (Ubicuo) `pnpm --filter web lint` y `pnpm --filter api lint` deberán terminar sin errores.
- **T4.1-R3** (Ubicuo) `pnpm --filter api test` deberá pasar.

### T4.2 Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios de aceptación 1–8 del spec deberán cumplirse.
