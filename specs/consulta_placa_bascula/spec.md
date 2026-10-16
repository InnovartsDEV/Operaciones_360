# Consulta por placa en báscula

## Historia de usuario

Objetivo: reducir los errores del operador al registrar un vehículo.

Cuando el operador consulte una placa, el sistema deberá recuperar, cuando exista información asociada:

- Cliente y NIT.
- Tipo de vehículo.
- Servicio o solicitud programada.
- Generador, cuando aplique.
- Tipo de residuo y tratamiento permitido.
- Tara y datos del último pesaje.
- Historial de pesajes relacionado con la placa.

Si existen varias solicitudes o servicios asociados, el operador deberá seleccionar el registro correcto, sin que el sistema asigne automáticamente información que corresponda a otro servicio.

## Contexto técnico (estado actual)

- Báscula: `/weighing` → `apps/web/src/components/WeighingTab.tsx` (tabla de viajes con filtro por placa, conductor, cliente, manifiesto) y `components/forms/WeighingEntryForm.tsx` (pesaje lleno). Endpoints en `disposal-trips/infrastructure/http/weighing.controller.ts`: `GET trips`, `GET trips/export`, `GET trips/:id/detail`, `GET trips/:id/ticket`, `POST scales/:id/read`, `POST trips/:id/entry`, `POST trips/:id/exit`. Permisos `weighing:read|registerEntry|registerExit`.
- Un viaje (`DisposalTrip`) se crea **solo** cuando el conductor registra la recolección (`ensureOpenTrip`): un viaje abierto por vehículo, que agrupa **todos** los servicios `PENDIENTE_INGRESO` del vehículo ese día (`tripServices`). `registerEntry` exige cubrir todos esos servicios.
- No existe consulta por placa: el operador busca el viaje en la tabla.
- Datos disponibles: `Vehicle` (`plate`, `vehicleTypeId` → `Parameter` con `capacidad_maxima`, `requiresWeighing`, `isActive`); `DisposalTrip` (`entryWeight`, `exitWeight` = tara, `netWeight`, `ticketNumber`, básculas, fechas); `DisposalTripEntry` (cliente, generador, residuo, tratamiento, celda, manifiesto); `WasteRequest` (`folio`, `isWasteGenerator`, `wasteGeneratorName`); cliente vía `CLIENT_DIRECTORY_PORT` (nombre, documento).
- Placas normalizadas con `normalizePlate` (`@repo/shared`), únicas por organización.
- Catálogo de residuos habilitados por cliente y validación: `specs/validacion_residuo_cliente/` (**prerrequisito**).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Vehículos consultables | Solo flota registrada; una placa no registrada se informa como tal |
| Varios servicios | El operador selecciona qué servicios entran en el pesaje; nada se asigna automáticamente |
| Sin servicio pendiente | Flujo controlado "Ingreso en planta": el operador elige cliente y el residuo entre los habilitados por sus tarifas; se crea un servicio y el viaje |

## Decisiones adicionales (a validar si no convienen)

### Consulta
- `GET /api/weighing/plate-lookup?plate=…` (`weighing:read`), placa normalizada. Respuesta:
  - `vehicle`: id, placa, nombre, tipo de vehículo (nombre + capacidad y unidad), `requiresWeighing`, `isActive`, conductor asignado.
  - `openTrip`: viaje abierto (id, estado, ticket) o `null`.
  - `pendingServices`: servicios del vehículo `PENDIENTE_INGRESO` del día (zona Bogotá). Por cada uno: número de servicio, origen (ruta fija con nombre / puntual / solicitud con folio / en planta), cliente (nombre y NIT/documento), generador (de la solicitud si `isWasteGenerator`; si no, el cliente), residuos declarados por el conductor o planeados, y `wasteOptions` con tratamientos permitidos (catálogo de `validacion_residuo_cliente`), manifiesto registrado por el conductor.
  - `upcomingServices`: servicios del vehículo hoy aún no recolectados (`PROGRAMADO`…`RECOLECTANDO`), solo informativos, no seleccionables.
  - `lastWeighing`: último viaje `FINALIZADO` del vehículo: tara (`exitWeight`), peso lleno, neto, fecha de salida, ticket, básculas.
  - `history`: últimos 10 viajes del vehículo (fecha, ticket, estado, pesos, clientes, residuos), más enlace a la tabla filtrada por placa.
- Placa no registrada → 404 "La placa {placa} no está registrada en la flota." Vehículo inactivo → se muestra la información con aviso y se bloquean las acciones.

### Selección de servicios
- `registerEntry` recibe `serviceIds` explícitos: solo esos servicios entran al viaje y la cobertura de residuos se valida solo para ellos. Los no seleccionados siguen `PENDIENTE_INGRESO`.
- Al registrar la salida de un viaje, si el vehículo aún tiene servicios `PENDIENTE_INGRESO`, se llama `ensureOpenTrip` para abrir el siguiente viaje.
- Con un solo servicio pendiente se muestra preseleccionado, pero el operador debe confirmarlo (casilla marcada visible). Con varios, ninguno se preselecciona y "Registrar pesaje lleno" queda deshabilitado hasta elegir al menos uno.
- Las precargas (cliente, generador, manifiesto, residuos) salen **solo** del servicio al que pertenece cada fila; nunca de otro servicio ni del último pesaje.
- Si los servicios pendientes cambian mientras se diligencia (otro operador, conductor), el API rechaza con 409 como hoy.

