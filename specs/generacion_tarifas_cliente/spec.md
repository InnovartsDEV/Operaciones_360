# Generación de tarifas del cliente desde la cotización aceptada (validación, trazabilidad y versiones)

## Historia de usuario

Cuando un cliente aprueba y firma el contrato y la propuesta comercial, el sistema debe registrar automáticamente las tarifas acordadas para ese cliente. Esta especificación cubre tres puntos de la historia que hoy no se cumplen:

- **Validación de información (punto 5):** si la propuesta tiene información incompleta o inconsistente para crear una tarifa, el sistema debe informar los datos pendientes y no crear registros incompletos.
- **Trazabilidad (punto 7):** cada tarifa generada debe conservar la referencia del cliente, el contrato, la propuesta comercial de origen, la fecha de generación y el usuario o proceso que la registró.
- **Modificaciones comerciales (punto 9):** una nueva propuesta aprobada que cambie tarifas debe generar nuevas tarifas respetando la vigencia acordada, sin alterar lo histórico.

Fuera de esta especificación: la confirmación del proceso (punto 10: aviso al comercial, vista de pendientes, cierre de la revisión) y la liquidación.

## Contexto técnico (estado actual)

- `applyClientDecision` (`waste-requests.service.ts`) acepta la cotización desde el portal y llama a `acceptQuote` (`prisma-waste-request.repository.ts`), que en una transacción hace upsert de `ClienteTarifaResiduo`/`ClienteTarifaVehiculo` solo para valores negociados (precio de lista → no crea fila o limpia `negotiatedValue`), con `validFrom` = el más antiguo entre el existente y hoy, y `validUntil = null`. El valor anterior se sobrescribe.
- Antes de aceptar, `ClientPortalService.respond` exige los documentos requeridos, incluido `CONTRATO_FIRMADO` (`QuoteAuthorizationDocumentsService.assertRequiredUploaded`).
- La auditoría `clientTariff.negotiatedFromQuote` guarda cliente, solicitud, folio y actor, fuera de la transacción y sin vínculo en la tarifa.
- `prepareQuote` (vista previa y envío) no exige en backend que todos los ítems tengan tarifa ni que haya tarifa de vehículo cuando `requiresTransport`. La pantalla de cotización bloquea solo los ítems sin tarifa.
- Lo pactado queda en la solicitud al cotizar: `WasteRequestItem.tariffValue`/`listTariffValue`/`tarifaResiduoId` y `WasteRequest.vehicleTariffValue`/`listVehicleTariffValue`/`tarifaVehiculoId`. Vigencia del contrato: `WasteRequest.contractStartDate`/`contractEndDate` (obligatorias en `quoteContractSchema`).
- Documentos de origen (`WasteRequestDocument.documentKind`): `COTIZACION` y `CONTRATO` generados por el Template Engine (`templateCode` no nulo) y `CONTRATO_FIRMADO` subido por el cliente.
- Una solicitud se acepta una sola vez: tras aceptar pasa a `PROGRAMADA` (pendiente de programación) o `PENDIENTE_CREACION_SIESA`; no se puede volver a cotizar. Renegociar = solicitud y cotización nuevas.
- Proyecto sin producción: datos desechables, sin backfill.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Integración | Aditiva. No se modifican `acceptQuote`, `ClienteTarifaResiduo/Vehiculo`, la auditoría actual ni la pantalla de tarifas. Solo se agregan llamadas en `applyClientDecision` y `prepareQuote` |
| Fuente de la verdad | Lo firmado: los valores guardados en la solicitud al cotizar. El estado posterior del catálogo de tarifas no cambia lo pactado |
| Aceptación del cliente | Nunca se bloquea por tarifas. El cliente no ve nada de este proceso |
| Pendiente de revisión | Solo por información faltante. No cambia valores ni agrega cobros. Lo atiende el comercial (punto 10) |
| Vigencia | Las fechas del contrato se guardan solo en el historial nuevo. `ClienteTarifa*` sigue como hoy |
| Duplicados | Una generación por solicitud (`wasteRequestId` único). Reejecutar devuelve la existente |
| Renegociación | Nueva solicitud aceptada → nueva generación y nuevas versiones que reemplazan a las anteriores del mismo cliente y tarifa |

