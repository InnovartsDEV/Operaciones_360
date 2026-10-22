# Pesaje de salida opcional y tara por vehículo

## Historia de usuario

Algunos vehículos no deben hacer un segundo pesaje en báscula al salir de planta. Para ellos, el peso neto se calcula con la tara registrada del vehículo. Se necesita un parámetro por vehículo, **"¿Requiere pesaje de salida en báscula?"** (Sí / No), que defina si el viaje exige pesaje de salida (neto = entrada − salida) o se cierra sin él (neto = entrada − tara). El sistema debe guardar con qué método se calculó el peso neto, y el reporte debe mostrar los valores usados.

## Contexto técnico (estado actual)

- `Vehicle.requiresWeighing` (columna `requires_weighing`, por defecto `true`) aparece en el formulario de vehículo (`apps/web/src/features/scheduling/components/VehicleForm.tsx`) como "Requiere pasar por báscula al finalizar sus servicios". Si está en `false`, el vehículo no pasa por báscula: `DriverPortalService.recordCollection` deja el servicio en `EJECUTADO` sin abrir viaje, y `ScheduledServicesService` permite marcarlo `EJECUTADO` a mano. También lo usan `PlateLookupPanel` (insignia "No requiere pesaje"), `WeighingEntryForm`/`WeighingExitForm` (botón de leer báscula), la herramienta de IA de vehículos y los tipos `@repo/shared` (`entities/vehicle.ts`, `schemas/vehicle.ts`, `entities/disposal-trip.ts`).
- El vehículo **no tiene tara**. La consulta de placa muestra como "Tara" el peso de salida del último viaje (`plate-lookup.service.ts`).
- Flujo del viaje (`route-scheduling/disposal-trips`):
  1. El viaje se abre en `PENDIENTE_INGRESO` al registrar la recolección.
  2. Con el pesaje de entrada (peso lleno), el viaje pasa a `EN_PLANTA` y sus servicios a `EJECUTADO`.
  3. Se confirma la descarga (`confirmUnload`, por el conductor o la báscula).
  4. Con el pesaje de salida, `registerExit` exige la descarga confirmada, calcula `computeNetWeight(entrada, salida)` = entrada − salida y deja el viaje `FINALIZADO`.
- `DisposalTrip` guarda `entryWeight`, `exitWeight`, `netWeight`, `exitAt`, `unloadedAt`. No guarda la tara ni el método del cálculo.
- El peso neto aparece en el tiquete PDF (`disposal-trip-ticket.service.ts`, el de salida solo para `FINALIZADO` con `exitWeight`), en la exportación XLSX, en las vistas de báscula (`WeighingTab`, consulta de placa), en el portal del conductor y en el resumen del portal de clientes (`client-trip-summary.service.ts`, `/portal/pesajes/:tripId`).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Campo actual | Se **reemplaza**: todos los vehículos hacen pesaje de entrada, y el campo pasa a ser "¿Requiere pesaje de salida en báscula?". Desaparece el caso "no pasa por báscula" |
| Fin del viaje sin pesaje de salida | El neto se calcula al registrar la entrada (entrada − tara) y el viaje queda `FINALIZADO` cuando se confirma la descarga (conductor o báscula) |
| Origen de la tara | Campo manual "Tara (kg)" en el vehículo. Cada viaje guarda la tara usada, para que cambiarla después no altere pesajes pasados |
| Sin tara | El formulario no deja guardar "No" sin tara. Si un vehículo en "No" llega a báscula sin tara, la entrada se bloquea con el mensaje: "El vehículo no tiene una tara configurada. Configure la tara del vehículo antes de realizar el cálculo del peso neto." |
| Vehículos existentes | Los que hoy tienen `requiresWeighing = false` pasan a pesaje de salida = No, sin tara. El formulario y la lista los marcan "Falta tara" para que los corrijan. Los de `true` quedan en Sí |

## Decisiones adicionales (a validar si no convienen)

