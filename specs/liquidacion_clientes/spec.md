# Liquidación mensual de clientes (fase 1)

## Historia de usuario

Hoy la liquidación de clientes se hace en el sistema legado (Bioger-new): se carga un Excel de báscula, se asocia a mano cada nombre de báscula con un cliente, se reparte el peso en "control de ingreso" y recién ahí se calcula cantidad × tarifa. En Operations360 cada pesaje ya nace con su cliente, residuo, tratamiento y peso neto asignado, así que el área comercial necesita liquidar directamente desde los pesajes: generar la liquidación mensual de cada cliente, revisarla, agregar cobros adicionales y aprobarla, respetando la cartera vencida del cliente.

Esta fase cubre **generar, revisar, ajustar, aprobar y anular**. La facturación contra Siesa y las reglas especiales del legado quedan para fases posteriores (ver fuera de alcance).

## Contexto técnico (estado actual)

- **Pesajes**: `DisposalTrip` (`apps/api/prisma/schema.prisma`) es el viaje a planta: `serviceDate`, `ticketNumber`, `plate`, `vehicleId`, `status` (`PENDIENTE_INGRESO` → `EN_PLANTA` → `FINALIZADO`), `netWeight`. Cada viaje tiene `DisposalTripEntry[]`, una por servicio programado × residuo: `clientId` (string, **nullable y sin FK**), `wasteTypeId`, `treatmentId`, `generatorName`, `allocatedNetWeight` (kg, nullable). El reparto del neto lo hace `route-scheduling/disposal-trips/domain/net-weight-allocation.ts`.
- **Tarifas versionadas**: `ClienteTarifaVersion` guarda por cliente `tipo` (`RESIDUO`/`VEHICULO`), `tarifaResiduoId`, `wasteTypeId`, `tratamientoId`, `measurementUnitId`, `valorAcordado`, `validFrom`/`validUntil`, `supersededAt`/`supersededById`. Se crean desde `ClienteTarifaGeneracion` al aceptar una cotización (`specs/generacion_tarifas_cliente`). `TarifaResiduo` es única por `(organizationId, wasteTypeId, tratamientoId, measurementUnitId)`.
- **Unidades**: `convertQuantity(qty, from, to)` y `unitFactor` en `packages/shared/src/lib/measurement-units.ts`; el factor a kg vive en el atributo `factor_conversion` del parámetro de unidad. Lanza `MeasurementUnitConversionError` si una unidad no tiene factor.
- **Cartera**: `CarteraCheckPort.check(orgId, documentNumber, { fresh })` → `{ found, hasOverdue, checkFailed }` (`waste-requests/domain/ports/cartera-check.port.ts`, adaptador `LocalCarteraCheckAdapter`). Excepción auditada por cliente: `Client.allowOverdueCarteraActions` (+ motivo, fecha, autor). El portal ya aplica la regla "si `!siesaVerified` o `allowOverdueCarteraActions`, no bloquear" (`client-portal-deliveries.service.ts`).
- **Permisos**: recursos y acciones en `packages/shared/src/access-control.ts`, aplicados con `@MemberHasPermission({ permissions: { <recurso>: [...] } })`.
- **Cliente**: `Client` ya trae las banderas del legado (`domiciliary`, `isHospital`, `isRouteSheet`), que esta fase **no** usa.
- No existe ningún modelo, módulo ni pantalla de liquidación.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Periodo | Mes calendario: una liquidación por cliente y mes |
| Fuente de cantidades | `DisposalTripEntry.allocatedNetWeight` de viajes `FINALIZADO`; sin Excel ni asociación manual |
| Tarifa | `ClienteTarifaVersion` tipo `RESIDUO` vigente en la `serviceDate` del viaje |
| Cartera al aprobar | Bloquea si hay cartera vencida, salvo la excepción auditada `allowOverdueCarteraActions` |
| Servicios adicionales | Líneas manuales en borrador (descripción, cantidad, unidad, valor), auditadas |
| Cantidad mínima | Fase 2 |
| Transporte | Fase 2 (incluye cómo repartir un viaje con varios clientes) |
| Domiciliario, hospital, hoja de ruta | Fase 2 |
| Facturación (Siesa / órdenes de servicio) | **Pendiente**: se confirma con facturación si es 1 factura por liquidación o por OS |

