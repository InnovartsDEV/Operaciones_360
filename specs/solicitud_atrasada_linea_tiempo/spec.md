# Solicitud atrasada y línea de tiempo clara para el cliente

## Historia de usuario

Una solicitud puede quedar en "Programada" aunque su fecha de recolección ya pasó y el servicio no se ejecutó (caso real: RCH-00009, servicio SRV-000050 en `PROGRAMADO` sin inicio ni cierre). Hoy ni el cliente ni el comercial lo notan. Además, la línea de tiempo del portal solo tiene cuatro pasos (Recibida, Cotizada, Programada, Completada): no muestra fechas, se esconde cuando la solicitud está bloqueada o rechazada y no refleja lo que pasa después de programar (conductor en camino, recolección, pesaje en planta).

Se necesita:
1. Un badge **"Atrasada"** cuando ya pasó la fecha y hora programadas y el servicio no se completó, visible para el cliente y para el equipo.
2. Una **línea de tiempo** que le diga al cliente, en lenguaje claro y con fechas, en qué paso va su solicitud, usando el avance real del servicio del conductor y de la báscula.

## Contexto técnico (estado actual)

- Portal: `apps/web/src/components/portal/PortalStatusRail.tsx` dibuja una línea horizontal con `RAIL_STEPS` (`lib/portal.ts`: `PENDIENTE_COTIZACION` Recibida, `COTIZADA`, `PROGRAMADA`, `CERRADA` Completada). `railStepIndex` y `showsRail` deciden el paso actual y la ocultan en `BLOQUEADA` y `RECHAZADA`. La usan `PortalDetailDesktop.tsx` y `PortalDetailMobile.tsx`. El encabezado de estado sale de `statusPresentation` (`lib/portal-status.ts`).
- Badge de estado: `WasteRequestStatusBadge` (`components/waste-request-status-badge.tsx`) con estados de visualización de `@repo/shared` (`resolveWasteRequestDisplayStatus`, `WASTE_REQUEST_DISPLAY_STATUS_LABEL`, `WASTE_REQUEST_STATUS_TONE`). Se usa en la lista del portal (`PortalRequestList.tsx`), en el detalle del portal y en `routes/waste-requests.tsx` (lista y detalle internos).
- `WasteRequest` (`@repo/shared`) tiene `submittedAt`, `quoteRespondedAt`, `statusChangedAt`, `scheduledPickupDate` (fecha sin hora), `scheduledPickupTime` (`HH:mm`), `scheduledServiceId`, `pendienteDeProgramacion`, `requiresTransport`. No hay historial de estados ni fecha de cotización. La cotización generada queda como `WasteRequestDocument` de tipo `COTIZACION` con `uploadedAt`.
- `ScheduledService` (route-scheduling) tiene `status` (`PROGRAMADO`, `CONFIRMADO`, `EN_RUTA`, `RECOLECTANDO`, `PENDIENTE_INGRESO`, `EJECUTADO`, `CANCELADO`), `confirmedAt`, `startedAt`, `arrivedAt` y `completedAt`. El pesaje en planta queda en `DisposalTripEntry.scheduledServiceId` → `DisposalTrip` (`status`, `exitAt`). `DisposalTripRepositoryPort.findFinalizedByScheduledService` ya existe.
- `bioger-360` puede consumir lo que exporta `route-scheduling` (servicios de `ScheduledServicesModule` y `DisposalTripsModule`), nunca al revés.
- Una solicitud `PROGRAMADA` **no pasa sola a `CERRADA`** (el cierre automático queda para otro spec).
- Fechas del negocio en zona horaria `America/Bogota`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Regla de atraso | Solicitud `PROGRAMADA`, con fecha y hora de recolección ya vencidas y el servicio sin completar. Sin hora, vence al final del día programado |
| Dónde se ve el badge | Detalle del portal, lista "Mis solicitudes" del portal y lista + detalle internos de `/waste-requests` |
| Línea de tiempo | Con ejecución real: Recibida → Cotizada → Aceptada → Programada → En camino → Recolectada → Pesada en planta → Completada, con fecha y hora por paso, mostrando en línea los estados bloqueada y rechazada |
| Cierre automático | Fuera de este spec; va en uno aparte |

## Decisiones adicionales (a validar si no convienen)

