# Requisitos EARS por tarea — Tiquete de pesaje en PDF

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Modelo y consecutivo

### T1.1. Campo y contador

- **T1.1-R1** (Ubicuo) `DisposalTrip` deberá tener un campo opcional `ticketNumber` entero, único por `organizationId`.
- **T1.1-R2** (Ubicuo) Deberá existir un contador de tiquetes por organización persistido en BD.
- **T1.1-R3** (Ubicuo) La migración deberá conservar los viajes existentes con `ticketNumber` nulo.
- **T1.1-R4** (Ubicuo) El esquema `DisposalTrip` de `@repo/shared` deberá exponer `ticketNumber` como entero o `null`.

### T1.2. Asignación en la entrada

- **T1.2-R1** (Evento) Cuando se registre la entrada de un viaje, el sistema deberá asignarle el siguiente número del contador de su organización dentro de la misma transacción.
- **T1.2-R2** (No deseado) Si dos entradas de la misma organización se registran de forma concurrente, entonces el sistema deberá asignarles números distintos y consecutivos.
- **T1.2-R3** (Ubicuo) Organizaciones distintas deberán tener contadores independientes.
- **T1.2-R4** (No deseado) Si el registro de entrada falla y se revierte, entonces el sistema no deberá consumir el número.
- **T1.2-R5** (Ubicuo) El registro de salida no deberá cambiar el `ticketNumber` del viaje.

---

## Fase 2 — Generación del PDF (API)

### T2.1. Armado de datos

- **T2.1-R1** (Ubicuo) El servicio deberá reunir Tiquete No., cliente, NIT, generador, placa, fechas y pesos de entrada y salida, peso neto, tipo de vehículo, capacidad, conductor, producto, origen, destino y observaciones.
- **T2.1-R2** (Ubicuo) En viajes con varios servicios, cliente, generador, producto, origen y destino deberán ser la lista de valores distintos.
- **T2.1-R3** (Estado) Mientras el conductor no exista, el sistema deberá mostrar "SIN NOMBRE"; para cualquier otro dato ausente deberá mostrar "—".
- **T2.1-R4** (Ubicuo) Los pesos deberán formatearse con separador de miles `es-CO` y la unidad kg; las fechas, en zona horaria de Colombia.
- **T2.1-R5** (Estado) Mientras el viaje no tenga `ticketNumber`, el sistema deberá asignarle el siguiente consecutivo al pedir el tiquete y conservarlo en pedidos posteriores.
- **T2.1-R6** (Ubicuo) Los datos de otra organización no deberán ser accesibles: un viaje ajeno deberá tratarse como inexistente.

### T2.2. Renderizado

- **T2.2-R1** (Ubicuo) El adaptador deberá producir un PDF válido y no vacío a partir de los datos del tiquete.
- **T2.2-R2** (Ubicuo) El PDF deberá incluir el logo y los datos fijos de Bioger (razón social, NIT, dirección, teléfono) tomados de configuración.
- **T2.2-R3** (Ubicuo) El PDF no deberá incluir QR ni el texto de autenticidad por QR.
- **T2.2-R4** (Ubicuo) El ancho del papel deberá definirse en una única constante, con valor inicial de 80 mm y alto variable según el contenido.
- **T2.2-R5** (Ubicuo) El dominio y la capa de aplicación no deberán importar la librería de PDF; solo el adaptador de infraestructura.
- **T2.2-R6** (Estado) Mientras el stage sea `entry`, el sistema deberá mostrar Fecha Peso 2, Peso 2 y Peso neto como "—".

### T2.3. Endpoint

- **T2.3-R1** (Evento) Cuando un usuario con `weighing:read` pida `GET /api/weighing/trips/:id/ticket?stage=...` de un viaje válido, el sistema deberá responder `application/pdf` con `Content-Disposition: inline` y nombre `tiquete-<n>.pdf`.
- **T2.3-R2** (Ubicuo) La respuesta no deberá envolverse en `ApiResponseDto`.
- **T2.3-R3** (No deseado) Si `stage=exit` y el viaje no está `FINALIZADO`, o `stage=entry` y no tiene entrada registrada, entonces el sistema deberá responder 409 con un mensaje claro.
- **T2.3-R4** (No deseado) Si el viaje no existe o pertenece a otra organización, entonces el sistema deberá responder 404.
- **T2.3-R5** (No deseado) Si el usuario no tiene `weighing:read`, entonces el sistema deberá responder 403.
- **T2.3-R6** (No deseado) Si `stage` falta o no es `entry` ni `exit`, entonces el sistema deberá responder 400.

---

## Fase 3 — Web

### T3.1. Descarga y apertura

- **T3.1-R1** (Ubicuo) La web deberá pedir el PDF con la sesión por cookie y tratarlo como `Blob`, sin pasar por el parseo JSON de `apiClient`.
- **T3.1-R2** (Evento) Cuando el PDF se reciba, el sistema deberá abrirlo en una pestaña nueva.
- **T3.1-R3** (No deseado) Si el navegador bloquea la apertura, entonces el sistema deberá ofrecer la acción "Abrir tiquete" en el aviso.
- **T3.1-R4** (Ubicuo) Las URLs de `Blob` deberán liberarse cuando ya no se necesiten.

### T3.2. Apertura tras el registro

- **T3.2-R1** (Evento) Cuando `registerEntry` tenga éxito, el sistema deberá abrir el tiquete de entrada.
- **T3.2-R2** (Evento) Cuando `registerExit` tenga éxito, el sistema deberá abrir el tiquete de salida.
- **T3.2-R3** (Ubicuo) El `toast` de éxito y el cierre del formulario existentes deberán conservarse.
- **T3.2-R4** (No deseado) Si la generación del PDF falla, entonces el sistema deberá mantener el pesaje registrado y mostrar un error con la acción "Reintentar tiquete".

### T3.3. Reimpresión en el detalle

- **T3.3-R1** (Estado) Mientras el viaje tenga entrada registrada y el usuario tenga `can('weighing', 'read')`, el detalle deberá mostrar "Regenerar tiquete de entrada".
- **T3.3-R2** (Estado) Mientras el viaje esté `FINALIZADO` y el usuario tenga `can('weighing', 'read')`, el detalle deberá mostrar "Regenerar tiquete de salida".
- **T3.3-R3** (Ubicuo) Los botones deberán tener texto visible y ser operables con teclado.
- **T3.3-R4** (Evento) Cuando el usuario pulse un botón de reimpresión, el sistema deberá abrir el tiquete con el mismo número que ya tiene el viaje.

---

## Fase 4 — Verificación

### T4.1. Pruebas, tipos y lint

- **T4.1-R1** (Ubicuo) Deberán existir pruebas unitarias del armado de datos, del formato, de los multivalores y de la asignación del consecutivo.
- **T4.1-R2** (Ubicuo) Deberá existir una prueba del adaptador PDF que verifique que devuelve un PDF válido no vacío.
- **T4.1-R3** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint` deberán pasar sin errores nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario revise el flujo completo y la impresión real, los criterios de aceptación 1 a 10 del spec deberán cumplirse.
