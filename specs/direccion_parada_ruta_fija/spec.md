# Dirección por parada de ruta fija en la programación

## Historia de usuario

En la vista "Programación semanal" (`/route-schedule`) los servicios de ruta fija no muestran la dirección del cliente. El usuario y el conductor no saben a dónde ir sin abrir otra pantalla. Se necesita que cada parada de la ruta fija tenga su propia dirección, editable al configurar la ruta, y que esa dirección se vea en la tabla de programación, en el detalle del servicio y en el portal del conductor.

## Contexto técnico (estado actual)

- `FixedRouteStop` (`fixed_route_stops`) guarda `clientId`, `lat`, `lng`, `order`. **No tiene dirección.**
- `ScheduleServicesService.detail` (`fixed-routes/application/schedule-services.service.ts`) resuelve la dirección con `locate()`:
  1. Si el servicio viene de una solicitud de residuos → `SERVICE_LOCATION_PORT` (`WasteRequest.pickupAddress`).
  2. Si no, `RECURRING_DEMAND_PORT.findClientRecurringReference` → `pickupAddress` de la **última solicitud** del cliente.
  3. Si el cliente no tiene solicitudes → `address: null` ("—").
- `Client.address` (sincronizado de Siesa) nunca se usa como respaldo.
- Mismo patrón en `driver-portal.service.ts` y `planned-route.service.ts` (`located.address ?? provisionalAddress`).
- La tabla de `/route-schedule` no tiene columna de dirección; solo `ScheduleServiceDetailDialog.tsx` la muestra (bloque "Ubicación").
- `FixedRouteForm.tsx` → `StopLocationEditor`: muestra "Referencia: {address}" de la última solicitud y un mapa para ubicar el pin. No hay campo de texto de dirección.
- Contrato: `fixedRouteStopSchema` en `packages/shared/src/schemas/fixed-route.ts`.
- `route-scheduling` no importa `bioger-360`; la dirección del cliente debe llegar por puerto (`CLIENT_DIRECTORY_PORT` o `RECURRING_DEMAND_PORT`).

## Causa raíz

La dirección de un servicio de ruta fija depende de que el cliente haya enviado alguna solicitud de residuos. Clientes de ruta fija (normalmente sincronizados de Siesa, sin solicitudes) quedan sin dirección.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Fuente | Nuevo campo `address` por parada de ruta fija |
| Edición | Editable en el formulario de ruta fija, por parada |
| Precarga | Con `Client.address`; si está vacío, con la dirección de la última solicitud del cliente |
| Dónde se ve | Tabla de programación y detalle del servicio |

## Decisiones adicionales (a validar si no convienen)

- **Columna**: `FixedRouteStop.address String?` (nullable para paradas existentes). Sin backfill en migración; se llena al editar la ruta. Respaldo en lectura cubre paradas viejas.
- **Orden de resolución en lectura** (servicio de ruta fija): `stop.address` → `Client.address` → dirección de la última solicitud → `null`. Para servicios de solicitud se mantiene `WasteRequest.pickupAddress` primero.
- **Precarga en UI**: al agregar una parada (o abrir una sin dirección) el campo se rellena con la sugerencia del servidor; si el usuario ya escribió algo, no se sobrescribe. El campo es opcional (máx. 300 caracteres, `trim`).
- **Puerto**: se amplía `ClientRecurringReference` con `clientAddress: string | null` (de `Client.address`), para no crear un puerto nuevo. El adaptador debe devolver referencia aunque el cliente no tenga solicitudes (hoy devuelve `null`).
- **Tabla**: nueva columna "Dirección" (texto truncado con tooltip) después de "Servicio"; en móvil se muestra como línea secundaria. Para puntuales se muestra la dirección resuelta igual que en el detalle.
- **Dirección en la fila**: `ScheduleServiceRow` gana `address: string | null`, resuelto en lote por semana/página (sin N+1).
- **Portal del conductor y ruta planeada**: usan el mismo orden de resolución, así el conductor ve la misma dirección.
- **Coordenadas**: no se geocodifica la dirección; `lat`/`lng` siguen siendo el pin del mapa.

## Alcance funcional

### 1. Datos y contrato
- Migración Prisma: `fixed_route_stops.address` (`text`, nullable).
- `fixedRouteStopSchema`: `address` opcional (`trim`, máx. 300, vacío → `null`).
- Entidades compartidas: `FixedRouteStop.address`, `ScheduleServiceRow.address`.
- `ClientRecurringReference.clientAddress`.

### 2. API
- Repositorio de rutas fijas: persistir y leer `address` de cada parada (crear/editar ruta).
- Adaptador `waste-request-recurring-demand.adapter.ts`: devolver `clientAddress` y referencia con datos del cliente aunque no existan solicitudes.
- Helper único de resolución de dirección en `route-scheduling` usado por `ScheduleServicesService.detail`, listado de programación, `driver-portal.service.ts` y `planned-route.service.ts`.
- Listado de programación: incluir `address` por fila, en lote.

### 3. UI
- `FixedRouteForm.tsx` / `StopLocationEditor`: input "Dirección" por parada, precargado según la decisión; la línea "Referencia" se mantiene para frecuencia/días.
- `route-schedule.tsx`: columna "Dirección".
- `ScheduleServiceDetailDialog.tsx`: sin cambio visual; recibe la dirección nueva.

## Fuera de alcance
- Geocodificación o validación de dirección contra mapa.
- Dirección en servicios puntuales nativos (siguen sin dirección propia salvo respaldo del cliente).
- Backfill masivo de paradas existentes.
- Cambiar `Client.address` desde la ruta fija.

## Criterios de aceptación
1. Al agregar una parada en una ruta fija, el campo "Dirección" se precarga con la dirección del cliente (o de su última solicitud) y es editable.
2. Al guardar la ruta, la dirección de cada parada persiste y se ve al reabrir el formulario.
3. En `/route-schedule`, cada servicio de ruta fija muestra la dirección de su parada en la columna "Dirección" y en el detalle.
4. Una parada sin dirección guardada muestra `Client.address`; si también falta, la de la última solicitud; si no hay ninguna, "—".
5. Un cliente sin solicitudes de residuos pero con dirección en Siesa muestra dirección.
6. El portal del conductor muestra la misma dirección que la programación.
7. Servicios de solicitud de residuos siguen mostrando `pickupAddress` de su solicitud.
8. Cargar la semana no genera una consulta por servicio (resolución en lote).

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma` + migración
- `packages/shared/src/schemas/fixed-route.ts`, `packages/shared/src/entities/schedule-services.ts`, entidad de ruta fija
- `apps/api/src/modules/route-scheduling/domain/ports/recurring-demand.port.ts`
- `apps/api/src/modules/bioger-360/scheduling-integration/adapters/waste-request-recurring-demand.adapter.ts` (+ spec)
- `apps/api/src/modules/route-scheduling/fixed-routes/` (repositorio, `schedule-services.service.ts`, `planned-route.service.ts`, `fixed-routes.service.ts`)
- `apps/api/src/modules/route-scheduling/driver-portal/application/driver-portal.service.ts`
- `apps/web/src/features/scheduling/components/FixedRouteForm.tsx`, `apps/web/src/routes/route-schedule.tsx`

## Pruebas esperadas
- Unit: orden de resolución de dirección (4 casos), adaptador con cliente sin solicitudes, persistencia de `address` en parada.
- `pnpm check-types`, `pnpm --filter web lint`, `pnpm --filter api lint`, `pnpm --filter api test`.
- Revisión manual del usuario.