- **"Servicio completado"** para la regla de atraso: el `ScheduledService` está en `PENDIENTE_INGRESO` o `EJECUTADO`, o ya tiene `completedAt`. Si el servicio está `CANCELADO` y la fecha pasó, la solicitud sí cuenta como atrasada (necesita reprogramarse).
- **Sin servicio o sin fecha**: una solicitud `PROGRAMADA` pendiente de programación (sin `scheduledServiceId` o sin `scheduledPickupDate`) nunca se marca atrasada.
- **Cálculo en el servidor**: la API calcula `overdue` (booleano) con la hora actual en Bogotá y lo expone en el DTO de lista y de detalle, para que portal y vista interna usen la misma regla y no dependan del reloj del navegador. La regla vive en una función pura de `@repo/shared` (`isWasteRequestOverdue`) usada por la API.
- **Badge**: "Atrasada" es un badge **adicional** junto al de estado (no lo reemplaza), en tono rojo con icono, con texto visible. En la vista interna se agrega un filtro rápido "Solo atrasadas" en la lista.
- **Mensaje al cliente cuando está atrasada**: el encabezado de estado del detalle cambia a "Tu recolección está retrasada" con el texto "La fecha programada ya pasó y el servicio aún no se ha realizado. Nuestro equipo te contactará para reprogramarlo." No se envía correo en este spec.
- **Avance del servicio en el DTO**: el detalle de la solicitud (portal e interno) incluye `serviceProgress` con el estado del servicio y sus fechas (`confirmedAt`, `startedAt`, `arrivedAt`, `completedAt`) y la fecha de pesaje en planta (`weighedAt`, el `exitAt` del viaje finalizado que lleva el servicio). La lista solo necesita `overdue`.
- **Fechas de cada paso**:
  - Recibida: `submittedAt`.
  - Cotizada: `uploadedAt` del documento `COTIZACION` más reciente; si no hay, sin fecha.
  - Aceptada: `quoteRespondedAt` cuando la respuesta fue aceptar.
  - Programada: fecha y hora de recolección programadas (se muestra como "Programada para …").
  - En camino: `startedAt`; si el conductor ya llegó, el paso dice "En sitio" con `arrivedAt`.
  - Recolectada: `completedAt`.
  - Pesada en planta: `weighedAt`.
  - Completada: `statusChangedAt` cuando el estado es `CERRADA`.
- **Sin transporte** (`requiresTransport = false`, el cliente lleva el residuo): se omiten "En camino" y "Recolectada"; "Programada" dice "Entrega programada para …".
- **Bloqueada**: el paso actual se marca en ámbar con el texto "En revisión" y la razón visible para el cliente (cartera o creación de cuenta, según `statusPresentation`). Los pasos siguientes quedan pendientes.
- **Rechazada**: la línea se corta en el paso donde se rechazó, que se marca en rojo con "Rechazada" y el motivo (`statusReason`); los pasos siguientes no se muestran.
- **Atrasada en la línea**: el paso "Programada" se marca en rojo con "Atrasada" y la fecha vencida.
- **Formato**: línea **vertical** en móvil y escritorio (ocho pasos no caben bien en horizontal a 360 px). Cada paso tiene icono de estado (hecho, actual, pendiente, alerta), título, descripción corta y fecha. El paso actual se anuncia con `aria-current="step"`, y el estado no depende solo del color.
- **Vista interna**: este spec solo agrega el badge y el filtro; la línea de tiempo nueva es solo para el portal.

## Alcance funcional

### 1. Regla de atraso y datos (shared + API)
- Función pura `isWasteRequestOverdue({ status, scheduledPickupDate, scheduledPickupTime, serviceStatus, serviceCompletedAt }, now)` en `@repo/shared`, con zona horaria `America/Bogota`.
- Tipo `WasteRequestServiceProgress` en `@repo/shared` y campos nuevos en los DTO de solicitud: `overdue: boolean` (lista y detalle, interno y portal) y `serviceProgress: WasteRequestServiceProgress | null` (detalle).
- `waste-requests` resuelve el estado y las fechas del servicio con una sola consulta por lote (no N+1 en la lista) a través de lo que exporta `route-scheduling`, y `weighedAt` desde el viaje finalizado que lleva el servicio.
- Filtro `overdue=true` en `GET /api/waste-requests` para la vista interna.

### 2. Badge "Atrasada" (web)
- Componente `WasteRequestOverdueBadge` reutilizable, mostrado junto a `WasteRequestStatusBadge` cuando `overdue` es verdadero, en la lista y el detalle del portal y en la lista y el detalle internos.
- Filtro rápido "Solo atrasadas" en la lista interna.
- `statusPresentation` muestra el mensaje de retraso en el detalle del portal cuando `overdue` es verdadero.