## Decisiones adicionales (a validar si no convienen)

- **Validación al cotizar (422):** además de lo ya validado, `prepareQuote` exige: todos los ítems con tarifa y valor > 0; tarifa de vehículo con valor > 0 si `requiresTransport`; tarifas de residuo y vehículo existentes, no eliminadas, `ACTIVA` y no vencidas. El comercial corrige editando la solicitud antes de cotizar.
- **Aviso en pantalla de cotización:** `WasteRequestQuoteForm` muestra "Sin tarifa de transporte" y deshabilita "Previsualizar" cuando `requiresTransport` y no hay tarifa de vehículo, igual que hoy con los ítems sin tarifa.
- **Validación al aceptar (no bloquea):** marca `PENDIENTE_REVISION` si falta: tarifa o valor en algún ítem, tarifa de vehículo con transporte, cotización generada, contrato generado, contrato firmado o fechas del contrato. El estado del catálogo no se valida al aceptar.
- **Ítems incompletos:** no generan versión; quedan en `pendientes`. Los completos sí generan versión aunque la generación quede pendiente.
- **Sin fechas de contrato:** versión con `validFrom` = fecha de aceptación (Bogotá) y `validUntil` nulo, y la generación queda pendiente.
- **Misma tarifa en varios ítems:** una sola versión (los valores ya son iguales por la validación existente).
- **Reemplazo:** al crear una versión, las versiones previas no reemplazadas del mismo cliente, tipo y tarifa que se crucen con la nueva vigencia (`validUntil` nulo o ≥ nuevo `validFrom`) quedan con `supersededAt`, `supersededById` y `validUntil` = nuevo `validFrom` − 1 día. Si ese valor queda antes de su `validFrom`, la versión nunca estuvo vigente y se conserva solo como historia.
- **Fallo del registro:** se registra en log (`warn`) y la aceptación sigue. El reintento manual y su endpoint van en el punto 10.
- **Origen (`source`):** `PORTAL_ACEPTACION`. `actorUserId` = usuario del portal que aceptó.

## Alcance funcional

### 1. Modelo
- `ClienteTarifaGeneracion` (`cliente_tarifa_generacion`), una por solicitud aceptada:
  - `organizationId`, `clientId`, `wasteRequestId` (único), `folio`.
  - `cotizacionDocumentId`, `contratoDocumentId`, `contratoFirmadoDocumentId` (nullables, `SetNull`).
  - `contractStartDate`, `contractEndDate` (copiados de la solicitud).
  - `status` (`GENERADA` | `PENDIENTE_REVISION`), `pendientes Json` (`[{ code, itemId?, message }]`).
  - `source`, `actorUserId`, `createdAt`.
- `ClienteTarifaVersion` (`cliente_tarifa_version`), una por tarifa de cada generación, solo inserción salvo los campos de reemplazo:
  - `generacionId`, `organizationId`, `clientId`, `tipo` (`RESIDUO` | `VEHICULO`).
  - `tarifaResiduoId` o `tarifaVehiculoId` (exactamente uno, `CHECK` en SQL), `clienteTarifaResiduoId`/`clienteTarifaVehiculoId` (fila actual si existe).
  - Copia: `wasteTypeId`, `tratamientoId`, `measurementUnitId` (residuo) o `vehicleTypeId` (vehículo).
  - `valorLista`, `valorNegociado` (nulo si igual a lista), `valorAcordado`.
  - `validFrom`, `validUntil`, `supersededAt`, `supersededById`, `createdAt`.

### 2. Validación
- Función de dominio pura que recibe la solicitud (y, al cotizar, el estado del catálogo y los ítems con sus valores editados) y devuelve `pendientes` + entradas completas.
- Códigos: `ITEM_SIN_TARIFA`, `TRANSPORTE_SIN_TARIFA`, `TARIFA_RESIDUO_NO_DISPONIBLE`, `TARIFA_VEHICULO_NO_DISPONIBLE` (solo al cotizar), `SIN_COTIZACION`, `SIN_CONTRATO`, `SIN_CONTRATO_FIRMADO`, `SIN_VIGENCIA_CONTRATO` (solo al aceptar).

