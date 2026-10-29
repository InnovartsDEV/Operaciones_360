# Requisitos EARS por tarea — Flota propia del cliente

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Datos

### T1.1. Migración

- **T1.1-R1** (Ubicuo) `vehicles` y `drivers` deberán tener `client_id` opcional con índice; `null` significa flota de Bioger.
- **T1.1-R2** (Ubicuo) `drivers.email` deberá ser opcional en la base de datos sin modificar los datos existentes.
- **T1.1-R3** (Ubicuo) El documento del conductor deberá ser único por (organización, cliente, tipo, número) entre conductores no eliminados, tratando `client_id` nulo como un propietario (Bioger).
- **T1.1-R4** (Ubicuo) `scheduled_services` deberá tener `reference_waste_request_id` opcional.
- **T1.1-R5** (Ubicuo) `waste_requests` deberá guardar los vehículos de la entrega con su vehículo principal, la fecha estimada y el conductor elegido.

### T1.2. Tipos compartidos

- **T1.2-R1** (Ubicuo) `@repo/shared` deberá exponer el esquema de vehículo del cliente (placa, nombre, pesaje de salida, tara; tipo, configuración de ejes y RUNT opcionales) y de conductor del cliente (nombre, tipo y número de documento, teléfono).
- **T1.2-R2** (No deseado) Si el vehículo del cliente trae tipo y una configuración de ejes de otro tipo, entonces el esquema deberá rechazarlo.
- **T1.2-R3** (Ubicuo) `@repo/shared` deberá exponer los esquemas de entrega en planta (vehículos, principal, fecha estimada), confirmación al aceptar (fecha, hora, vehículo, conductor), entrega adicional y recurrente (residuos con cantidad y unidad) y registro de llegada (manifiesto opcional).
- **T1.2-R4** (Ubicuo) `Vehicle` y `Driver` deberán exponer `clientId`.
- **T1.2-R5** (Ubicuo) El esquema de vehículo de Bioger deberá seguir exigiendo `axleConfigurationId`.

### T1.3. Avisos a conductores

- **T1.3-R1** (No deseado) Si un conductor no tiene email, entonces los avisos de asignación, de servicio urgente y el aprovisionamiento del portal deberán omitirlo sin fallar.

---

## Fase 2 — Mi flota

### T2.1. API del portal

- **T2.1-R1** (Ubicuo) El portal deberá listar, crear, editar y activar/desactivar vehículos y conductores del cliente, con `@Roles(['client'])`.
- **T2.1-R2** (No deseado) Si el vehículo o conductor no es de un cliente del usuario, entonces el sistema deberá responder 404.
- **T2.1-R3** (No deseado) Si la placa ya existe en la organización, entonces el sistema deberá responder 409 con "Esta placa ya está registrada. Comunícate con Bioger.".
- **T2.1-R4** (No deseado) Si el documento del conductor ya existe para el mismo cliente, entonces el sistema deberá responder 409.
- **T2.1-R5** (Ubicuo) Las reglas de tara y pesaje de salida deberán ser las del spec `pesaje_salida_tara_vehiculo`.

### T2.2. Portal

- **T2.2-R1** (Ubicuo) El menú del portal deberá mostrar "Mi flota" dentro de Servicios.
- **T2.2-R2** (Ubicuo) "Mi flota" deberá mostrar las tablas de vehículos y conductores en el formato de "Mis solicitudes", con crear, editar y activar/desactivar.

### T2.3. Interno

- **T2.3-R1** (Ubicuo) El detalle del cliente deberá mostrar su flota y permitir editarla.
- **T2.3-R2** (Ubicuo) Vehículos y Conductores deberán mostrar por defecto solo la flota de Bioger, con filtro de propietario e insignia "Flota de <cliente>".
- **T2.3-R3** (Ubicuo) La programación interna (rutas fijas, servicios, disponibilidad de vehículos) no deberá ofrecer vehículos o conductores de un cliente para servicios de otro cliente o de rutas de Bioger.

---

## Fase 3 — Solicitud sin recogida

### T3.1. Paso "Entrega en planta"

- **T3.1-R1** (Estado) Mientras la solicitud no requiera recogida, el asistente deberá pedir al menos un vehículo de la flota del cliente, el vehículo principal y una fecha estimada opcional.
- **T3.1-R2** (Ubicuo) El asistente deberá permitir crear un vehículo nuevo sin salir del paso.
- **T3.1-R3** (Ubicuo) La solicitud deberá guardar los vehículos, el principal y la fecha estimada.

### T3.2. Contrato

