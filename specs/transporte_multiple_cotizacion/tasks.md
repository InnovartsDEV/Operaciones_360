# Requisitos EARS por tarea — Varios transportes en la misma solicitud y cotización (Fase 1)

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Requisitos transversales

- **TX-R1** (Estado) Mientras una solicitud no tenga líneas de transporte, el sistema deberá crear, calcular, mostrar, cotizar, aceptar y programar exactamente como antes de esta spec.
- **TX-R2** (Ubicuo) El sistema deberá conservar los campos de transporte y recogida de la cabecera con el mismo significado para todos sus lectores actuales.
- **TX-R3** (Ubicuo) El sistema no deberá modificar programación, báscula, avance, cierre automático, asistente IA, exportación ni liquidación.
- **TX-R4** (Ubicuo) Toda búsqueda de tarifas de vehículo que no indique modalidad deberá devolver solo tarifas `INDIVIDUAL`.
- **TX-R5** (Estado) Mientras la solicitud tenga una sola línea `INDIVIDUAL`, el wizard deberá enviarla en el formato actual, sin `transportLines`.

---

## Fase 1 — Datos y contratos compartidos

### T1. Schema Prisma + migración

- **T1-R1** (Ubicuo) La base de datos deberá tener el enum `ModalidadTransporte` con `RUTA` e `INDIVIDUAL`.
- **T1-R2** (Ubicuo) `tarifa_vehiculo` deberá tener `modalidad` no nula con default `INDIVIDUAL`, de modo que las filas existentes queden `INDIVIDUAL`.
- **T1-R3** (No deseado) Si se intenta guardar una segunda tarifa no eliminada con la misma organización, tipo de vehículo y modalidad, entonces la base de datos deberá rechazarla.
- **T1-R4** (Ubicuo) La base de datos deberá tener `waste_request_transport` con solicitud, posición, modalidad, tipo de vehículo, configuración de ejes, tarifa, valor de lista, valor unitario, viajes manuales, viajes, paradas, valor y marca de principal.
- **T1-R5** (Ubicuo) La base de datos deberá tener `waste_request_transport_point` con línea, posición, dirección, departamento, ciudad, latitud y longitud; al borrar la línea se borran sus puntos.
- **T1-R6** (Ubicuo) `waste_request_items` deberá tener `transport_point_id` nullable; si se borra el punto, quedará nulo.
- **T1-R7** (Ubicuo) `cliente_tarifa_version` deberá tener `modalidad` nullable.
- **T1-R8** (Ubicuo) La migración no deberá borrar ni cambiar el tipo de ninguna columna existente.

### T2. Shared: tipos, schemas y cálculo

- **T2-R1** (Ubicuo) `@repo/shared` deberá exportar `ModalidadTransporte`, sus etiquetas ("En ruta", "Individual") y los tipos de línea y punto.
- **T2-R2** (Ubicuo) Los schemas de creación (interno y portal) y edición deberán aceptar `transportLines` opcional: líneas con modalidad, tipo de vehículo, configuración de ejes, tarifa, viajes manuales opcionales y puntos, cada punto con dirección y sus ítems.
- **T2-R3** (Estado) Mientras lleguen `transportLines`, las reglas de cabecera (`pickupAddress`, `vehicleTypeId`, configuración de ejes) no deberán exigirse en el cuerpo.
- **T2-R4** (Ubicuo) `@repo/shared` deberá exportar el schema de reemplazo de líneas para la cotización, con valor negociado opcional por línea.
- **T2-R5** (Ubicuo) La entidad de solicitud y `QuoteBreakdown` deberán exponer `transportLines` opcional.
- **T2-R6** (Opcional) Donde se cree o edite una tarifa de vehículo sin modalidad, el schema deberá asumir `INDIVIDUAL`.
- **T2-R7** (Ubicuo) `@repo/shared` deberá exportar una función pura que calcule viajes, paradas, valores, línea principal y total de transporte, usada por api y web.

---

## Fase 2 — Tarifas con modalidad

### T3. API de tarifas de vehículo