### 3. API
- `prepareQuote`: si hay pendientes → 422 con el mensaje `No se puede cotizar: <pendiente 1>; <pendiente 2>.`
- `ClientTariffGenerationService.registerFromAcceptance(wasteRequest, actorUserId)`: idempotente; arma generación y versiones y las guarda en una transacción junto con el reemplazo de versiones previas.
- `applyClientDecision`: llama al servicio después de cada `acceptQuote` (cliente verificado y no verificado), dentro de `try/catch`.

### 4. Web
- `WasteRequestQuoteForm.tsx`: aviso y bloqueo por transporte sin tarifa (ver decisiones adicionales).

## Fuera de alcance
- Punto 10: avisos al comercial, vista de generaciones pendientes, cierre de la revisión (`REVISADA`), endpoint de reintento.
- Liquidación y la consulta del valor vigente por fecha.
- Cambios a `acceptQuote`, a `ClienteTarifa*` o a su vigencia actual.
- Guardar en `ClienteTarifa*` las tarifas a precio de lista (punto 3). Sí quedan en `ClienteTarifaVersion`.
- Backfill de solicitudes ya aceptadas.

## Criterios de aceptación
1. Cotizar una solicitud con un ítem sin tarifa, con transporte sin tarifa de vehículo o con una tarifa inactiva, eliminada o vencida responde 422 con la lista de pendientes y no genera documentos.
2. Al aceptar una cotización completa se crea una generación `GENERADA` con referencias a cotización, contrato y contrato firmado, fechas del contrato, actor y fecha, y una versión por tarifa con lista, negociado, acordado y vigencia del contrato.
3. Las tarifas aceptadas a precio de lista también generan versión (`valorNegociado` nulo).
4. Si al aceptar falta información, la aceptación termina igual, la generación queda `PENDIENTE_REVISION` con sus pendientes y los ítems incompletos no tienen versión.
5. Ejecutar el registro dos veces para la misma solicitud no crea otra generación ni versiones.
6. Aceptar una nueva solicitud del mismo cliente con la misma tarifa crea una versión nueva y cierra la anterior (`validUntil`, `supersededAt`, `supersededById`); los valores de la solicitud anterior no cambian.
7. `ClienteTarifaResiduo/Vehiculo` y la auditoría actual se comportan igual que antes.
8. Si el registro falla, la aceptación del cliente no falla.

## Archivos impactados
- `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<timestamp>_client_tariff_generation/migration.sql`
- `packages/shared/src/entities/client-tariff-generation.ts` (tipos y códigos), `packages/shared/src/index.ts`
- `apps/api/src/modules/bioger-360/waste-requests/domain/tariff-generation.ts`
- `apps/api/src/modules/bioger-360/waste-requests/domain/ports/client-tariff-generation.repository.port.ts`
- `apps/api/src/modules/bioger-360/waste-requests/infrastructure/persistence/prisma-client-tariff-generation.repository.ts`
- `apps/api/src/modules/bioger-360/waste-requests/application/client-tariff-generation.service.ts`
- `apps/api/src/modules/bioger-360/waste-requests/application/waste-requests.service.ts` (llamadas en `prepareQuote` y `applyClientDecision`)
- `apps/api/src/modules/bioger-360/waste-requests/waste-requests.module.ts`
- `apps/web/src/components/forms/WasteRequestQuoteForm.tsx`
- `CLAUDE.md` (Quote flow / Data model)

## Verificación
- Sin specs nuevos; se ajustan fixtures existentes si cambian constructores.
- `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
- Revisión manual: cotizar con datos faltantes (422), aceptar completa (`GENERADA`), aceptar con documento faltante (`PENDIENTE_REVISION`), segunda solicitud del mismo cliente (reemplazo), consultas SQL sobre las tablas nuevas.
