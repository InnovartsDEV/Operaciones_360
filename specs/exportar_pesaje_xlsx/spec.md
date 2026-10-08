# Exportar pesaje a Excel (.xlsx)

## Historia de usuario

Hoy el operador solo ve los viajes de pesaje en pantalla y no puede llevarse un consolidado. Se necesita un botón en la vista de pesaje que genere un archivo `.xlsx` con los viajes finalizados de un rango de fechas, una fila por cada registro de disposición (cliente / generador / residuo), con las columnas del formato de reporte de Bioger.

## Contexto técnico (estado actual)

- `apps/api/src/modules/route-scheduling/disposal-trips/` (hexagonal) implementa el pesaje. `WeighingController` (`@RequireActiveOrg()`, `@Controller('weighing')`) expone `GET trips`, `GET trips/:id/detail`, `GET trips/:id/ticket` (PDF, `@SkipApiResponse` + `StreamableFile` + `contentDisposition`), `POST scales/:id/read`, `POST trips/:id/entry`, `POST trips/:id/exit`. El endpoint del tiquete es el modelo a seguir para devolver un archivo.
- `DisposalTrip` guarda `plate`, `driverId`, `serviceDate`, `entryWeight/entryAt`, `exitWeight/exitAt`, `netWeight`, `observations`, `status` (`PENDIENTE_INGRESO | EN_PLANTA | FINALIZADO`). Cada `DisposalTripEntry` guarda `clientId`, `generatorName`, `generatorDocument`, `wasteTypeId`, `originId`, `treatmentId`, `disposalSiteId`, `manifestNumber`.
- `toDisposalTripView` y `DisposalTripTicketService` ya resuelven nombres de cliente, conductor, tipo de vehículo, residuo (`Parameter`), origen (`Parameter` de tipo `ORIGEN_RESIDUO`) y tratamiento; se reutiliza esa lógica de resolución.
- `disposalTripListQuerySchema` (`packages/shared/src/schemas/disposal-trip.ts`) filtra la lista por `status`, `plate` y `date` (un solo día); no hay rango.
- Web: `WeighingTab.tsx` contiene filtros (estado, fecha), la tabla y `canPrintTicket = can('weighing', 'read')`. `apiClient` es JSON-only; el PDF se pide como `Blob` con `credentials: 'include'` desde `apps/web/src/lib/weighing.ts`.
- `exceljs` no está instalado en el monorepo.
- Las respuestas de la API pasan por `ResponseInterceptor`; los archivos usan `@SkipApiResponse`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Granularidad | **Una fila por `DisposalTripEntry`**; los datos del viaje (fechas, placa, pesos, observaciones) se repiten en cada fila del mismo viaje |
| Alcance | Diálogo con rango **desde / hasta** sobre `serviceDate`; solo viajes **`FINALIZADO`** |
| Generación | **Backend** con `exceljs`, endpoint de descarga con `@SkipApiResponse` |
| `corriente` | Es el **origen del residuo** (`originId` → `Parameter` de `ORIGEN_RESIDUO`) |
| Permiso | `weighing:read`; no se crea permiso nuevo |

## Mapeo de columnas

Orden y nombres exactos de encabezado (fila 1):

| Columna | Fuente |
|---|---|
| `id_registro` | `DisposalTripEntry.id` |
| `fecha_entrada` | `entryAt` (fecha, `dd/mm/aaaa`, zona Colombia) |
| `hora_entrada` | `entryAt` (hora, `hh:mm:ss`, 24 h, zona Colombia) |
| `fecha_salida` | `exitAt` (fecha) |
| `hora_salida` | `exitAt` (hora) |
| `placa` | `DisposalTrip.plate` |
| `tipo_vehiculo` | nombre del parámetro de tipo de vehículo del vehículo |
| `conductor` | nombre del conductor del viaje |
| `cliente` | nombre del cliente de la entry |
| `generador` | `generatorName` |
| `residuo` | nombre del `Parameter` de `wasteTypeId` |
| `corriente` | nombre del `Parameter` de `originId` |
| `Manifiesto` | `manifestNumber` (nótese la M mayúscula del formato) |
| `tratamiento` | nombre del tratamiento de `treatmentId` |
| `peso_entrada` | `entryWeight` (número) |
| `peso_salida` | `exitWeight` (número) |
| `peso_neto` | `netWeight` (número) |
| `observaciones` | `DisposalTrip.observations` |

## Decisiones adicionales (a validar si no convienen)