- **T3.2-R1** (Ubicuo) El contrato de disposición final deberá tomar las placas de los vehículos elegidos en lugar de `contractVehicles`.

### T3.3. Aceptación y programación

- **T3.3-R1** (Estado) Mientras la solicitud no requiera recogida, la aceptación en el portal deberá pedir fecha, hora, vehículo principal y conductor de la flota del cliente, con creación rápida de conductor.
- **T3.3-R2** (No deseado) Si la fecha es anterior a hoy o está fuera de la vigencia del contrato, entonces el sistema deberá responder 400.
- **T3.3-R3** (Evento) Cuando un cliente verificado acepte, el sistema deberá crear el `ScheduledService` con esos datos y dejar la solicitud `PROGRAMADA` sin `pendienteDeProgramacion`.
- **T3.3-R4** (Evento) Cuando una solicitud sin recogida de un cliente nuevo pase a `PROGRAMADA` por revalidación, el sistema deberá programarla con los datos guardados.
- **T3.3-R5** (Ubicuo) La programación de una entrega del cliente no deberá validar capacidad ni enviar avisos al conductor.
- **T3.3-R6** (Ubicuo) El comercial deberá poder reprogramar fecha, hora, vehículo o conductor del mismo cliente desde el detalle de la solicitud.

---

## Fase 4 — Entregas del cliente

### T4.1. API

- **T4.1-R1** (Evento) Cuando el cliente programe una entrega adicional válida, el sistema deberá crear un `ScheduledService` `AD_HOC` con su vehículo, conductor, residuos y `referenceWasteRequestId`, sin `externalRequestId`.
- **T4.1-R2** (Evento) Cuando el cliente programe entregas recurrentes válidas, el sistema deberá crear una `FixedRoute` con una parada del cliente, su vehículo y conductor, días, hora y vigencia.
- **T4.1-R3** (No deseado) Si el cliente no tiene una solicitud sin recogida `PROGRAMADA` o `CERRADA` con contrato vigente en la fecha pedida, entonces el sistema deberá responder 409.
- **T4.1-R4** (No deseado) Si se pide un residuo que no está en esa solicitud, entonces el sistema deberá responder 400.
- **T4.1-R5** (Evento) Cuando se programe una entrega del cliente, el sistema deberá enviar un correo al equipo comercial.
- **T4.1-R6** (Ubicuo) El cliente deberá poder pausar y terminar su ruta fija.
- **T4.1-R7** (Ubicuo) Las entregas adicionales y de ruta fija no deberán cambiar el estado de la solicitud de referencia.

### T4.2. Portal

- **T4.2-R1** (Ubicuo) "Mis servicios" deberá tener "Programar entrega" y "Programar entregas recurrentes".
- **T4.2-R2** (Ubicuo) Los formularios solo deberán ofrecer vehículos y conductores activos del cliente y residuos permitidos, con cantidad y unidad.

---

## Fase 5 — Báscula

### T5.1. Registrar llegada

- **T5.1-R1** (Estado) Mientras un vehículo de cliente tenga servicios de hoy o atrasados sin llegar, la consulta de placa deberá mostrar "Registrar llegada" con número de manifiesto opcional.
- **T5.1-R2** (Evento) Cuando se registre la llegada, el sistema deberá pasar esos servicios a `PENDIENTE_INGRESO`, registrar la recolección con las cantidades y unidades declaradas y el manifiesto si se digitó, y abrir el viaje.
- **T5.1-R3** (Ubicuo) El registro de llegada no deberá exigir estado `RECOLECTANDO`, fotos ni conductor del portal.
- **T5.1-R4** (No deseado) Si el vehículo del cliente no tiene servicios de hoy o atrasados, entonces la consulta de placa deberá indicar que no hay entrega programada.
- **T5.1-R5** (Ubicuo) Desde ahí el pesaje deberá seguir el flujo existente (lleno, descarga, salida o tara, tiquete y cierre automático).
- **T5.1-R6** (Ubicuo) No se deberá enviar el aviso "Recolección realizada" para estos servicios.

### T5.2. Atrasos

- **T5.2-R1** (Estado) Mientras una entrega del cliente esté atrasada, la insignia y la línea de tiempo del portal deberán decir "Entrega pendiente".

---

## Fase 6 — Verificación

### T6.1. Verificación automática

- **T6.1-R1** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados deberán terminar sin errores.
- **T6.1-R2** (Ubicuo) Solo se deberán actualizar las pruebas existentes que se rompan; no se escriben pruebas nuevas.

### T6.2. Revisión manual

- **T6.2-R1** (Ubicuo) El usuario deberá validar los criterios de aceptación 1–9 de la spec.