### 3. Línea de tiempo del portal (web)
- Nueva función pura en `lib/portal.ts` que, a partir de la solicitud, `serviceProgress`, la fecha de cotización y `overdue`, devuelve la lista de pasos con su estado (`done`, `current`, `pending`, `warning`, `error`), título, descripción y fecha.
- `PortalStatusRail` se reemplaza por una línea vertical que pinta esos pasos; se muestra siempre (incluido bloqueada y rechazada), en escritorio y móvil.
- Se eliminan `RAIL_STEPS`, `railStepIndex` y `showsRail` si quedan sin uso.

### 4. Accesibilidad y responsive
- Línea vertical en `<ol>` con `aria-current="step"` en el paso actual; cada estado tiene icono y texto, no solo color.
- Sin scroll horizontal a 360 px; textos de paso legibles (mínimo 13 px para descripción).
- Fechas en `es-CO`, zona `America/Bogota`.

## Fuera de alcance
- Cierre automático de la solicitud al ejecutar o pesar el servicio (spec aparte).
- Notificaciones o correos por atraso.
- Reprogramación desde el portal.
- Historial de estados persistido.
- Línea de tiempo nueva en la vista interna.
- Atraso en otras etapas (por ejemplo, cotización demorada).

## Criterios de aceptación
1. Una solicitud `PROGRAMADA` cuya fecha y hora de recolección ya pasaron y cuyo servicio no está completado muestra el badge "Atrasada" en la lista y el detalle del portal, y en la lista y el detalle internos.
2. La RCH-00009 (SRV-000050, programada el 22/10/2026 a la 01:00, sin ejecutar) aparece como atrasada.
3. Una solicitud con servicio en `PENDIENTE_INGRESO` o `EJECUTADO`, o sin fecha programada, no aparece como atrasada aunque la fecha haya pasado.
4. Una solicitud programada para hoy sin hora no aparece atrasada hasta el final del día en Bogotá.
5. El filtro "Solo atrasadas" de la vista interna lista únicamente las solicitudes atrasadas.
6. La línea de tiempo del portal muestra los ocho pasos con fecha en los que ya ocurrieron y marca el actual; sin transporte omite "En camino" y "Recolectada".
7. Con el conductor en ruta, el paso actual es "En camino" con la hora de inicio; al llegar dice "En sitio"; al completar, "Recolectada" queda hecho; al pesar la salida, "Pesada en planta" queda hecho con su hora.
8. Una solicitud bloqueada muestra la línea con el paso actual en ámbar y el motivo; una rechazada corta la línea en rojo con el motivo.
9. Una solicitud atrasada marca "Programada" en rojo y el encabezado del detalle dice "Tu recolección está retrasada".
10. La línea se usa bien a 360 px y con lector de pantalla se identifica el paso actual.

## Archivos impactados (referencia para implementación)
- `packages/shared` (regla `isWasteRequestOverdue`, tipo `WasteRequestServiceProgress`, campos `overdue`/`serviceProgress`, filtro `overdue` en la consulta de lista)
- `apps/api/src/modules/bioger-360/waste-requests/` (resolución del avance del servicio por lote, `overdue`, filtro)
- `apps/api/src/modules/bioger-360/client-portal/` (los mismos campos en lista y detalle del portal)
- `apps/api/src/modules/route-scheduling/` (método de lectura por lote del estado/fechas de servicios y fecha de pesaje, si no existe)
- `apps/web/src/lib/portal.ts`, `lib/portal-status.ts`, `components/portal/PortalStatusRail.tsx` (o su reemplazo), `PortalDetailDesktop.tsx`, `PortalDetailMobile.tsx`, `PortalRequestList.tsx`
- `apps/web/src/components/waste-request-status-badge.tsx` (o componente hermano del badge de atraso), `apps/web/src/routes/waste-requests.tsx`

## Pruebas esperadas
- Por la regla vigente, sin pruebas unitarias nuevas: actualizar solo las existentes que se rompan y verificar con `pnpm check-types`, `pnpm --filter api test` y `pnpm --filter web lint` (archivos tocados).
- Verificación manual del usuario con la RCH-00009 y con una solicitud que recorra el flujo completo (conductor en ruta, completado, pesaje).
