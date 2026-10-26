# Tara obligatoria por vehículo y peso lleno declarado en kg

Cierra los puntos abiertos de la sección 3.1 (Recogidas fijas) del documento de ingresos al parque: RN-05 y RN-06. RN-01, RN-04 y RN-07 quedan como están (decisión del usuario).

## Historia de usuario

1. **RN-05**: todo vehículo debe tener una tara configurada. Hoy la tara solo es obligatoria cuando el vehículo no exige pesaje de salida, y una ruta fija puede operar con un vehículo sin tara.
2. **RN-06**: en una recogida con pesaje en ruta, el peso lleno es la suma de lo que el conductor pesó por tipo de residuo. El sistema debe convertir esas cantidades a kg, proponer el total como peso lleno declarado (editable) y marcarlo con un ícono junto al campo como un valor a verificar.

## Contexto técnico (estado actual)

- Tara: `Vehicle.tareWeight` (`Decimal(12,2)?`). `vehicleNeedsTare()` (`packages/shared/src/schemas/vehicle.ts`) solo la exige con `requiresExitWeighing === false`. La usan `createVehicleSchema`, `createClientVehicleSchema` (`schemas/client-fleet.ts`), `VehiclesService.update`, `ClientFleetService` (crear/editar) y las insignias "Falta tara" de `routes/vehicles.tsx`, `VehicleCard`, `VehicleDetailDialog` y `PlateLookupPanel`.
- La herramienta de IA `crear_vehiculo` (`ai/application/tools/vehicle-tools.ts`) crea vehículos con `tareWeight: null`.
- `DisposalTripsService.registerEntry` solo bloquea por falta de tara cuando el viaje usa `ENTRADA_TARA`.
- Pesaje en ruta: el conductor registra `ScheduledServiceDischarge` (`quantity`, `measurementUnitId`) por residuo. `buildDetail` los envía a la báscula con `measurementUnitName`, y `WeighingEntryForm` solo los muestra como "Declarado: …" por residuo. El campo "Peso lleno" arranca vacío.
- Conversión de unidades: cada unidad de medida (`Parameter`) puede tener el atributo `factor_conversion` (kg = 1, t = 1000, g = 0,001, lb = 0,45359237). `convertQuantity`/`sumInUnit` (`packages/shared/src/lib/measurement-units.ts`) ya convierten con ese factor para el cálculo de viajes de las solicitudes.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| RN-01, RN-04, RN-07 | Sin cambios |
| Alcance de la tara | Obligatoria (> 0) para **todos** los vehículos: flota Bioger y flota del cliente, con o sin pesaje de salida |
| Vehículos existentes sin tara | La columna sigue opcional en la base. Se marcan "Falta tara" y la báscula **no deja registrar la entrada** hasta configurarla |
| Conversión a kg | Factor por unidad de medida (`factor_conversion`), sin configuración nueva |
| Unidad sin factor | No suma; el aviso indica cuántos residuos no se pudieron convertir |
| Peso lleno | Se prellena con el peso declarado en kg y es editable |
| Ícono | Junto al campo "Peso lleno", avisa que el valor es declarado y hay que verificarlo |

## Decisiones adicionales (a validar si no convienen)

- **Regla compartida**: `vehicleNeedsTare(vehicle)` pasa a ser `tareWeight == null || tareWeight <= 0`, sin mirar `requiresExitWeighing`. Mensaje nuevo: `VEHICLE_TARE_REQUIRED_MESSAGE = "Configure la tara del vehículo."`. `VEHICLE_TARE_MISSING_MESSAGE` no cambia.
- **Esquemas**: en crear vehículo (Bioger y cliente) la tara es obligatoria. En actualizar sigue siendo parcial, pero el servicio rechaza (400) dejarla vacía o quitarla si queda sin tara con los valores ya guardados.
- **Báscula**: `registerEntry` responde 409 con `VEHICLE_TARE_MISSING_MESSAGE` para cualquier vehículo sin tara, también si exige pesaje de salida. Con pesaje de salida la tara se pide pero no se usa en el neto (RN-07 sin cambios).
- **Programación y rutas fijas**: no bloquean por falta de tara. El bloqueo queda en la entrada a báscula y la insignia "Falta tara" se ve en la lista, la tarjeta, el detalle y la consulta de placa.
- **IA**: `crear_vehiculo` exige el parámetro `taraKg`; `actualizar_vehiculo` acepta `taraKg` opcional.
- **Peso declarado (API)**: `WeighingTripDetail` agrega `declaredWeight: { kg: number | null; convertedCount: number; unconvertedCount: number }`, calculado en `buildDetail` con todas las descargas de los servicios del viaje y el factor de su unidad. Una descarga sin unidad o con una unidad sin factor cuenta en `unconvertedCount`. Si `convertedCount = 0`, `kg = null`. Se redondea a 2 decimales.
- **Peso declarado (web)**: con `declaredWeight.kg` presente, `WeighingEntryForm` arranca "Peso lleno" con ese valor. Al lado del campo va un ícono con tooltip: "Peso declarado en ruta: X kg. Verifica con la báscula y ajústalo si es necesario." Si hay `unconvertedCount > 0`, se agrega "N residuos sin conversión a kg no están incluidos." Leer la báscula o digitar reemplaza el valor; el ícono sigue visible para comparar con el declarado.
- **Por residuo**: el "Declarado: …" de cada residuo se mantiene en su unidad original.
- **Viajes sin pesaje en ruta** (entrega del cliente, servicios sin descargas): sin `declaredWeight.kg`, el campo arranca vacío como hoy y no hay ícono.
- **Auditoría**: `disposalTrip.entryRegistered` agrega `declaredWeightKg` para comparar después lo declarado con lo pesado.

