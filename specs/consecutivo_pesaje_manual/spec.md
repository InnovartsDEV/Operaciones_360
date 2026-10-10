# Consecutivo de pesajes manuales en el reporte de báscula

## Historia de usuario

Durante la recolección el conductor registra a mano la cantidad descargada de cada residuo (`ScheduledServiceDischarge`), sin pasar por la báscula de planta. Esos pesos manuales no tienen ningún identificador legible: no se pueden referenciar ni cruzar con el reporte. Se necesita un **consecutivo** que numere cada pesaje manual y que quede visible en el reporte Excel de la báscula.

## Contexto técnico (estado actual)

- `ScheduledServiceDischarge` (`scheduled_service_discharges`): `scheduledServiceResultId`, `wasteTypeId`, `quantity`, `measurementUnitId`, `createdAt`. No tiene `organizationId` ni número visible. Es el pesaje manual del conductor: una fila por residuo descargado de un servicio.
- `prisma-scheduled-service-result.repository.ts` (`recordResult`/upsert de resultado) hace `deleteMany` + `createMany` de las descargas en cada registro y reaplica la unidad previa por `wasteTypeId` (`previousUnits`). Un re-registro hoy cambia los IDs de las descargas.
- Consecutivos existentes: `DisposalTrip.ticketNumber` con `DisposalTripTicketCounter` (por organización, `upsert` + `increment` dentro de la transacción, `nextTicketNumber` en `prisma-disposal-trip.repository.ts`). Es el modelo a seguir; **no** se reutiliza ni se modifica (numera tiquetes de viaje, no pesajes manuales).
- Reporte Excel: `DisposalTripExportService.buildRows` arma una fila por `DisposalTripEntry` (clave natural `scheduledServiceId` + `wasteTypeId`, igual que la descarga). `DisposalTripExportRow` y el adaptador `exceljs` definen 18 columnas, hoja `Pesaje` (spec `exportar_pesaje_xlsx`).
- Una entry sin descarga manual existe cuando el servicio no registró descargas; ahí no hay pesaje manual.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Qué es pesaje manual | Cada descarga que el conductor registra en la recolección (`ScheduledServiceDischarge`) |
| Qué numera | Un número por pesaje manual, contador propio, independiente de `ticketNumber` |
| Reporte | Columna nueva `consecutivo_manual` en la hoja `Pesaje` del Excel de báscula |

## Decisiones adicionales (a validar si no convienen)

- **Contador**: por organización, secuencia 1, 2, 3… sin reinicio por año/mes, tabla nueva `ScheduledServiceDischargeCounter` (`organizationId` PK, `lastNumber`), mismo patrón que `DisposalTripTicketCounter`.
- **Columna**: `ScheduledServiceDischarge.consecutive Int` más `organizationId`, con `@@unique([organizationId, consecutive])`. Nombre de campo y de tabla definitivos se fijan en el plan.
- **Asignación**: al crear la descarga, dentro de la misma transacción del registro de recolección; si la transacción falla, el número no se consume.
- **Estabilidad en re-registro**: si el conductor/administración vuelve a registrar el resultado y el residuo ya tenía descarga, **conserva su consecutivo** (se reaplica por `wasteTypeId`, igual que `previousUnits`). Un residuo nuevo recibe número nuevo. Un residuo que se quita deja un hueco; los números no se reutilizan.
- **Backfill**: las descargas ya existentes se numeran en la migración por organización, ordenadas por `createdAt` y luego `id`, y el contador queda en el máximo asignado. Confirmado por el usuario: se mantiene la numeración histórica continua (sin reiniciar en 1).
- **Posición de la columna**: al final (después de `observaciones`) para no alterar el orden de las 18 existentes. Pasa a 19 columnas.
- **Formato en el Excel**: celda numérica entera sin separador de miles (`0`); vacía si la entry no tiene descarga manual asociada.
- **Cruce entry ↔ descarga**: por `scheduledServiceId` + `wasteTypeId`, consultado en lote para las entries del rango (sin N+1).
- **Visibilidad fuera del Excel**: el número se expone en la lectura de la descarga (contrato compartido) para poder mostrarlo después, pero no se agrega UI nueva en esta entrega.

## Alcance funcional

### 1. Persistencia (API)
- Migración Prisma: contador por organización, columnas `organizationId` y `consecutive` en `ScheduledServiceDischarge`, unicidad y backfill de las descargas existentes.
- Asignación del consecutivo en la escritura de descargas del repositorio de resultados, conservando el número previo por `wasteTypeId`.
- Entidad/puertos/mappers de resultado y servicio programado exponen `consecutive` en cada descarga.