- **Nombres**: `Vehicle.requiresWeighing` → `requiresExitWeighing` (columna `requires_exit_weighing`, por defecto `true`) y `Vehicle.tareWeight Decimal(12,2)?` (`tare_weight`). La migración renombra la columna y conserva los valores.
- **Tara válida**: número mayor que 0 con hasta 2 decimales, en kg. Se puede registrar también cuando el vehículo está en "Sí", pero entonces no se usa.
- **Trazabilidad en el viaje**: `DisposalTrip.tareWeight Decimal(12,2)?` (tara usada) y `DisposalTrip.netWeightMethod` (enum `ENTRADA_SALIDA | ENTRADA_TARA`, opcional). La migración pone `ENTRADA_SALIDA` en los viajes que ya tienen `netWeight`.
- **Momento del método**: el viaje toma el método y la tara del vehículo **al registrar la entrada**. Cambiar el parámetro o la tara del vehículo después no afecta un viaje ya en planta.
- **Tara mayor que la entrada**: si entrada − tara < 0, la entrada se rechaza con "El peso de entrada no puede ser menor a la tara del vehículo."
- **Viaje "No" en planta**: el neto ya está calculado y se muestra desde la entrada. El viaje sigue en `EN_PLANTA` hasta confirmar la descarga. `exitWeight` y `exitScaleId` quedan vacíos. Al finalizar por descarga se guarda `exitAt = unloadedAt` (ajuste de implementación: la exportación, los filtros por rango y las vistas usan `exitAt` como fin del pesaje).
- **Salida en viaje "No"**: el endpoint de salida responde 409 "Este vehículo no requiere pesaje de salida." La báscula no muestra la acción "Registrar salida" para estos viajes.
- **Fecha de fin**: en un viaje "No", la fecha de fin del pesaje es `unloadedAt`, copiada a `exitAt`.
- **Tiquete**: el de entrada no cambia. El de salida de un viaje "No" se genera al quedar `FINALIZADO` y muestra "Tara del vehículo" en lugar de "Peso salida", más "Método: entrada − tara".
- **Reportes**: la exportación XLSX agrega las columnas "Tara" y "Método de cálculo". La vista de báscula, el portal del conductor y `/portal/pesajes/:tripId` muestran "Peso salida" o "Tara del vehículo" según el método. El portal de clientes muestra el neto de un viaje "No" desde que el viaje queda `FINALIZADO`, igual que hoy.
- **Portal del conductor**: al registrar la recolección, el servicio siempre queda en `PENDIENTE_INGRESO` y abre o reutiliza el viaje. El aviso al cliente (spec `notificacion_recoleccion_portal`) sigue saliendo en ese momento.
- **Estado manual `EJECUTADO`**: como todos pasan por báscula, `ScheduledServicesService` ya no permite marcar `EJECUTADO` a mano un servicio que opera el conductor. Mensaje: "El servicio se completa cuando el vehículo ingresa a báscula."
- **Consulta de placa**: la "Tara" del panel pasa a ser la tara configurada del vehículo. El último pesaje se sigue mostrando aparte.
- **Auditoría**: los cambios del parámetro y la tara quedan en la auditoría de vehículos (`@Audited` existente). La finalización por descarga registra `disposalTrip.finalizedByUnload`.

## Alcance funcional

### 1. Datos
- Migración: renombrar `vehicles.requires_weighing` → `requires_exit_weighing`; agregar `vehicles.tare_weight`, `disposal_trips.tare_weight` y `disposal_trips.net_weight_method` (enum nuevo), con la carga inicial de `ENTRADA_SALIDA`.
- `@repo/shared`: `Vehicle`, `CreateVehicle`/`UpdateVehicle` (Zod: tara obligatoria si `requiresExitWeighing = false`) y los tipos del pesaje y del portal con `tareWeight` y `netWeightMethod`.

### 2. Vehículo (API + web)
- Repositorio, entidad, servicio y herramienta de IA con los campos nuevos.
- `VehicleForm`: Sí/No "¿Requiere pesaje de salida en báscula?", campo "Tara (kg)", ayuda con la fórmula de cada opción y validación de tara obligatoria con "No".
- Lista o tarjetas de vehículos: insignia "Sin pesaje de salida" y aviso "Falta tara" cuando aplique.

