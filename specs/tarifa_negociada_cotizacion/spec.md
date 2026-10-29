# Tarifa negociada en la cotización

## Contexto

Hoy, al crear una solicitud, `resolveItemPricing`/`resolveAggregate` (`waste-requests.service.ts`) resuelven la tarifa de cada residuo (`TarifaResiduo`) y la de transporte (`TarifaVehiculo`) contra `findSelectable`: primero las asignadas al cliente (`cliente_tarifa_residuo` / `cliente_tarifa_vehiculo`, con `negotiatedValue` si existe) y si no hay, las generales. El resultado se guarda como copia:

- `WasteRequestItem.tariffValue` (valor unitario) y `lineValue` (cantidad convertida × valor), más `tarifaResiduoId` (FK).
- `WasteRequest.tarifaVehiculoId` (FK), `vehicleTariffValue`, `tripsCount`, `transportValue`.
- El total (`tariffValue` de la solicitud) no es columna: el repositorio lo suma al leer.

Al cotizar (`generateQuote`), el comercial escribe un total libre en `WasteRequestQuoteForm` (precargado con el total calculado) que se guarda en `quotedValue`. No hay forma de negociar el valor unitario por residuo ni por viaje, el desglose del correo/portal puede no cuadrar con `quotedValue`, y lo negociado no queda en el cliente para la próxima solicitud.

`ClienteTarifaResiduo` y `ClienteTarifaVehiculo` ya tienen `negotiatedValue`, `validFrom`, `validUntil`, y la ficha del cliente (`ClientTariffsForm.tsx`) ya los muestra y edita.

## Objetivo

El comercial negocia, al cotizar, el valor unitario de cada residuo y el valor por viaje del transporte. Ese valor es un **dato espejo** guardado en la solicitud (número editable, no FK). Cuando el cliente acepta la cotización, cada valor que difiere del de lista queda en el cliente como su tarifa negociada, y las solicitudes siguientes de ese cliente arrancan con ese valor.

## Decisiones

1. **Valor de lista congelado.** `WasteRequestItem` agrega `listTariffValue` (`Decimal(14,2)`, nullable) y `WasteRequest` agrega `listVehicleTariffValue` (`Decimal(14,2)`, nullable): valor de la tarifa de lista (`TarifaResiduo.value` / `TarifaVehiculo.value`, sin negociación) al momento de resolver la tarifa. No se editan.
2. **Valor aplicado = espejo editable.** `WasteRequestItem.tariffValue` y `WasteRequest.vehicleTariffValue` siguen siendo el valor aplicado. Al crear la solicitud valen lo que devuelva `findSelectable` (negociado del cliente si existe, si no el de lista). El comercial los edita al cotizar. Las FK `tarifaResiduoId`/`tarifaVehiculoId` se conservan solo como referencia de origen (para saber qué tarifa del cliente actualizar); el valor nunca se lee de la FK después de creada la solicitud.
3. **Dinero en `Decimal(14,2)`,** igual que el resto de valores monetarios (no `float`), manejado como `number` en API y web.
4. **Negociación al cotizar.** `generateQuote` acepta, además de lo actual, `items: { itemId, tariffValue }[]` y `vehicleTariffValue?`. Solo para ítems que tienen `tarifaResiduoId` y transporte con `tarifaVehiculoId`. Recalcula `lineValue` (con la misma conversión de unidades), `transportValue` y el total.
5. **Total cotizado: suma + ajuste.** El total sugerido es la suma de subtotales + transporte. El comercial puede dejarlo o escribir otro total. Se guarda `quotedValue` (lo que paga el cliente). La diferencia `quotedValue − total calculado` se muestra como línea **"Ajuste comercial"** en el desglose (`QuoteBreakdown.adjustment`) para que correo y portal siempre cuadren. Si hay ajuste, las observaciones de la cotización son obligatorias.
6. **Propagación al cliente al aceptar.** En `applyClientDecision` con `ACEPTADA_CLIENTE` (verificado o no), por cada ítem con `tarifaResiduoId` cuyo `tariffValue` ≠ `listTariffValue`: upsert de `ClienteTarifaResiduo(clientId, tarifaResiduoId)` con `negotiatedValue = tariffValue`, `validFrom = hoy`, `validUntil = null`. Igual para transporte en `ClienteTarifaVehiculo`. Si el valor aplicado es igual al de lista y el cliente tenía un negociado previo para esa tarifa, se deja `negotiatedValue = null` (vuelve a lista). Un rechazo no escribe nada en el cliente.
7. **Sin vencimiento.** La tarifa negociada rige hasta que se edite o quite desde la ficha del cliente.
8. **Ítems repetidos.** Si dos ítems de la misma solicitud usan la misma `tarifaResiduoId` con valores distintos, `generateQuote` responde 400: el valor negociado por tarifa debe ser único dentro de la cotización.
9. **Permiso nuevo** `wasteRequest:negotiateTariff` en `customStatement`, otorgado a `admin` y `comercial`. Sin él, `generateQuote` rechaza valores unitarios distintos a los actuales (403) pero sigue permitiendo cotizar.
10. **Auditoría.** `generateQuote` ya está auditado; el registro debe incluir valores antes/después por ítem. La propagación al cliente se audita como `ClienteTarifaResiduo`/`ClienteTarifaVehiculo`.
11. **Validaciones.** Valor negociado > 0. Recalcular siempre en el servidor; el total que envía la web es solo `quotedValue`.
12. **Re-cotización.** Si la solicitud vuelve a `PENDIENTE_COTIZACION` (rechazo y reapertura), conserva los valores negociados de la cotización anterior como punto de partida.
13. **Incremento anual** (`annualIncreasePercent`): fuera de alcance, no se aplica ni a lista ni a negociado.
14. **Datos existentes.** La migración copia `listTariffValue = tariffValue` y `listVehicleTariffValue = vehicleTariffValue` en registros existentes (no hay forma de saber si eran negociados).