## Decisiones adicionales (a validar si no convienen)

- **Estados**: `BORRADOR` → `APROBADA`; `BORRADOR` o `APROBADA` → `ANULADA`. No se borra nada: anular deja trazabilidad y libera los pesajes. `FACTURADA` se agregará con el spec de facturación.
- **Una sola liquidación abierta por cliente y mes**: no puede haber dos `BORRADOR` del mismo cliente y periodo. Sí puede haber más de una `APROBADA` en el mismo mes (**liquidación complementaria**) para pesajes que se finalizaron después de aprobar la primera.
- **Un pesaje se cobra una sola vez**: la línea guarda `disposalTripEntryId` y un índice único parcial sobre las líneas activas (no anuladas) impide liquidar dos veces la misma entry.
- **Fecha de corte**: opcional al generar; por defecto el último día del mes. Solo entran viajes con `serviceDate` dentro del mes y ≤ corte.
- **Sin tarifa o sin conversión → pendiente, no $0 silencioso**: si una entry no tiene versión de tarifa vigente o su unidad no convierte desde kg, la línea queda marcada como pendiente (`pendingReason`) con valor nulo. Una liquidación con líneas pendientes **no se puede aprobar**. Se resuelve creando la tarifa y usando "Recalcular".
- **Varias versiones vigentes para la misma fecha**: se usa la no reemplazada (`supersededAt` nulo); si sigue habiendo más de una, la línea queda pendiente por conflicto.
- **Entries no liquidables** (sin `clientId` o sin `allocatedNetWeight`): no generan línea; se informan en el resumen de generación para que operación las corrija.
- **Recalcular** (solo `BORRADOR`): rehace las líneas de pesaje con los datos y tarifas actuales y conserva las líneas manuales.
- **Copia de valores**: cada línea guarda tarifa, unidad, cantidad y valor calculados. Cambiar una tarifa después no modifica una liquidación ya generada (solo "Recalcular" en borrador).
- **Revisión de cartera al aprobar**: consulta fresca (`fresh: true`). Si `checkFailed`, también bloquea, salvo la excepción del cliente. Un cliente `!siesaVerified` no se bloquea, igual que en el portal. Se guarda una foto del resultado y si se usó la excepción.
- **Generación sin fallos silenciosos**: se genera un cliente por transacción; el resultado lista clientes creados, omitidos (con motivo) y con error. Un error en un cliente no detiene a los demás y siempre se reporta.
- **Cálculo único**: una función pura de dominio sin Prisma calcula las líneas; la pantalla solo muestra lo que devuelve el backend.
- **Permisos**: recurso nuevo `liquidation` con acciones `read`, `generate`, `update` (recalcular y líneas manuales), `approve`, `annul`.
- **Auditoría**: generar, recalcular, cambiar líneas manuales, aprobar (con foto de cartera) y anular (con motivo) quedan en el log de auditoría.
- **Multiorganización**: todo filtrado por `organizationId`; no hay NIT fijo en el código.

## Alcance funcional

### Backend (`apps/api/src/modules/bioger-360/liquidations`)
- Modelos Prisma `Liquidation` y `LiquidationLine` + enums, con su migración.
- Función de dominio `calcularLiquidacion` (pura): entries + versiones de tarifa + unidades → líneas y pendientes.
- `LiquidationsService`: `generar`, `recalcular`, `agregar/editar/eliminar línea manual`, `aprobar`, `anular`, `listar`, `detalle`.
- Puertos: repositorio de liquidaciones, lectura de entries liquidables, lectura de versiones de tarifa, cartera (se reutiliza `CARTERA_CHECK_PORT`).
- `LiquidationsController` REST con permisos `liquidation:*`.

