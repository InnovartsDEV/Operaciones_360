# Requisitos EARS por tarea — Exportar pesaje a Excel

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Contrato compartido y dependencia

### T1.1. Esquema de rango y dependencia

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar `disposalTripExportQuerySchema` con `from` y `to` obligatorios en formato `AAAA-MM-DD`.
- **T1.1-R2** (No deseado) Si `from` es posterior a `to`, entonces el esquema deberá rechazar la consulta con un mensaje claro.
- **T1.1-R3** (No deseado) Si el rango supera 366 días, entonces el esquema deberá rechazar la consulta con un mensaje claro.
- **T1.1-R4** (Ubicuo) `exceljs` deberá estar declarado como dependencia de `apps/api`.

---

## Fase 2 — Generación del Excel (API)

### T2.1. Consulta y armado de filas

- **T2.1-R1** (Ubicuo) El servicio deberá producir una fila por cada `DisposalTripEntry` de los viajes incluidos.
- **T2.1-R2** (Ubicuo) El servicio solo deberá incluir viajes `FINALIZADO` de la organización activa cuyo `serviceDate` esté dentro del rango, inclusive en ambos extremos.
- **T2.1-R3** (Ubicuo) Las filas deberán ordenarse por `serviceDate`, `exitAt`, `tripNumber` y orden de creación de la entry, de forma ascendente.
- **T2.1-R4** (Ubicuo) Cada fila deberá contener `id_registro`, fecha y hora de entrada y salida, placa, tipo de vehículo, conductor, cliente, generador, residuo, corriente, manifiesto, tratamiento, pesos de entrada, salida y neto, y observaciones.
- **T2.1-R5** (Ubicuo) `corriente` deberá resolverse como el nombre del origen (`originId`), y cliente, residuo, tratamiento y tipo de vehículo como nombres, nunca como IDs.
- **T2.1-R6** (Ubicuo) Fechas y horas deberán formatearse en zona horaria de Colombia, `dd/mm/aaaa` y `hh:mm:ss` de 24 h.
- **T2.1-R7** (Estado) Mientras un dato no exista (conductor, cliente, manifiesto, observaciones), el sistema deberá dejar la celda vacía.
- **T2.1-R8** (Ubicuo) La resolución de nombres deberá hacerse en lote, sin una consulta por fila.
- **T2.1-R9** (Ubicuo) Los datos de otra organización no deberán aparecer en el resultado.

### T2.2. Renderizado del .xlsx

- **T2.2-R1** (Ubicuo) El adaptador deberá producir un `.xlsx` válido a partir de las filas, con una hoja llamada `Pesaje`.
- **T2.2-R2** (Ubicuo) La fila 1 deberá contener exactamente los encabezados `id_registro, fecha_entrada, hora_entrada, fecha_salida, hora_salida, placa, tipo_vehiculo, conductor, cliente, generador, residuo, corriente, Manifiesto, tratamiento, peso_entrada, peso_salida, peso_neto, observaciones`, en ese orden.
- **T2.2-R3** (Ubicuo) `peso_entrada`, `peso_salida` y `peso_neto` deberán ser celdas numéricas con formato `#,##0.00`.
- **T2.2-R4** (Ubicuo) El encabezado deberá estar en negrita, la fila 1 congelada y el autofiltro activo sobre todas las columnas.
- **T2.2-R5** (Estado) Mientras no haya filas, el adaptador deberá producir un archivo válido con solo los encabezados.
- **T2.2-R6** (Ubicuo) El dominio y la capa de aplicación no deberán importar `exceljs`; solo el adaptador de infraestructura.

### T2.3. Endpoint

- **T2.3-R1** (Evento) Cuando un usuario con `weighing:read` pida `GET /api/weighing/trips/export?from=&to=` con un rango válido, el sistema deberá responder el tipo `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` con `Content-Disposition: attachment` y nombre `pesaje_<desde>_<hasta>.xlsx`.
- **T2.3-R2** (Ubicuo) La respuesta deberá llevar `Cache-Control: no-store` y no envolverse en `ApiResponseDto`.
- **T2.3-R3** (No deseado) Si falta `from` o `to`, o el rango es inválido, entonces el sistema deberá responder 400 con un mensaje claro.
- **T2.3-R4** (No deseado) Si el usuario no tiene `weighing:read`, entonces el sistema deberá responder 403.
- **T2.3-R5** (Ubicuo) La ruta `trips/export` no deberá ser capturada por las rutas con parámetro `trips/:id/...`.

---

## Fase 3 — Web

### T3.1. Descarga del archivo

- **T3.1-R1** (Evento) Cuando se solicite la exportación, la utilidad deberá pedir el archivo con `credentials: 'include'` y recibirlo como `Blob`, sin pasar por el parseo JSON de `apiClient`.
- **T3.1-R2** (Evento) Cuando la respuesta sea exitosa, la utilidad deberá guardar el archivo con el nombre indicado en `Content-Disposition`.
- **T3.1-R3** (No deseado) Si la respuesta falla, entonces la utilidad deberá lanzar un error con el mensaje de la API cuando exista.

### T3.2. Diálogo y botón

- **T3.2-R1** (Estado) Mientras el usuario tenga `can('weighing', 'read')`, `WeighingTab` deberá mostrar el botón "Exportar a Excel".
- **T3.2-R2** (Estado) Mientras el usuario no tenga `can('weighing', 'read')`, el botón no deberá mostrarse.
- **T3.2-R3** (Evento) Cuando el usuario pulse el botón, el sistema deberá abrir un diálogo con los campos "Desde" y "Hasta", ambos con el día actual por defecto.
- **T3.2-R4** (No deseado) Si "Desde" es posterior a "Hasta" o el rango supera 366 días, entonces el diálogo deberá mostrar el error y deshabilitar "Descargar".
- **T3.2-R5** (Estado) Mientras la descarga esté en curso, el botón "Descargar" deberá mostrar estado de carga y estar deshabilitado.
- **T3.2-R6** (Evento) Cuando la descarga termine, el diálogo deberá cerrarse y mostrarse un `toast` de éxito; si el archivo no tiene filas, el `toast` deberá avisar que no hubo viajes finalizados en el rango.
- **T3.2-R7** (No deseado) Si la descarga falla, entonces el diálogo deberá permanecer abierto y mostrar el error.
- **T3.2-R8** (Ubicuo) El diálogo deberá advertir que los pesos del viaje se repiten en cada fila del mismo viaje.
- **T3.2-R9** (Ubicuo) Los campos deberán tener etiqueta visible, el botón texto visible, y todo deberá ser operable con teclado y caber en móvil sin scroll horizontal.
- **T3.2-R10** (Ubicuo) El diálogo deberá vivir en un componente propio para que escribir en él no re-renderice la tabla de `WeighingTab`.

---

## Fase 4 — Verificación

### T4.1. Pruebas, tipos y lint

- **T4.1-R1** (Ubicuo) Deberán existir pruebas unitarias del armado de filas (una por entry, mapeo, formato, orden, solo `FINALIZADO`, aislamiento por organización, rango vacío) y del esquema de rango.
- **T4.1-R2** (Ubicuo) Deberá existir una prueba del adaptador que verifique un `.xlsx` válido con los encabezados esperados y pesos numéricos.
- **T4.1-R3** (Ubicuo) `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint` deberán pasar sin errores nuevos.

### T4.2. Revisión manual

- **T4.2-R1** (Evento) Cuando el usuario abra el archivo descargado en Excel y revise el flujo completo, los criterios de aceptación 1 a 9 del spec deberán cumplirse.