### Ingreso en planta (servicio sin solicitud previa)
- Disponible desde la consulta cuando el vehículo no tiene servicios pendientes ni viaje abierto (`weighing:registerEntry`).
- El operador elige: cliente (buscador), generador (precargado con el cliente, editable), conductor (asignado al vehículo por defecto), y una o más opciones de residuo del catálogo del cliente (con el filtro de ordinarios).
- El sistema crea un `ScheduledService` con nuevo origen `PLANTA` (enum `ScheduledServiceSource`), fecha hoy, `externalRequestId` con prefijo nativo, estado `PENDIENTE_INGRESO`, residuos planeados = los elegidos; luego `ensureOpenTrip` y abre el formulario de pesaje lleno con ese servicio.
- Se audita (`ScheduledService` / `disposalTrip.plantServiceCreated`).
- Se revisan los `switch`/condiciones sobre `sourceType` (badge "En planta" en programación, edición bloqueada, sin notificación de asignación).

### UI
- `WeighingTab`: buscador "Consultar placa" arriba de la tabla. Muestra una tarjeta de resultado: vehículo y tipo, tara y último pesaje, servicios pendientes (lista seleccionable), próximos servicios (informativos), historial (colapsable). Acciones: "Registrar pesaje lleno" (con los servicios elegidos), "Registrar pesaje vacío" (si el viaje está en planta), "Ingreso en planta" (si no hay pendientes).
- `WeighingEntryForm` recibe los servicios seleccionados y muestra solo esos.
- La acción por fila de la tabla sigue existiendo y abre el mismo flujo de selección.

## Alcance funcional

### 1. Datos y contrato
- Enum `ScheduledServiceSource.PLANTA` (migración).
- `@repo/shared`: tipo `PlateLookupResult`; `serviceIds` en el esquema de entrada de pesaje; esquema `createPlantService`.

### 2. API
- Repositorio de viajes: último viaje finalizado e historial por vehículo; servicios del vehículo del día.
- `DisposalTripsService.lookupPlate`, `createPlantService`; `registerEntry` con `serviceIds`; `registerExit` reabre viaje si quedan pendientes.
- Endpoints `GET weighing/plate-lookup`, `POST weighing/plant-services`.

### 3. UI
- Consulta por placa y tarjeta de resultado en `WeighingTab`.
- Selección de servicios y `WeighingEntryForm` filtrado.
- Formulario "Ingreso en planta".
- Badge "En planta" en programación.

## Fuera de alcance
- Vehículos no registrados en la flota (terceros/clientes).
- Lectura automática de placa (cámara/OCR).
- Cambiar el pesaje vacío, el tiquete PDF o el Excel (salvo lo del spec de validación).
- Editar servicios de origen `PLANTA` desde la programación.

## Criterios de aceptación
1. Al consultar una placa registrada, el operador ve tipo de vehículo, tara y datos del último pesaje, y el historial de la placa.
2. Por cada servicio pendiente ve cliente con NIT, origen (ruta, puntual o folio de solicitud), generador, residuos y tratamientos permitidos.
3. Una placa no registrada muestra "La placa … no está registrada en la flota."
4. Con varios servicios pendientes, ninguno queda seleccionado y no se puede registrar hasta elegir; el formulario solo muestra los elegidos.
5. Los servicios no elegidos siguen pendientes y, tras la salida del viaje, quedan en un viaje nuevo.
6. Ningún dato de un servicio aparece precargado en otro.
7. Un vehículo sin servicios pendientes permite "Ingreso en planta"; el operador solo puede elegir residuos habilitados del cliente; al guardar, el servicio aparece en la programación como "En planta" y se abre el pesaje lleno.
8. Un vehículo inactivo muestra aviso y no permite acciones.

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma` + migración
- `packages/shared/src/entities/disposal-trip.ts`, esquemas de pesaje, `entities/schedule-services.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/` (service, repositorio, controller, specs)
- `apps/api/src/modules/route-scheduling/scheduled-services/` (creación de servicio `PLANTA`)
- `apps/web/src/components/WeighingTab.tsx`, `apps/web/src/components/forms/WeighingEntryForm.tsx`, nuevo `PlateLookupPanel.tsx` y `PlantServiceForm.tsx`
- `apps/web/src/features/scheduling/components/ServiceTypeBadge.tsx`

## Pruebas esperadas
- Unit: consulta (placa inexistente, inactiva, sin pendientes, varios pendientes, último pesaje e historial), `registerEntry` con subconjunto de servicios, reapertura tras salida, creación de servicio en planta con validación de catálogo.
- `pnpm check-types`, lint web/api, `pnpm --filter api test`.
- Revisión manual del usuario.
