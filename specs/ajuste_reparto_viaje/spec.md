# Ajuste del reparto de peso de un viaje finalizado

## Historia de usuario

Un viaje de vehículo propio puede traer residuos de varios clientes. Al finalizar, el peso neto de báscula se reparte entre las entries del viaje en proporción a los kg declarados por el conductor o el cliente. Si esa declaración estaba mal, el cliente queda con un peso que no es el real, y ese peso es la base de su reporte, del avance de su solicitud y, más adelante, de su liquidación.

El administrador necesita corregir el reparto de un viaje ya finalizado: escribir los kg reales de cada entry, con la condición de que la suma sea igual al peso neto de báscula, y dejar el motivo registrado. Es el equivalente al "control de ingreso" del sistema legado (Bioger-new), donde un ticket se partía a mano y la suma debía dar el peso original.

## Contexto técnico (estado actual)

- `DisposalTrip` tiene `netWeight` y `status` (`PENDIENTE_INGRESO` → `EN_PLANTA` → `FINALIZADO`). Cada viaje tiene `DisposalTripEntry[]` (una por servicio programado × residuo) con `clientId`, `wasteTypeId`, `treatmentId`, `declaredKg`, `declaredKgSource` y `allocatedNetWeight`.
- En el ingreso, `withDeclaredKg` (`disposal-trips.service.ts`) exige kg declarados para todas las entries; el operador puede cambiarlos y quedan con origen `BASCULA`.
- `allocateNetWeight` (`disposal-trips/domain/net-weight-allocation.ts`) reparte el neto en proporción a `declaredKg` y asigna el sobrante de redondeo a la entry más grande. Lo ejecuta `allocateTripNetWeightInTx` (`prisma-disposal-trip.repository.ts`) solo al registrar la salida o al finalizar por descarga. Si alguna entry no tiene `declaredKg`, sale sin repartir y sin avisar (solo posible en viajes antiguos).
- **No existe ningún endpoint para cambiar kg ni el reparto de un viaje `FINALIZADO`.**
- Quién lee el reparto:
  - Reporte de pesajes del portal (`client-portal-reports.service.ts`): `netWeight` = Σ `allocatedNetWeight`; `requestedKg` = Σ **`declaredKg`**; `differenceKg` = neto − solicitado.
  - Avance de solicitud (`waste-request-progress.service.ts`): Σ `allocatedNetWeight` se **guarda** en `WasteRequest.deliveredKg` y `WasteRequestItem.deliveredKg`; también decide cierre de ventanas de entrega y avisos. Solo se recalcula vía `SERVICE_COMPLETION_PORT.onServicesCompleted` (adaptador `WasteRequestCompletionAdapter` → `recomputeForServices`).
  - Ventanas de entrega (`delivery-windows.service.ts`), tiquete PDF y exportación Excel: leen en vivo.
- Permisos: `weighing: ['read', 'registerEntry', 'registerExit']` en `packages/shared/src/access-control.ts`; etiquetas de acciones en `ACTION_LABELS` (`apps/web/src/components/forms/RoleForm.tsx`); `apps/api/src/lib/role-permissions.spec.ts` compara la lista `weighing` de admin y bascula.
- El detalle del viaje en la web está en `apps/web/src/components/WeighingTab.tsx` (`detailTrip`).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Qué se corrige | Los kg **asignados** (`allocatedNetWeight`) de cada entry de un viaje `FINALIZADO` |
| Regla de suma | La suma de lo asignado debe ser exactamente el peso neto del viaje (a 2 decimales) |
| Kg declarados | **No se tocan**: siguen siendo lo que declaró el cliente o el conductor |
| Kg por entry | Mayores a 0 |
| Motivo | Obligatorio |
| Quién puede | Solo `admin` (permiso nuevo `weighing:adjustAllocation`); `bascula` no lo tiene por defecto |
| Marca de "ajustado" en el viaje | No por ahora; el ajuste queda en la auditoría |

## Decisiones adicionales (a validar si no convienen)

- **Todas las entries en cada ajuste**: el operador manda los kg de todas las entries del viaje, cada una una sola vez. Así la regla de suma es verificable y no hay ajustes parciales.
- **Sin reparto proporcional**: se guardan exactamente los kg que escribe el operador (redondeados a 2 decimales).
- **Sin cambios → error**: si todos los kg asignados son iguales a los actuales, se responde 400.
- **Viaje sin repartir** (entries con `allocatedNetWeight` nulo): el ajuste también lo resuelve, porque exige kg en todas las entries.
- **Concurrencia**: si el viaje cambió entre la lectura y el guardado, se responde 409 y hay que recargar.
- **Recalcular avance de solicitudes**: después del ajuste se invoca `SERVICE_COMPLETION_PORT` con el motivo nuevo `AJUSTE_REPARTO`, para que `deliveredKg` de las solicitudes quede al día. Si ese recálculo falla, el ajuste no se revierte; el error queda en el log (mismo comportamiento que al finalizar un viaje).
- **Avisos ya enviados no se revierten**: si un ajuste baja el entregado de una solicitud, las marcas `closeSuggestedAt` / `overageNotifiedAt` ya puestas se mantienen.
- **Motivo**: entre 5 y 500 caracteres.
- **Auditoría**: acción `disposalTrip.allocationAdjusted` con placa, tiquete, neto, motivo y, por entry, kg declarados, asignado anterior y asignado nuevo.
- **Tiquete impreso**: al reimprimir sale el reparto nuevo; el papel ya entregado no cambia.
- **Admin con personalización de rol**: si una organización guardó una personalización del rol `admin` que incluye `weighing`, esa lista reemplaza a la base y no traerá `adjustAllocation` hasta editar el rol en el panel.