### 3. Pesaje (API)
- `registerEntry`: si el vehículo está en "No", exige tara (mensaje confirmado), valida entrada ≥ tara, guarda `tareWeight`, `netWeightMethod = ENTRADA_TARA` y `netWeight = entrada − tara`. Si está en "Sí", guarda `netWeightMethod = ENTRADA_SALIDA`.
- `confirmUnload` (conductor y báscula): en viajes `ENTRADA_TARA`, deja el viaje `FINALIZADO` en la misma escritura.
- `registerExit`: rechaza los viajes `ENTRADA_TARA` con 409.
- `recordCollection` y `ScheduledServicesService`: se elimina la rama "no pasa por báscula".

### 4. Reportes y vistas
- Tiquete PDF, exportación XLSX, `WeighingTab`/formularios de báscula, `PlateLookupPanel`, portal del conductor y `/portal/pesajes/:tripId` muestran la tara o el peso de salida y el método.

## Fuera de alcance
- Registrar la tara pesando el vehículo vacío desde la báscula (por ahora es manual).
- Historial de cambios de tara aparte de la auditoría.
- Recalcular viajes ya finalizados.
- Cierre automático de la solicitud (spec `cierre_automatico_solicitud`, que se ajusta después de este).

## Criterios de aceptación
1. Un vehículo en "Sí" exige pesaje de entrada, descarga y pesaje de salida. El neto = entrada − salida (33.940 − 12.340 = 21.600 kg) y el viaje no queda finalizado sin la salida.
2. Un vehículo en "No" con tara 12.340 kg y entrada 33.940 kg muestra un neto de 21.600 kg desde la entrada. El viaje queda finalizado al confirmar la descarga, sin pedir pesaje de salida.
3. No se puede guardar un vehículo en "No" sin tara.
4. Un vehículo en "No" sin tara (de los existentes) no puede registrar la entrada y ve el mensaje confirmado.
5. Cada viaje muestra en el tiquete, la exportación, la báscula y los portales con qué método se calculó el neto y los valores usados.
6. Cambiar la tara de un vehículo no altera los viajes ya registrados.
7. Todos los servicios quedan en `PENDIENTE_INGRESO` al registrar la recolección; ninguno pasa directo a `EJECUTADO`.
8. Los vehículos que antes no pasaban por báscula aparecen como "Sin pesaje de salida" con el aviso "Falta tara".

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma` + migración
- `packages/shared/src/entities/vehicle.ts`, `schemas/vehicle.ts`, `entities/disposal-trip.ts`, `entities/collection-evidence.ts`
- `apps/api/src/modules/route-scheduling/vehicles/` (entidad, repositorio, servicio)
- `apps/api/src/modules/route-scheduling/disposal-trips/` (servicio, repositorio, `weighing-rules.ts`, tiquete, exportación, consulta de placa, `client-trip-summary.service.ts`)
- `apps/api/src/modules/route-scheduling/driver-portal/application/driver-portal.service.ts`, `scheduled-services/application/scheduled-services.service.ts`
- `apps/api/src/modules/ai/application/tools/vehicle-tools.ts`
- `apps/web/src/features/scheduling/components/VehicleForm.tsx` y la lista de vehículos, `components/WeighingTab.tsx`, `components/forms/WeighingEntryForm.tsx`, `WeighingExitForm.tsx`, `PlateLookupPanel.tsx`, componentes del portal del conductor, `routes/portal/pesajes.$tripId.tsx`

## Pruebas esperadas
- Sin pruebas unitarias nuevas: actualizar las existentes que se rompan (`disposal-trips.service.spec.ts`, `driver-portal.service.spec.ts`, `prisma-disposal-trip.repository.spec.ts`, ticket, exportación, `vehicles.service.spec.ts`, consulta de placa) y verificar con `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados.
- Verificación manual del usuario: un viaje con un vehículo en "Sí" y otro en "No" con los valores del ejemplo, y un vehículo en "No" sin tara.
