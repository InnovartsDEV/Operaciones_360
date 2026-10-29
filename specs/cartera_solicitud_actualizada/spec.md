# Cartera de la solicitud siempre actualizada

## Historia de usuario

Un cliente tiene cartera vencida en Siesa, pero al abrir una solicitud suya y ver la pestaña Historial aparece "Cartera vencida: No". El dato que muestra la solicitud es una foto tomada al crearla y nunca se refresca. El usuario necesita ver el estado de cartera real, saber cuándo se verificó por última vez y poder refrescarlo.

## Contexto técnico (estado actual)

- `WasteRequest` guarda `carteraHasOverdue`, `carteraCheckFailed` y `carteraCheckedAt` (`apps/api/prisma/schema.prisma`, tabla de solicitudes). Los tres vienen en la entidad compartida (`packages/shared/src/entities/waste-request.ts`).
- Esa foto solo se escribe en dos sitios de `waste-requests.service.ts`: `persist()` al crear la solicitud y `revalidateClient()` (solo para solicitudes `BLOQUEADA` sin `clientId`).
- Estos flujos consultan Siesa pero no guardan el resultado en la solicitud: `checkCarteraForScheduling` (`GET :id/cartera-status`, usado por `WasteRequestScheduleForm.tsx`) y `confirmScheduling` (consulta con `fresh: true` y solo lanza 409 si hay cartera vencida).
- `LocalCarteraCheckAdapter.check` (`waste-requests/infrastructure/persistence/local-cartera-check.adapter.ts`) cachea el resultado 2 minutos salvo con `{ fresh: true }`. Si falla la consulta del estado de cuenta devuelve `found: true, hasOverdue: false, checkFailed: true`.
- `resolveCartera` (service) ya resuelve la cartera de una solicitud con `clientId` consultando el cliente y llamando al puerto con `fresh: true`.
- La pestaña Historial (`apps/web/src/routes/waste-requests.tsx`, sección "Cartera") muestra `carteraHasOverdue` como "Sí"/"No" y no usa `carteraCheckFailed` ni `carteraCheckedAt`. La sección se oculta si `carteraHasOverdue` es `null`.
- Otros consumidores del valor guardado: badge "Cartera" y columna de bloqueadas en la lista (`waste-requests.tsx`), `WasteRequestStatusForm.tsx`, `Confirmation.tsx`, herramientas del asistente IA (`ai/application/tools/waste-request-tools.ts`), `decideCartera` y `changeStatus`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Enfoque | Combinación A + B + C |
| A. Dato en vivo en el detalle | Al abrir el detalle de una solicitud, el sistema consulta Siesa y actualiza la foto |
| B. Write-through | Las consultas de cartera que ya se hacen sobre una solicitud (estado de cartera para programar y confirmar programación) guardan su resultado en la solicitud |
| C. Fecha y botón | La pestaña Historial muestra la fecha de la última verificación y un botón "Verificar ahora" |
| Efecto sobre la solicitud | Solo se actualiza el dato de cartera; el estado de la solicitud no cambia |
| Historial de verificaciones | No se guarda; basta la última (`carteraCheckedAt`) |

## Decisiones adicionales (a validar si no convienen)

- **Endpoint de refresco**: `POST /api/waste-requests/:id/refresh-cartera`, con el permiso `wasteRequest:update` (el mismo de `cartera-status`). Devuelve la solicitud actualizada. Los usuarios sin `update` ven la foto guardada con su fecha, sin refresco automático ni botón.
- **Refresco automático**: se dispara una vez cada vez que se abre el detalle de una solicitud, si el usuario tiene `wasteRequest:update`. El botón "Verificar ahora" permite repetirlo a demanda.
- **Solicitudes que se refrescan**: solo las que tienen `clientId` y no están en estado final (`CERRADA`, `RECHAZADA`; el rechazo del cliente también termina en `RECHAZADA`). En las demás la foto queda congelada y el endpoint responde sin consultar Siesa.
- **Siempre fresco**: el refresco usa `fresh: true`, sin caché de 2 minutos.
- **Qué campos escribe**: `carteraHasOverdue`, `carteraCheckFailed`, `carteraCheckedAt`. No toca `status`, `statusReason`, `statusChangedAt`, `statusChangedBy` ni `carteraOverdueApproved`.
- **Falla de la consulta**: `carteraCheckFailed = true`, y `carteraHasOverdue` y `carteraCheckedAt` conservan su valor anterior. Así `carteraCheckedAt` significa "última verificación exitosa".
- **Cliente no encontrado en Siesa** (`found: false`): no se sobrescribe la foto; solo se marca `carteraCheckFailed` según el resultado del adaptador.
- **Alerta**: si el dato actualizado dice vencida y el estado de la solicitud no es `BLOQUEADA`, la sección Cartera muestra una alerta indicando que el estado de la solicitud no cambió.
- **Estado de cuenta del cliente** (`ClientAccountStatement`): no hace write-through, para no acoplar el módulo `siesa` con `waste-requests`. El refresco al abrir la solicitud cubre ese caso.
- **Auditoría**: el endpoint de refresco no se audita (es un dato derivado de Siesa, no una decisión de usuario).
- **Listas**: tras un refresco se invalidan las consultas de solicitudes para que el badge "Cartera" y la columna de bloqueadas reflejen el dato nuevo.