## Superficies

- **API:** `schema.prisma` + migración; `waste-requests.service.ts` (`resolveItemPricing`/`resolveAggregate` guardan lista, `generateQuote`, `applyClientDecision`); repositorio (`updateItemsPricing` o equivalente); `quote-breakdown.ts` (`listValue`, `isNegotiated`, `adjustment`); `generateQuoteSchema` en `@repo/shared`; `access-control.ts`; repositorios de tarifas de cliente (upsert); notificaciones (correo de cotización con desglose).
- **Web:** `WasteRequestQuoteForm.tsx` (tabla editable: residuo, cantidad, unidad, valor lista, valor negociado, subtotal; transporte; total sugerido, total cotizado, ajuste, observaciones); detalle de solicitud y portal (`PortalQuoteDocumentsSection`/detalle) muestran desglose con negociado y ajuste; `ClientTariffsForm` ya muestra el negociado.
- **AI tools:** las que lean `quotedValue`/desglose siguen funcionando; sin herramienta nueva.

## Fuera de alcance

- Incremento anual automático.
- Negociar desde el portal por parte del cliente.
- Historial de versiones de la tarifa negociada (más allá de la auditoría).

## Criterios de aceptación

- Al crear una solicitud se guardan valor de lista y valor aplicado por ítem y transporte.
- El comercial con permiso edita valores unitarios y por viaje al cotizar; subtotales, transporte y total se recalculan en servidor y en pantalla.
- `quotedValue` puede diferir del total; el desglose muestra la línea de ajuste y siempre cuadra.
- Al aceptar el cliente, los valores negociados quedan en `ClienteTarifaResiduo`/`ClienteTarifaVehiculo` sin vencimiento y la siguiente solicitud del cliente arranca con ellos.
- Un rechazo no modifica las tarifas del cliente.
- Cambiar la tarifa de lista o la negociada no altera solicitudes ya cotizadas.
- `pnpm check-types`, `pnpm lint` y la suite existente pasan; `prisma migrate diff` sin drift.
