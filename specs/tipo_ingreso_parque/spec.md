# Tipo de ingreso al parque (fija, puntual, sin solicitud)

Cierra la RN-25 del documento de ingresos al parque: cada registro de báscula debe identificar bajo cuál de los tres tipos de ingreso se originó. El resto de las secciones 3.1, 3.2, 3.3 y de las reglas transversales RN-22 a RN-24 quedan como están (decisión del usuario).

## Historia de usuario

Como operador de báscula y como cliente que consulta su tiquete, quiero ver en cada pesaje si el ingreso fue de una **ruta fija**, una **recogida puntual** o **sin solicitud**, para tener trazabilidad del origen de cada ingreso.

## Contexto técnico (estado actual)

- El tipo no se guarda. Cada `DisposalTripEntry` apunta a su `ScheduledService` (`scheduledServiceId`), que tiene `sourceType` (`FIXED_ROUTE` | `AD_HOC`) e `isClientDelivery`. Ambos campos no cambian una vez creado el servicio.
- Las entregas con vehículo del cliente (`client-deliveries.service.ts`) se crean como `AD_HOC` con `isClientDelivery = true`, vengan de una solicitud sin transporte, de una programación recurrente o de una adicional del portal.
- Solo la consulta de placa muestra un origen: `originOf()` en `plate-lookup.service.ts:57` devuelve `PlateServiceOrigin = 'RUTA_FIJA' | 'PUNTUAL' | 'SOLICITUD'` para los servicios pendientes del viaje abierto, y `PlateLookupPanel.tsx` lo pinta con `ORIGIN_LABEL`. No contempla `isClientDelivery`.
- El historial de pesajes (`WeighingTab.tsx`: tabla, tarjetas y diálogo de detalle) usa `DisposalTripView` (`toViews`/`toDisposalTripView` en `disposal-trips.service.ts`), y el historial del vehículo en la consulta de placa usa `PlateHistoryItem`. Ninguno trae el tipo.
- El tiquete PDF se arma en `DisposalTripTicketService.buildData` (`TicketData`, `ticket-data.ts`) y lo pinta `pdfkit-ticket.renderer.ts` con `ticket-layout.config.ts`. El portal muestra el pesaje del QR en `routes/portal/pesajes.$tripId.tsx`, alimentado por `ClientTripSummaryService`.
- Ojo con el nombre: `originId` / "Origen" ya existe en la entrada y en el tiquete, y es otro concepto (catálogo de origen del residuo). El tipo nuevo se llama **tipo de ingreso**.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Clasificación | Por vehículo: `FIXED_ROUTE` → **Ruta fija**; `isClientDelivery` → **Sin solicitud** (aunque venga de una solicitud sin transporte); cualquier otro `AD_HOC` (vehículo Bioger) → **Puntual** |
| Dónde se ve | Consulta de placa, historial de pesajes (lista de viajes y historial del vehículo) y tiquete (PDF y vista del portal por QR) |
| Reportes / exportación | Fuera de alcance |
| RN-22, RN-23, RN-24 | Sin cambios |

## Decisiones adicionales (a validar si no convienen)

- **Tipo compartido**: `@repo/shared` reemplaza `PlateServiceOrigin` por `ParkEntryType = 'RUTA_FIJA' | 'PUNTUAL' | 'SIN_SOLICITUD'`, con `PARK_ENTRY_TYPE_LABEL` (`Ruta fija`, `Puntual`, `Sin solicitud`) y `parkEntryTypeOf({ sourceType, isClientDelivery })`. `isClientDelivery` se evalúa primero.
- **Se deriva, no se guarda**: se calcula del servicio de cada entrada en cada consulta. Sin migración ni columna nueva, porque `sourceType` e `isClientDelivery` no cambian.
- **Desaparece "Solicitud"**: el valor `SOLICITUD` de la consulta de placa ya no existe. Una puntual que viene de una solicitud se muestra como **Puntual**.
- **Por viaje**: un viaje puede mezclar servicios (por ejemplo, una ruta fija y una puntual en el mismo vehículo de Bioger). El viaje expone `parkEntryTypes: ParkEntryType[]` (distintos, en el orden Ruta fija, Puntual, Sin solicitud) y cada entrada su `parkEntryType`.
- **Viajes sin entradas** (pendientes de ingreso): toman el tipo de los servicios pendientes del viaje, igual que hoy la consulta de placa. Si no hay ninguno, la lista muestra "—".
- **Presentación web**: insignia `Badge variant="outline"` con la etiqueta, como la de la consulta de placa. En la tabla del historial, columna "Tipo de ingreso". En las tarjetas y el detalle, junto al número de viaje. En el historial del vehículo, en cada fila.
- **Tiquete**: `TicketData` agrega `entryType` con las etiquetas unidas por " / " (mismo `joinDistinct` que cliente o producto), en una fila "Tipo de ingreso" del PDF. La vista del portal por QR muestra el mismo dato.