### 2. Contrato compartido
- Entidad de descarga en `@repo/shared` incluye `consecutive: number`; reconstruir `packages/shared`.

### 3. Reporte Excel
- Puerto de repositorio de viajes: consulta en lote de consecutivos por par (`scheduledServiceId`, `wasteTypeId`) de las entries del rango.
- `DisposalTripExportRow` + `buildRows`: campo `consecutivo_manual` (número o vacío).
- Adaptador `exceljs`: columna 19 `consecutivo_manual`, ancho razonable, incluida en el autofiltro.

## Fuera de alcance
- Cambiar `ticketNumber`, `DisposalTripTicketCounter`, el tiquete PDF o el flujo de pesaje de báscula (entrada/salida).
- Introducir un concepto de "pesaje manual" para lecturas de báscula tecleadas a mano en planta (esas se mantienen sin marca).
- UI nueva para ver/buscar por consecutivo en portal del conductor o administración.
- Edición manual del consecutivo, reinicios periódicos o prefijos/formato con ceros.
- Tocar la subida de evidencias ni el modelo de fotos de `specs/evidencias_recoleccion/` ni archivos de otros agentes en paralelo (`servicios_atrasados`, `route-schedule.tsx`, `schedule-labels.ts`).

## Criterios de aceptación
1. Toda descarga nueva registrada en una recolección recibe un consecutivo entero, único dentro de la organización y creciente.
2. Dos registros concurrentes no obtienen el mismo número.
3. Re-registrar el resultado de un servicio no cambia el consecutivo de los residuos que ya tenían descarga; un residuo agregado recibe un número nuevo.
4. Si el registro de la recolección falla, no se consume número del contador.
5. Las descargas existentes antes de la migración quedan numeradas por organización y por orden de creación.
6. El Excel de báscula tiene 19 columnas; la última es `consecutivo_manual`, con el número de la descarga correspondiente a cada fila (residuo + servicio).
7. En filas cuya entry no tiene descarga manual, `consecutivo_manual` sale vacío.
8. Las 18 columnas originales conservan nombre, orden y formato.
9. Organizaciones distintas llevan contadores independientes.

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/schema.prisma` y nueva migración (contador, columnas, backfill)
- `apps/api/src/modules/route-scheduling/fixed-routes/infrastructure/persistence/prisma-scheduled-service-result.repository.ts` y `prisma-scheduled-service.repository.ts` (mappers)
- `apps/api/src/modules/route-scheduling/fixed-routes/domain/` (entidad de resultado y puertos, tipo de descarga)
- `packages/shared/src/entities/` (entidad de descarga/resultado)
- `apps/api/src/modules/route-scheduling/disposal-trips/` (puerto y repositorio de viajes, `disposal-trip-export.service.ts`, `DisposalTripExportRow`, adaptador xlsx)

## Riesgos de coordinación
- Revisado contra `specs/evidencias_recoleccion/` (fotos múltiples): no hay choque lógico, pero ambos editan los mismos archivos de la capa de resultado: `schema.prisma` (modelo `ScheduledServiceResult`/`ScheduledServiceDischarge`), `prisma-scheduled-service-result.repository.ts` (misma función de upsert: ellos el bloque `evidence`/fotos, este spec el bloque de descargas), `prisma-scheduled-service.repository.ts`, los dos puertos y `scheduled-service-result.entity.ts`.
- Contratos compartidos separados: este spec toca `entities/fixed-route.ts` (descarga); el otro `entities/driver-portal.ts` (`hasPhoto` → `photos`).
- Migraciones independientes (timestamps distintos, tablas/columnas distintas); ninguna depende de la otra.
- Regla: no ejecutar T1.1/T1.2 en paralelo con las tareas 1.1/1.2 del otro spec. Orden sugerido: terminar el de evidencias y luego este, o al revés; nunca simultáneo. Antes de empezar, releer los archivos compartidos para trabajar sobre su estado actual y no pisar cambios ajenos.

## Pruebas esperadas
- Unitarias del repositorio de resultados (asignación, conservación por residuo, número nuevo para residuo agregado, transacción fallida) y del servicio de exportación (columna presente, vacía sin descarga, cruce en lote, aislamiento por organización).
- Prueba del adaptador (19 encabezados en orden, columna numérica).
- Verificación de la migración/backfill con datos de prueba.
- `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint`.
- Revisión manual del usuario abriendo el Excel.