## Alcance funcional

### 1. Tara obligatoria
- `@repo/shared`: `vehicleNeedsTare`, mensaje, `createVehicleSchema` y `createClientVehicleSchema` con tara obligatoria.
- API: `VehiclesService` y `ClientFleetService` validan crear/editar con la regla nueva; herramienta de IA con `taraKg`.
- Báscula: `registerEntry` bloquea la entrada de cualquier vehículo sin tara.
- Web: `VehicleForm` y `ClientVehicleForm` muestran "Tara (kg)" como obligatoria siempre. Las insignias "Falta tara" aplican a todo vehículo sin tara. `WeighingEntryForm` muestra el aviso y deshabilita el envío para cualquier vehículo sin tara.

### 2. Peso lleno declarado
- `@repo/shared`: tipo `declaredWeight` en `WeighingTripDetail` y una función para sumar descargas a kg que ignore y cuente las que no se pueden convertir.
- API: el repositorio de pesaje obtiene los atributos de las unidades de las descargas; `buildDetail` calcula `declaredWeight`; la auditoría de entrada lo guarda.
- Web: prellenado de "Peso lleno" e ícono con tooltip en `WeighingEntryForm` (`WeightField` acepta un elemento extra junto a la etiqueta).

## Fuera de alcance
- Lectura automática de placas y de la báscula (RN-04).
- Otras periodicidades de ruta fija (RN-01).
- Usar la tara en vehículos con pesaje de salida (RN-07).
- Factor de conversión por tipo de residuo (densidad).
- Bloquear la programación o las rutas fijas por falta de tara.
- Secciones 3.2 y 3.3 del documento.

## Criterios de aceptación
1. No se puede crear un vehículo (Bioger, cliente desde `/clients`, cliente desde el portal o IA) sin tara mayor que 0, aunque exija pesaje de salida.
2. No se puede editar un vehículo para dejarlo sin tara.
3. Un vehículo existente sin tara aparece con "Falta tara" en la lista, la tarjeta, el detalle y la consulta de placa.
4. La báscula no deja registrar la entrada de un vehículo sin tara, exija o no pesaje de salida, y muestra el mensaje de tara faltante.
5. Un vehículo con pesaje de salida y tara sigue calculando neto = entrada − salida.
6. Un viaje con descargas de 500 kg y 1,2 t arranca con "Peso lleno" en 1.700 kg y el ícono de peso declarado.
7. Un viaje con 500 kg y 3 m³ (unidad sin factor) arranca en 500 kg y el tooltip indica 1 residuo sin conversión.
8. El operador puede cambiar el peso prellenado o leerlo de la báscula, y se registra el valor final.
9. Un viaje sin descargas (entrega del cliente) arranca con el campo vacío y sin ícono.

## Archivos impactados (referencia)
- `packages/shared/src/schemas/vehicle.ts`, `schemas/client-fleet.ts`, `entities/disposal-trip.ts`, `lib/measurement-units.ts`
- `apps/api/src/modules/route-scheduling/vehicles/application/vehicles.service.ts`
- `apps/api/src/modules/route-scheduling/fleets/client-fleet/application/client-fleet.service.ts`
- `apps/api/src/modules/ai/application/tools/vehicle-tools.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/application/disposal-trips.service.ts`, `domain/ports/disposal-trip.repository.port.ts`, `infrastructure/persistence/prisma-disposal-trip.repository.ts`
- `apps/web/src/features/scheduling/components/VehicleForm.tsx`, `components/client-fleet/ClientVehicleForm.tsx`, `components/forms/WeighingEntryForm.tsx`, `components/forms/weighing-fields.tsx`

## Pruebas esperadas
- Sin pruebas unitarias nuevas. Se actualizan las existentes que se rompan (`vehicles.service.spec.ts`, `disposal-trips.service.spec.ts`, specs de flota del cliente e IA) y se verifica con `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados.
- Verificación manual del usuario: criterios de aceptación 1–9.