- **T3-R1** (Evento) Cuando se cree o edite una tarifa de vehículo, el sistema deberá guardar su modalidad.
- **T3-R2** (No deseado) Si ya existe una tarifa no eliminada del mismo tipo de vehículo y modalidad, entonces el sistema deberá responder 409 con mensaje en español.
- **T3-R3** (Opcional) Donde la consulta de tarifas seleccionables indique modalidad, el sistema deberá filtrar por ella; si no, por `INDIVIDUAL`.
- **T3-R4** (Ubicuo) El precheck y el catálogo de cotización deberán devolver las tarifas seleccionables de ambas modalidades, con su modalidad.

### T4. Pantalla de tarifas

- **T4-R1** (Ubicuo) El formulario de tarifa de vehículo deberá permitir elegir la modalidad, con `Individual` por defecto, y rotular el valor como "Valor por parada" cuando sea `En ruta`.
- **T4-R2** (Ubicuo) La tabla de tarifas de vehículo deberá mostrar la modalidad y permitir filtrar por ella.

---

## Fase 3 — Líneas en la solicitud (API)

### T5. Dominio de líneas

- **T5-R1** (Ubicuo) La función de dominio deberá calcular los viajes de cada línea como `ceil(kg de sus puntos / pesoMaximoKg)` de su configuración de ejes, salvo viajes manuales.
- **T5-R2** (Ubicuo) La función deberá calcular el valor de una línea individual como viajes × valor unitario, y el de una línea en ruta como (puntos × viajes) × valor por parada, redondeados como hoy.
- **T5-R3** (Ubicuo) La función deberá marcar como principal la primera línea `INDIVIDUAL` por posición o, si no hay, la primera `RUTA`.
- **T5-R4** (Ubicuo) La función deberá devolver los valores de cabecera: datos de transporte de la línea principal, dirección de su primer punto y `transportValue` = suma de todas las líneas.
- **T5-R5** (No deseado) Si una línea individual no tiene exactamente un punto o una línea en ruta tiene menos de dos, entonces la función deberá devolver un error de validación.
- **T5-R6** (No deseado) Si un ítem no queda en ningún punto, queda en dos, o un punto queda sin ítems, entonces la función deberá devolver un error de validación.

### T6. Repositorio y entidad

- **T6-R1** (Ubicuo) La solicitud leída deberá incluir sus líneas ordenadas por posición, con puntos ordenados y los ids de ítems de cada punto (lista vacía si no tiene).
- **T6-R2** (Evento) Cuando se guarden líneas, el sistema deberá guardar líneas, puntos, asignación de ítems, cabecera y `tariffValue` en una sola transacción.

### T7. Creación y edición con líneas

- **T7-R1** (Evento) Cuando se cree o edite una solicitud con `transportLines` válidas (interno o portal), el sistema deberá guardar las líneas y derivar la cabecera.
- **T7-R2** (No deseado) Si una tarifa no es seleccionable para el cliente o no corresponde a la modalidad o tipo de vehículo de la línea, o la configuración de ejes no es activa de ese tipo, entonces el sistema deberá responder 400 indicando la línea.
- **T7-R3** (Estado) Mientras no lleguen `transportLines`, la creación y edición deberán funcionar como hoy.

### T8. Endpoint `PUT :id/transport-lines`

- **T8-R1** (Evento) Cuando un usuario con `wasteRequest:update` envíe líneas válidas para una solicitud en `PENDIENTE_COTIZACION` con transporte, el sistema deberá reemplazar líneas, puntos, asignación y valores negociados, y devolver la solicitud actualizada.
- **T8-R2** (No deseado) Si la solicitud no está en `PENDIENTE_COTIZACION` o no requiere transporte, entonces el sistema deberá responder 409.
- **T8-R3** (Evento) Cuando se reemplacen las líneas, el sistema deberá registrar una entrada en la auditoría.

### T9. Cotización con líneas

- **T9-R1** (Estado) Mientras la solicitud tenga líneas, la cotización deberá ignorar `vehicleTariffValue` del cuerpo y usar los valores de las líneas.
- **T9-R2** (Evento) Cuando se refresquen las tarifas de una solicitud con líneas, el sistema deberá refrescar cada línea con la tarifa vigente de su modalidad y tipo.
- **T9-R3** (No deseado) Si alguna línea no tiene tarifa disponible o valor > 0, entonces la vista previa y el envío deberán responder 422 `No se puede cotizar: …` nombrando la línea.

