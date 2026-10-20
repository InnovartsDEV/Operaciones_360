# Programar recolección en dos pasos con disponibilidad del vehículo

## Historia de usuario

En "Programar recolección" (`WasteRequestScheduleForm`, desde Solicitudes → acción en una solicitud `PROGRAMADA` pendiente de programación), el usuario no puede saber si el vehículo puede llevar la carga de la solicitud ni si tiene espacio ese día:

- El panel de disponibilidad solo aparece cuando ya se eligieron vehículo, fecha **y hora**, y queda al final del formulario, debajo del correo.
- No muestra cuánto pesa esta solicitud ni la unidad; solo "restante / máximo" (ej. `2000 / 10000`), sin decir si cabe o por cuánto se excede.
- "Sin capacidad" se ve en rojo pero no bloquea; el choque de horario sí bloquea. Se ven iguales.
- La lista de vehículos no da pistas: hay que probar uno por uno.

Se reorganiza el formulario como un **wizard de dos pasos** que deje claro cómo funciona: primero se elige cuándo y con qué vehículo (viendo el cupo de cada uno), después quién y se confirma.

## Contexto técnico (estado actual)

- `apps/web/src/components/forms/WasteRequestScheduleForm.tsx`: un solo formulario (vehículo, conductor, fecha, hora, correo, panel de disponibilidad, aviso de cartera, aviso de fecha pedida ya pasada). Confirmar → `PATCH /api/waste-requests/:id/confirm-scheduling`.
- `GET /api/waste-requests/:id/vehicle-availability?vehicleId&date&pickupTime` → `VehicleAvailability` (`maxCapacity`, `maxCapacityUnit`, `scheduledLoad`, `estimatedNewLoad`, `remainingCapacity`, `hasCapacity`, `existingServices`, `timeConflict`). Calculado por `VehicleAvailabilityService.checkAvailability` (route-scheduling) con la carga de la solicitud de `resolveEstimatedLoad`.
- `GET /api/waste-requests/:id/cartera-status` para el aviso amarillo de cartera (no bloquea).
- `useActiveVehicles`, `useVehicleAssignments`, `useDrivers` de `features/scheduling`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Estructura | Wizard de 2 pasos dentro del mismo diálogo |
| Lista de vehículos | Cada vehículo muestra su cupo para la fecha elegida ("Libre · 8.000 kg", "Quedan 2.000 kg", "Sin cupo", nº de servicios ese día) |
| Carga que no cabe | **Bloquea**: no se puede avanzar/confirmar con un vehículo sin cupo para la carga de la solicitud |
| Alcance | Visual / de flujo en el formulario. No cambia el flujo de la solicitud ni las reglas del API de confirmación |

## Decisiones adicionales (a validar si no convienen)

### Paso 1 — "Fecha y vehículo"
Orden de arriba a abajo:
1. Avisos de contexto (si aplican): cartera pendiente (amarillo, no bloquea) y fecha pedida por el cliente ya pasada (como hoy).
2. Resumen de la carga de la solicitud: "Carga de esta solicitud: 3.000 kg" (de `estimatedNewLoad`, con unidad).
3. **Fecha** y **Hora** en una fila (la fecha precargada con la pedida por el cliente, como hoy).
4. **Vehículo**: selector con pistas por vehículo para la fecha elegida (requiere fecha; antes de elegir fecha el selector indica "Elige primero la fecha"). Los vehículos sin cupo aparecen deshabilitados con "Sin cupo" y van al final; los vehículos sin capacidad configurada muestran "Capacidad no configurada" y se pueden elegir.
5. **Panel de disponibilidad** del vehículo elegido, justo debajo del selector:
   - Barra de capacidad: ya programado + esta solicitud sobre el máximo, con unidad.
   - Texto: "Ya programado: 5.000 kg · Esta solicitud: 3.000 kg · Capacidad: 10.000 kg → quedan 2.000 kg" o "Excede la capacidad por 1.000 kg".
   - Lista de servicios del vehículo ese día (hora, etiqueta, carga).
   - Choque de horario (si hay hora): "El vehículo ya tiene {servicio} a las {hora}".
   - Estado resumido con color: verde "Disponible", rojo "Sin cupo" o "Choque de horario".
- **Siguiente** se habilita con fecha, hora y vehículo con cupo y sin choque de horario.

### Paso 2 — "Conductor y confirmación"
1. **Conductor** (misma lógica actual: precarga si el vehículo tiene un único conductor asignado, selector si tiene varios, texto libre si ninguno).
2. **Correo de seguimiento** (opcional).
3. **Resumen**: folio, cliente, fecha y hora, vehículo (placa), carga, capacidad restante tras programar.
4. Botones **Atrás** (vuelve al paso 1 conservando los datos) y **Confirmar**.

### Indicador de pasos
- Encabezado del diálogo con "Paso 1 de 2 · Fecha y vehículo" / "Paso 2 de 2 · Conductor y confirmación".

### Pistas de la lista de vehículos (único cambio de API, solo lectura)
- Nuevo `GET /api/waste-requests/:id/vehicles-availability?date&pickupTime` (mismo permiso que el endpoint actual de disponibilidad) que devuelve, por cada vehículo activo, el mismo cálculo de `VehicleAvailability` (`vehicleId`, `maxCapacity`, `maxCapacityUnit`, `scheduledLoad`, `remainingCapacity`, `hasCapacity`, cantidad de servicios ese día, `timeConflict`). Reutiliza `VehicleAvailabilityService.checkAvailability`; no cambia reglas.
- El endpoint individual existente se sigue usando para el panel del vehículo elegido. Se le agrega `pickupTime` a cada servicio de `existingServices` (campo nuevo, solo lectura) para mostrar la hora en la lista del día; la hora ya no es obligatoria para consultar disponibilidad (sin hora no se evalúa choque de horario).

### Bloqueo
- El bloqueo por falta de cupo es del formulario (no se cambia `confirmScheduling` en el API), coherente con "solo visual". Un vehículo sin capacidad configurada no bloquea.

## Fuera de alcance
- Cambiar estados o reglas de la solicitud, la cartera o `confirmScheduling`.
- Viajes múltiples o partir la carga en varios vehículos.
- Disponibilidad por documentos del vehículo o mantenimiento.

## Criterios de aceptación
1. El diálogo tiene dos pasos con indicador "Paso N de 2"; "Atrás" conserva lo elegido.
2. En el paso 1 se ve la carga de la solicitud con unidad antes de elegir vehículo.
3. Con fecha elegida, la lista de vehículos muestra el cupo de cada uno; los que no tienen cupo aparecen deshabilitados con "Sin cupo".
4. Al elegir vehículo se ve el panel con barra de capacidad, cuánto queda o cuánto excede, y los servicios de ese día.
5. Sin cupo o con choque de horario no se puede pasar al paso 2.
6. El paso 2 muestra conductor, correo y un resumen; "Confirmar" programa como hoy.
7. El aviso de cartera sigue siendo amarillo y no bloquea.
8. Vehículos sin capacidad configurada se pueden elegir y lo indican.

## Archivos impactados
- `apps/web/src/components/forms/WasteRequestScheduleForm.tsx` (dividido en pasos; puede extraer subcomponentes en `components/forms/waste-request-schedule/`).
- `apps/api/src/modules/bioger-360/waste-requests/` (controller + service: endpoint de solo lectura `vehicles-availability`).
- `packages/shared` (tipo de respuesta de la lista, si hace falta).

## Pruebas
- `pnpm check-types`, lint web/api, `pnpm --filter api test` (suite existente).
- Revisión manual del usuario.