## Alcance funcional

### 1. Tipo compartido
- `ParkEntryType`, etiquetas y `parkEntryTypeOf` en `@repo/shared`. `PlatePendingService.origin` pasa a `parkEntryType: ParkEntryType`.
- `DisposalTripEntry` (vista) agrega `parkEntryType`; `DisposalTrip` (vista) agrega `parkEntryTypes`; `PlateHistoryItem` agrega `parkEntryTypes`.

### 2. API
- `plate-lookup.service.ts`: `originOf` usa `parkEntryTypeOf`.
- `DisposalTripsService.toViews`: carga los servicios de las entradas (más los pendientes de los viajes sin entradas) y llena `parkEntryType` / `parkEntryTypes`. El historial del vehículo lo toma de esas vistas.
- `DisposalTripTicketService.buildData` y `ClientTripSummaryService`: agregan el tipo de ingreso.
- `pdfkit-ticket.renderer.ts` / `ticket-layout.config.ts`: fila "Tipo de ingreso".

### 3. Web
- `PlateLookupPanel.tsx`: servicios pendientes con la etiqueta nueva e historial del vehículo con la insignia.
- `WeighingTab.tsx`: columna en la tabla, insignia en la tarjeta y en el diálogo de detalle.
- `routes/portal/pesajes.$tripId.tsx`: dato "Tipo de ingreso".

## Fuera de alcance
- Reportes, filtros y exportación por tipo de ingreso.
- Guardar el tipo en la base de datos.
- Validar la vigencia del contrato al llegar a báscula (RN-17, se queda como está).
- Cambios en RN-01 a RN-24.

## Criterios de aceptación
1. En la consulta de placa, un servicio de ruta fija pendiente muestra "Ruta fija"; una puntual con vehículo de Bioger (con o sin solicitud) muestra "Puntual"; una entrega con vehículo del cliente muestra "Sin solicitud".
2. Ya no aparece la etiqueta "Solicitud" en la consulta de placa.
3. En `/weighing`, la tabla tiene la columna "Tipo de ingreso" y cada viaje muestra su(s) tipo(s); la tarjeta y el detalle también lo muestran.
4. Un viaje de un vehículo de Bioger con una ruta fija y una puntual muestra "Ruta fija" y "Puntual".
5. El historial del vehículo en la consulta de placa muestra el tipo de cada viaje.
6. El tiquete PDF (entrada y salida) tiene la fila "Tipo de ingreso" con el valor correcto, y "Origen" sigue mostrando el catálogo de origen.
7. La vista del portal a la que lleva el QR muestra el tipo de ingreso.
8. Los pesajes anteriores a este cambio también muestran su tipo (se deriva del servicio).

## Archivos impactados (referencia)
- `packages/shared/src/entities/disposal-trip.ts` (y donde se definan las etiquetas)
- `apps/api/src/modules/route-scheduling/disposal-trips/application/plate-lookup.service.ts`, `disposal-trips.service.ts`, `disposal-trip-ticket.service.ts`, `client-trip-summary.service.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/domain/ticket/ticket-data.ts`, `infrastructure/pdf/pdfkit-ticket.renderer.ts`, `infrastructure/pdf/ticket-layout.config.ts`
- `apps/web/src/components/PlateLookupPanel.tsx`, `components/WeighingTab.tsx`, `routes/portal/pesajes.$tripId.tsx`

## Pruebas esperadas
- Sin pruebas unitarias nuevas. Se actualizan las existentes que se rompan (`disposal-trips.service.spec.ts`, `disposal-trip-ticket.service.spec.ts`, `pdfkit-ticket.renderer.spec.ts` y otras) y se verifica con `pnpm check-types`, `pnpm --filter api test`, `tsc` de web y el lint de los archivos tocados.
- Verificación manual del usuario: criterios de aceptación 1–8.