### T10. Aceptación con líneas

- **T10-R1** (Evento) Cuando el cliente acepte una cotización con líneas, el sistema deberá registrar o actualizar un `ClienteTarifaVehiculo` por línea con su valor negociado.
- **T10-R2** (Evento) Cuando se registre la generación de tarifas de una cotización con líneas, el sistema deberá crear una versión de vehículo por línea con su modalidad y los valores de la cotización firmada.
- **T10-R3** (No deseado) Si falla el registro por línea, entonces el sistema deberá dejar la aceptación en pie y registrar el error en log, como hoy.

---

## Fase 4 — Documentos y vistas

### T11. Desglose, PDF y correo

- **T11-R1** (Estado) Mientras la solicitud tenga líneas, el desglose deberá incluir una entrada por línea con modalidad, tipo de vehículo, puntos, viajes, paradas, valor de lista, valor unitario, negociado y subtotal.
- **T11-R2** (Estado) Mientras la solicitud tenga líneas, el payload de `COTIZACION_PAB` deberá llevar una fila por línea: "Transporte individual – <tipo>" con unidad "Viaje", o "Transporte en ruta – <tipo>" con unidad "Parada".
- **T11-R3** (Estado) Mientras la solicitud tenga líneas, el correo de cotización deberá mostrar una fila por línea.

### T12. Wizard (interno y portal) y edición

- **T12-R1** (Ubicuo) El paso de residuos y transporte deberá permitir agregar y quitar líneas de transporte, y elegir en cada una modalidad, tipo de vehículo, configuración de ejes y tarifa de esa modalidad.
- **T12-R2** (Ubicuo) Cada línea deberá permitir registrar sus puntos (uno en individual, dos o más en ruta) con dirección y mapa, y asignar cada residuo a un punto.
- **T12-R3** (Ubicuo) El wizard deberá mostrar por línea los viajes, las paradas y el valor estimado cuando se muestran precios hoy.
- **T12-R4** (No deseado) Si hay residuos sin punto, puntos sin residuos o líneas sin tarifa, entonces el wizard deberá impedir avanzar y mostrar el motivo.
- **T12-R5** (Estado) Mientras haya una sola línea individual, el wizard deberá verse y enviarse como hoy.

### T13. Pantalla de cotización

- **T13-R1** (Ubicuo) La pantalla de cotización deberá mostrar las líneas de la solicitud (o el transporte de cabecera como primera línea) y permitir agregar, quitar y editar líneas, puntos y asignación de residuos.
- **T13-R2** (Ubicuo) Cada línea deberá permitir viajes manuales y valor negociado.
- **T13-R3** (No deseado) Si hay residuos sin punto, puntos sin residuos o líneas sin tarifa, entonces la pantalla deberá deshabilitar "Previsualizar" y mostrar el motivo.
- **T13-R4** (Estado) Mientras el comercial no agregue líneas a una solicitud sin líneas, la pantalla deberá funcionar como hoy, sin llamar al endpoint de líneas.

### T14. Portal y detalle

- **T14-R1** (Estado) Mientras la solicitud tenga líneas, el portal deberá mostrar cada transporte con sus puntos y su fila de cotización.
- **T14-R2** (Estado) Mientras la solicitud tenga líneas, el detalle interno deberá mostrar cada transporte con sus puntos y residuos por punto.
- **T14-R3** (Estado) Mientras la solicitud tenga más de una línea, el detalle interno deberá mostrar el aviso "Esta solicitud tiene N transportes; solo el principal se programa automáticamente".

---

## Fase 5 — Verificación

### T15. Verificación final

- **T15-R1** (Ubicuo) shared, api y web deberán compilar sin errores de tipos.
- **T15-R2** (Ubicuo) La suite jest existente de api deberá pasar.
- **T15-R3** (Ubicuo) La revisión manual deberá cubrir: solicitud con un solo transporte individual de punta a punta, individual + ruta de 3 puntos, dos individuales de distinto tipo, creación desde portal e interno, cotización, PDF, correo, portal, aceptación, historial de tarifas y programación de la línea principal.