## Alcance funcional

### 1. Backend: refresco de la foto
- Método de servicio que, dada una solicitud con `clientId`, consulta cartera con `fresh: true` y guarda `carteraHasOverdue`, `carteraCheckFailed` y `carteraCheckedAt` según las reglas de arriba.
- Endpoint `POST :id/refresh-cartera` que usa ese método y devuelve la solicitud actualizada.
- `checkCarteraForScheduling` y `confirmScheduling` usan el mismo método, de modo que su consulta también queda guardada. En `confirmScheduling` el guardado ocurre antes de lanzar el 409 por cartera vencida.
- Sin cambios de estado, motivo ni notificaciones.

### 2. Frontend: pestaña Historial
- Sección "Cartera" con tres estados: **Vencida** (destacada), **Al día**, **No se pudo verificar** (muestra el último dato válido y su fecha).
- Fila "Última verificación" con fecha y hora de `carteraCheckedAt`.
- Botón "Verificar ahora" (visible con `can('wasteRequest', 'update')`, solo si la solicitud tiene `clientId` y no está en estado final) con indicador de carga; al terminar actualiza la solicitud en pantalla y en las listas.
- Refresco automático al abrir el detalle, sin bloquear la vista: se muestra primero la foto guardada y se actualiza al llegar la respuesta.
- La sección se muestra también cuando hay `carteraCheckedAt` aunque `carteraHasOverdue` sea `null`.

## Fuera de alcance
- Cambiar el estado de la solicitud o enviar notificaciones al detectar cartera vencida.
- Guardar historial de verificaciones (tabla nueva).
- Sincronización masiva o job que refresque solicitudes de clientes cuya cartera cambió.
- Write-through desde la vista de estado de cuenta del cliente.
- Cambios al criterio de "vencida" (`saldo > 0 && diasvencidos > 0`), al caché del adaptador para otros flujos o a `revalidateClient`.
- Portal del cliente y enlace público de cotización.
- Cambios al asistente IA (sigue leyendo la foto guardada).

## Criterios de aceptación
1. Con un cliente con cartera vencida en Siesa y una solicitud creada cuando estaba al día, al abrir el detalle la pestaña Historial pasa a mostrar "Cartera vencida: Sí" sin intervención manual.
2. El caso inverso (estaba vencida y se puso al día) también se actualiza.
3. La sección muestra la fecha y hora de la última verificación.
4. "Verificar ahora" refresca el dato; mientras corre muestra un indicador y queda deshabilitado.
5. Si Siesa falla, la sección muestra "No se pudo verificar" y el último dato válido con su fecha, no un "No".
6. El estado de la solicitud, su motivo y `carteraOverdueApproved` no cambian por un refresco.
7. Si el dato nuevo es vencida y la solicitud no está `BLOQUEADA`, aparece la alerta de que el estado no cambió.
8. Un usuario sin `wasteRequest:update` ve la foto guardada y su fecha, sin botón ni refresco automático.
9. Solicitudes sin `clientId` o en estado final no consultan Siesa; el refresco las devuelve sin cambios.
10. El badge "Cartera" y la columna de bloqueadas de la lista reflejan el dato tras el refresco.
11. Abrir el formulario de programación o confirmar la programación deja guardado el resultado de cartera en la solicitud.
12. Crear solicitud, revalidar cliente, decidir cartera, cotizar y cambiar estado funcionan igual que antes.

## Archivos impactados (referencia para implementación)
- `apps/api/src/modules/bioger-360/waste-requests/application/waste-requests.service.ts`
- `apps/api/src/modules/bioger-360/waste-requests/infrastructure/http/waste-requests.controller.ts`
- `apps/api/src/modules/bioger-360/waste-requests/application/waste-requests.service.spec.ts` (si existe) o spec nuevo
- `apps/web/src/routes/waste-requests.tsx` (pestaña Historial, sección Cartera)
- `packages/shared/src/entities/waste-request.ts` (solo si hace falta ajustar tipos)

## Pruebas esperadas
- Unitarias del servicio: refresco con vencida, al día, falla de Siesa, sin `clientId`, estado final, y que no cambie `status` ni `statusReason`; write-through en `checkCarteraForScheduling` y `confirmScheduling` (incluido antes del 409).
- `pnpm check-types`, `pnpm lint` y `pnpm --filter api test`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): cliente con cartera vencida y solicitud previa, botón, falla de Siesa, usuario sin permiso.