### Shared (`packages/shared`)
- Schemas Zod de liquidación, línea, DTOs de generar / línea manual / anular y resumen de generación.
- Recurso `liquidation` en `access-control.ts` y su asignación a roles.

### Frontend (`apps/web`)
- Ruta `/liquidations`: tabla filtrable por periodo, cliente y estado; botón "Generar liquidaciones".
- Diálogo de generación: mes, fecha de corte, clientes (todos o seleccionados); muestra el resumen del resultado.
- Detalle de liquidación: cabecera (cliente, periodo, estado, total), líneas de pesaje agrupadas por residuo + tratamiento, líneas pendientes resaltadas, líneas manuales, acciones según estado y permiso.
- Entrada en la navegación de Bioger 360.

## Fuera de alcance
- Facturación: cruce con `FacturasCliente` de Siesa, órdenes de servicio, estado `FACTURADA`. Spec aparte cuando facturación confirme el modelo.
- Cantidad mínima, transporte (`ClienteTarifaVehiculo`), domiciliario, hospital y hoja de ruta.
- PDF de la liquidación, exportación a Excel y envío al cliente.
- Vista en el portal del cliente.
- Migrar liquidaciones históricas desde Bioger-new.
- Cambios en `disposal-trips`, en el reparto de peso o en la generación de tarifas.

## Criterios de aceptación
1. Al generar un mes, cada cliente con pesajes `FINALIZADO` sin liquidar en ese mes obtiene una liquidación `BORRADOR` con una línea por entry.
2. El valor de cada línea es `cantidad en unidad de la tarifa × valorAcordado` de la versión vigente en la fecha del viaje.
3. Un pesaje ya incluido en una liquidación activa no vuelve a entrar en otra.
4. Una entry sin tarifa vigente o con unidad no convertible aparece como pendiente, con su motivo, y la liquidación no se puede aprobar.
5. Las entries sin cliente o sin peso asignado aparecen en el resumen de generación y no generan línea.
6. Si ya hay un `BORRADOR` del cliente para ese mes, la generación lo omite e indica que se use "Recalcular".
7. "Recalcular" actualiza las líneas de pesaje con las tarifas actuales y conserva las manuales.
8. En `BORRADOR` se pueden agregar, editar y eliminar líneas manuales; en otro estado no.
9. Aprobar un cliente con cartera vencida se rechaza con un mensaje claro, salvo que tenga la excepción activa; en ese caso se aprueba y queda registrado.
10. Anular exige motivo y libera los pesajes para una nueva liquidación.
11. Tras aprobar un mes, los pesajes que se finalicen después se pueden liquidar en una liquidación complementaria del mismo mes.
12. Un error en un cliente durante la generación no detiene a los demás y aparece en el resumen.
13. Un usuario sin el permiso correspondiente no ve la acción y el backend la rechaza con 403.
14. Todo queda aislado por organización.

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/schema.prisma` + migración nueva
- `apps/api/src/modules/bioger-360/liquidations/**` (nuevo)
- `apps/api/src/app.module.ts` (registrar módulo)
- `packages/shared/src/access-control.ts`
- `packages/shared/src/` (schemas de liquidación, nuevo archivo + export)
- `apps/web/src/routes/liquidations*.tsx` (nuevo) y la navegación

## Pruebas esperadas
- Unitarias de `calcularLiquidacion`: conversión de unidades, versión vigente por fecha, versiones reemplazadas, conflicto, sin tarifa, unidad sin factor, redondeo.
- Unitarias del servicio: borrador duplicado, complementaria, recalcular conserva manuales, aprobar con y sin cartera vencida / excepción / `checkFailed` / `!siesaVerified`, anular libera pesajes, error aislado por cliente.
- `pnpm check-types`, `pnpm lint` y `pnpm test` en `apps/api`; `check-types` y `lint` en `apps/web`.
- Verificación manual de UI por parte del usuario con un mes de pesajes reales en QA.