## Alcance funcional

### Shared (`packages/shared`)
- `adjustAllocationSchema` y tipo `AdjustAllocation` en `schemas/disposal-trip.ts`.
- Acción `adjustAllocation` en el recurso `weighing` de `customStatement` y `adminPermissions`.

### Backend (`apps/api/src/modules/route-scheduling`)
- Función pura `planAllocationAdjustment` en `disposal-trips/domain/allocation-adjustment.ts`.
- Método `adjustAllocation` en `DisposalTripRepositoryPort` y en `PrismaDisposalTripRepository`.
- Método `adjustAllocation` en `DisposalTripsService`, con auditoría y recálculo de avance.
- Motivo `AJUSTE_REPARTO` en `ServiceCompletionReason` (`domain/ports/service-completion.port.ts`).
- `PATCH /weighing/trips/:id/allocation` en `WeighingController` con `AdjustAllocationDto`.

### Frontend (`apps/web`)
- Etiqueta `adjustAllocation: 'Ajustar reparto'` en `ACTION_LABELS`.
- En el detalle del viaje finalizado de `WeighingTab`, acción "Ajustar reparto" (solo con el permiso) que abre un formulario con una fila por entry (cliente, generador, residuo, kg declarados, kg asignados actuales, kg asignados nuevos), el total contra el neto y el motivo.

## Fuera de alcance
- Corregir cliente, residuo, tratamiento o sitio de disposición de una entry (spec aparte).
- Cambiar el peso de entrada, salida o neto del viaje.
- Ajustar viajes que no estén `FINALIZADO`.
- Marca de "ajustado" en el viaje o en el reporte del portal.
- Bloqueo por liquidación (se agregará cuando exista el módulo de liquidación, `specs/liquidacion_clientes`).
- Revertir avisos de avance ya enviados.
- Escribir pruebas unitarias nuevas.

## Criterios de aceptación
1. Un admin puede ajustar los kg asignados de un viaje `FINALIZADO` con varias entries, y los valores quedan guardados.
2. Si la suma de los kg asignados no es igual al neto del viaje, el ajuste se rechaza con un mensaje que indica ambos valores.
3. Si falta una entry, sobra una, se repite una, o alguna tiene 0 o menos kg, el ajuste se rechaza.
4. Un viaje en `PENDIENTE_INGRESO` o `EN_PLANTA` no se puede ajustar.
5. Si los kg no cambian, el ajuste se rechaza indicando que no hay cambios.
6. Los kg declarados de cada entry no cambian después del ajuste.
7. Sin motivo (o con menos de 5 caracteres), el ajuste se rechaza.
8. El log de auditoría registra el ajuste con motivo y valores anteriores y nuevos.
9. Después del ajuste, el avance (`deliveredKg`) de las solicitudes del viaje refleja los nuevos kg.
10. El reporte de pesajes del portal muestra el nuevo peso del cliente y conserva sus kg solicitados.
11. Un usuario `bascula` no ve la acción y el backend le responde 403.
12. Si dos personas ajustan el mismo viaje a la vez, la segunda recibe 409.
13. En la pantalla de roles, la acción aparece como "Ajustar reparto".
14. Un viaje de otra organización responde 404.

## Archivos impactados (referencia para implementación)
- `packages/shared/src/schemas/disposal-trip.ts`
- `packages/shared/src/access-control.ts`
- `apps/api/src/modules/route-scheduling/domain/ports/service-completion.port.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/domain/allocation-adjustment.ts` (nuevo)
- `apps/api/src/modules/route-scheduling/disposal-trips/domain/ports/disposal-trip.repository.port.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/infrastructure/persistence/prisma-disposal-trip.repository.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/application/disposal-trips.service.ts`
- `apps/api/src/modules/route-scheduling/disposal-trips/infrastructure/http/dto/adjust-allocation.dto.ts` (nuevo)
- `apps/api/src/modules/route-scheduling/disposal-trips/infrastructure/http/weighing.controller.ts`
- `apps/api/src/lib/role-permissions.spec.ts` (ajustar expectativa de admin)
- `apps/web/src/components/forms/RoleForm.tsx`
- `apps/web/src/components/WeighingTab.tsx` y un formulario nuevo en `apps/web/src/components/forms/`

## Pruebas esperadas
- `pnpm check-types` durante la implementación.
- Al final: suite existente de `apps/api` en verde (incluido `role-permissions.spec.ts` ajustado), lint que corre el usuario y las pruebas que el usuario defina.
- Revisión manual del usuario contra los criterios de aceptación 1–14.