- **Pesos**: celdas numéricas (no texto) en kg con formato `#,##0.00`, para que Excel pueda sumar; sin unidad en la celda.
- **Fechas/horas**: texto `dd/mm/aaaa` y `hh:mm:ss` (24 h) en zona horaria de Colombia, en columnas separadas como pide el formato.
- **Valores ausentes**: celda vacía (no "—"); conductor ausente también vacío.
- **Peso del viaje repetido**: `peso_entrada/salida/neto` se repiten en cada fila del mismo viaje; el total sumado por columna no equivale al peso real. Se avisa en la nota del diálogo.
- **Orden**: por `serviceDate` ascendente, luego `exitAt`, luego `tripNumber`, luego orden de creación de la entry.
- **Hoja**: una sola hoja llamada `Pesaje`, encabezado en negrita, fila congelada, autofiltro y anchos de columna razonables.
- **Nombre de archivo**: `pesaje_<desde>_<hasta>.xlsx`.
- **Rango**: `desde` y `hasta` obligatorios, `desde <= hasta`, máximo 366 días; se rechaza con 400 si no se cumple.
- **Rango vacío**: si no hay viajes finalizados, el endpoint responde 200 con un archivo solo con encabezados (la web avisa con un toast informativo).
- **Sin auditoría**: la exportación no escribe en `AuditLog`.
- **Multi-organización**: solo viajes de `activeOrganizationId`.

## Alcance funcional

### 1. Esquema compartido
- `disposalTripExportQuerySchema` en `@repo/shared`: `from` y `to` (`AAAA-MM-DD`), con las validaciones de rango.

### 2. Generación del Excel (API)
- Endpoint `GET /api/weighing/trips/export?from=&to=` (`@MemberHasPermission({ weighing: ['read'] })`, `@SkipApiResponse`), que responde `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` con `Content-Disposition: attachment; filename="pesaje_<desde>_<hasta>.xlsx"` y `Cache-Control: no-store`. La ruta se declara antes de `trips/:id/...` para no chocar con parámetros.
- Un servicio de aplicación arma las filas (viajes `FINALIZADO` del rango con sus entries y nombres resueltos) y un puerto/adaptador de infraestructura renderiza el `.xlsx`; el dominio y la aplicación no importan `exceljs`.
- La consulta resuelve nombres en lote (sin N+1 por fila).

### 3. Web
- Botón "Exportar a Excel" en la cabecera de `WeighingTab`, visible solo con `can('weighing', 'read')`.
- Diálogo con selector de fecha "Desde" y "Hasta" (por defecto el día actual), botón "Descargar" con estado de carga y mensajes de error.
- La descarga usa `Blob` con `credentials: 'include'` y dispara el guardado con el nombre recibido; no pasa por el parseo JSON de `apiClient`.

### 4. Accesibilidad y responsive
- Diálogo operable con teclado, etiquetas visibles en los campos de fecha y botón con texto visible; en móvil el diálogo cabe sin scroll horizontal.

## Fuera de alcance
- Incluir viajes `PENDIENTE_INGRESO` o `EN_PLANTA`.
- Filtros extra (cliente, placa, residuo) en la exportación.
- Exportación a CSV/PDF u otros formatos.
- Envío por correo o programación periódica.
- Importación del mismo formato.
- Cambios al flujo de pesaje o a sus validaciones.

## Criterios de aceptación
1. Desde la vista de pesaje, con `weighing:read`, se abre un diálogo para elegir rango y se descarga `pesaje_<desde>_<hasta>.xlsx`.
2. El archivo tiene una hoja `Pesaje` con las 18 columnas, en el orden y con los nombres de la tabla de mapeo.
3. Un viaje finalizado con N entries produce N filas con los mismos datos de viaje y los datos propios de cada entry.
4. Solo aparecen viajes `FINALIZADO` con `serviceDate` dentro del rango (inclusive) y de la organización activa.
5. `corriente` muestra el origen del residuo; `tratamiento`, `residuo`, `cliente` y `tipo_vehiculo` muestran nombres, no IDs.
6. Los pesos son numéricos y sumables en Excel; fechas y horas salen en columnas separadas en hora de Colombia.
7. Rango inválido (falta un extremo, `desde > hasta`, más de 366 días) devuelve 400; sin permiso `weighing:read` devuelve 403.
8. Con rango sin viajes se descarga un archivo con solo encabezados y la web muestra un aviso.
9. El botón no aparece para usuarios sin `weighing:read`.

## Archivos impactados (referencia para implementación)
- `packages/shared/src/schemas/disposal-trip.ts` (esquema de consulta del export)
- `apps/api/package.json` (`exceljs`)
- `apps/api/src/modules/route-scheduling/disposal-trips/` (servicio de armado de filas, puerto y adaptador xlsx, endpoint y DTO en `weighing.controller.ts`, consulta del repositorio por rango, registro en `disposal-trips.module.ts`)
- `apps/web/src/lib/weighing.ts` (descarga del xlsx)
- `apps/web/src/components/WeighingTab.tsx` y un diálogo nuevo (p. ej. `components/forms/WeighingExportDialog.tsx`)

## Pruebas esperadas
- Pruebas unitarias del servicio (una fila por entry, mapeo y formato de columnas, orden, solo `FINALIZADO`, aislamiento por organización, rango vacío) y del adaptador (devuelve un `.xlsx` válido con los encabezados esperados).
- Prueba de validación del esquema de rango.
- `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint`.
- Revisión manual del usuario abriendo el archivo en Excel.
