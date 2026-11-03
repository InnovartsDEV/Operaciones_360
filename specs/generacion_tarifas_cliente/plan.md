# Plan de implementación — Generación de tarifas del cliente desde la cotización aceptada

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Claude implementa cada tarea directamente (sin subagentes).
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes).
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas".
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Validación con nest-zod + schemas de `@repo/shared`.
- Sin specs nuevos: verificación con tipos, lint, suite existente y revisión manual.
- Tras cambiar `packages/shared`: rebuild y, si web no refleja, borrar `apps/web/node_modules/.vite`.
- La migración la aplica el usuario.
- **No modificar** `acceptQuote`, `ClienteTarifaResiduo/Vehiculo`, `recordNegotiatedTariffs` ni la pantalla de tarifas.

## Decisiones adicionales (plan)

- Todo vive en el submódulo `waste-requests` (dominio, puerto, adaptador Prisma, servicio), porque depende de la solicitud y sus documentos; evita dependencia circular con `tariffs`.
- La función de validación es pura y se usa en dos modos: `quote` (incluye estado del catálogo) y `acceptance` (incluye documentos y fechas del contrato).
- El servicio obtiene documentos con `WasteRequestDocumentRepositoryPort.findByWasteRequest`; la cotización y el contrato son los de `templateCode` no nulo y `documentKind` `COTIZACION`/`CONTRATO`; el firmado es `CONTRATO_FIRMADO`.
- Unidad, tipo de residuo y tratamiento de la versión salen de `TarifaResiduo`; tipo de vehículo de `TarifaVehiculo`.
- Carrera por `wasteRequestId` único: `P2002` → se devuelve la generación existente.
- Fechas en Bogotá con `bogotaTodayDate()` y aritmética de fecha (−1 día) sobre `@db.Date`.

---

## Fase 1 — Datos y contratos compartidos

- [x] **T1. Schema Prisma + migración**
  - Enums `ClienteTarifaGeneracionStatus` (`GENERADA`, `PENDIENTE_REVISION`) y `ClienteTarifaTipo` (`RESIDUO`, `VEHICULO`).
  - Modelos `ClienteTarifaGeneracion` y `ClienteTarifaVersion` con relaciones (`Client`, `WasteRequest`, `WasteRequestDocument` `SetNull`, `TarifaResiduo`/`TarifaVehiculo` `Restrict`, `ClienteTarifa*` `SetNull`, autorrelación `supersededBy`) e índices `(clientId, tipo, tarifaResiduoId)`, `(clientId, tipo, tarifaVehiculoId)`, `generacionId`.
  - Migración con `CHECK` de exactamente una tarifa por versión.
  - `prisma validate` + `prisma generate`.
  - Hecho cuando: el cliente Prisma expone ambos modelos y la migración está lista para aplicar.
  - Notas: migración `20261103120000_client_tariff_generation` generada con `migrate diff` contra el schema anterior (solo `CREATE`/`ADD CONSTRAINT` sobre tablas nuevas) + `CHECK cliente_tarifa_version_tarifa_check` (tipo coherente con exactamente una tarifa). En modelos existentes solo se agregaron campos de relación inversa de Prisma (`Client`, `WasteRequest`, `WasteRequestDocument`, `TarifaResiduo`, `TarifaVehiculo`, `ClienteTarifaResiduo`, `ClienteTarifaVehiculo`), sin cambios en BD. Snapshots `wasteTypeId`/`tratamientoId`/`measurementUnitId`/`vehicleTypeId` sin FK. `prisma validate`, `prisma generate` y `tsc` de api OK. **Pendiente: la aplica el usuario** (`prisma migrate dev` o `deploy`).

- [x] **T2. Shared: tipos y códigos**
  - `entities/client-tariff-generation.ts`: códigos de pendiente, tipo `TariffGenerationPending`, tipos de generación y versión, mensajes por código.
  - Export en `index.ts`; rebuild.
  - Hecho cuando: shared compila y exporta los tipos.
  - Notas: exporta `TARIFF_GENERATION_PENDING_CODES` + `TARIFF_GENERATION_PENDING_MESSAGE` (8 códigos), `CLIENT_TARIFF_GENERATION_STATUSES` + `_STATUS_LABEL`, `CLIENT_TARIFF_KINDS`, `CLIENT_TARIFF_GENERATION_SOURCES` (`PORTAL_ACEPTACION`) y los tipos `TariffGenerationPending` (`code`, `itemId`, `message`), `ClientTariffGeneration`, `ClientTariffVersion` (fechas como string, decimales como number; campos con los mismos nombres del schema). `pnpm build` OK y exportaciones verificadas desde `dist`. Shared no tiene ESLint propio.

---

## Fase 2 — API

- [x] **T3. Validador de dominio**
  - `domain/tariff-generation.ts`: `validateTariffGeneration(input, mode)` → `{ pendientes, residuos, vehiculo }`; agrupa ítems por `tarifaResiduoId`; calcula `valorNegociado` (nulo si igual a lista).
  - Hecho cuando: compila y cubre los códigos del spec por modo.
  - Notas: firma `validateTariffGeneration(request, check)`; `request` es un `Pick` de `WasteRequest`/`WasteRequestItem` (sirve con la solicitud proyectada de `prepareQuote`); `check` es unión discriminada `quote` (ids de tarifas no disponibles, los calcula quien llama) / `acceptance` (flags de documentos + fechas del contrato). Mensajes de ítem con prefijo del nombre del residuo. La tarifa de vehículo solo genera pendiente si `requiresTransport`; si existe y es válida se incluye igual (mismo criterio que `negotiatedClientTariffs`). `valorNegociado` = acordado cuando la lista es nula. Fin < inicio también cuenta como `SIN_VIGENCIA_CONTRATO` (mensaje en shared ajustado a "…válidas."). `tsc` + `eslint` OK; 5 casos verificados con script temporal en scratchpad (sin spec nuevo).

- [x] **T4. Validación al cotizar**
  - En `prepareQuote`, tras `resolveQuotePricing`: proyecta ítems con valores editados, consulta estado de las tarifas (`deletedAt`, `status`, `expiresAt`) y si hay pendientes lanza 422 con el mensaje unido.
  - Hecho cuando: vista previa y envío responden 422 con los casos del criterio 1; cotizaciones válidas sin cambio.
  - Notas: una línea en `prepareQuote` (`await this.assertQuoteTariffsComplete(projected)`, justo después de `projectQuote`, antes de armar el input del TE) + método privado nuevo. Usa la solicitud proyectada, así que valida con los valores negociados del body. Tarifa no encontrada cuenta como no disponible. Mensaje: `No se puede cotizar: <m1>; <m2>.` (sin punto final de cada mensaje). Como `prepareQuote` corre antes de llamar al TE en vista previa y envío, no se generan documentos ni cambia el estado. ~~La pantalla ya muestra `prepare.error` en línea, sin cambios de front.~~ Corregido en T9: el web solo muestra mensajes de la lista blanca `SAFE_MESSAGE_PATTERNS` (`apps/web/src/lib/i18n-errors.ts`); se agregó `/^No se puede cotizar: /` (antes salía "Revisa los datos ingresados en el formulario."). `tsc`, `eslint` y `jest src/modules/bioger-360/waste-requests` (160 tests) OK; no hay specs que ejerciten la cotización.

- [x] **T5. Puerto y repositorio**
  - Puerto `CLIENT_TARIFF_GENERATION_REPOSITORY`: `findByWasteRequest`, `create(generation, versions)`.
  - Adaptador Prisma: transacción que inserta la cabecera, por cada versión cierra las previas cruzadas (`supersededAt`, `supersededById`, `validUntil`) e inserta la nueva; `P2002` → devuelve la existente.
  - Hecho cuando: compila y respeta la regla de reemplazo.
  - Notas: entidad de dominio `domain/entities/client-tariff-generation.entity.ts` (fechas `Date`, decimales `number`). `create` devuelve `{ generation, versions, created }`; si ya existe la generación (consulta previa o `P2002` por carrera) devuelve la existente con `created: false`. Por cada versión: inserta y luego `updateMany` sobre las previas del mismo cliente/tipo/tarifa con `supersededAt` nulo y `validUntil` nulo o ≥ nuevo `validFrom` (excluye la recién creada). `validUntil` = `validFrom` − 1 día en UTC (fechas `@db.Date` a medianoche UTC, igual que `bogotaTodayDate`). Binding agregado en `waste-requests.module.ts` (adelantado de T6). `tsc` + `eslint` OK. **Pendiente probar contra BD** cuando el usuario aplique la migración (en T6 o T9).

- [x] **T6. Servicio e integración en la aceptación**
  - `ClientTariffGenerationService.registerFromAcceptance(wasteRequest, actorUserId)`: idempotente; resuelve documentos, tarifas (unidad/tipo/tratamiento/tipo de vehículo) y filas `ClienteTarifa*` actuales; valida en modo `acceptance`; arma vigencia; guarda.
  - Registro en `waste-requests.module.ts`.
  - `applyClientDecision`: llamada tras cada `acceptQuote` dentro de `try/catch` con `logger.warn`.
  - Hecho cuando: aceptar crea la generación y las versiones; un fallo forzado no rompe la aceptación.
  - Notas: servicio en `application/client-tariff-generation.service.ts`. Documentos: el último `COTIZACION`/`CONTRATO` con `templateCode` (generados por el TE) y el último `CONTRATO_FIRMADO`. Vigencia: fechas del contrato si son válidas; si no, `validFrom` = hoy (Bogotá) y `validUntil` nulo. Si la tarifa del catálogo ya no existe en la tabla, el ítem pasa a pendiente (`ITEM_SIN_TARIFA` / `TRANSPORTE_SIN_TARIFA`) en vez de perderse. En `WasteRequestsService`: dependencia nueva al final del constructor, helper privado `registerClientTariffGeneration` (try/catch + `logger.warn`) y una llamada después de `recordNegotiatedTariffs` en cada rama de aceptación (cliente nuevo y verificado). Fixtures: 3 `new WasteRequestsService(...)` de `waste-requests.service.spec.ts` con un `{} as never` más. `tsc` OK, `jest src/modules/bioger-360` 277 tests OK. `eslint` del módulo solo marca un error de formato previo en `prisma-waste-request.repository.ts:404` (no tocado). **Pendiente probar contra BD** cuando se aplique la migración.

---

## Fase 3 — Web y cierre

- [x] **T7. Aviso de transporte sin tarifa en la cotización**
  - `WasteRequestQuoteForm.tsx`: si `requiresTransport` y no hay tarifa de vehículo, aviso "Sin tarifa de transporte" y "Previsualizar" deshabilitado.
  - Hecho cuando: el comercial no puede previsualizar sin tarifa de transporte.
  - Notas: `missingTransportTariff = requiresTransport && !hasVehicleTariff` se suma a `isValueValid` (deshabilita "Previsualizar" y corta `handleSubmit`). Alerta arriba ("…no tiene tarifa de transporte. Edita la solicitud y elige la tarifa de transporte antes de cotizar.", igual estilo que la de residuos sin tarifa) y fila "Transporte" con badge "Sin tarifa de transporte" en la lista de tarifas. `WasteRequestEditForm` ya permite elegir `tarifaVehiculoId`. `tsc -b` + `eslint` del archivo OK.

- [x] **T8. Documentación y verificación**
  - `CLAUDE.md`: Quote flow / Data model con las tablas nuevas y el registro al aceptar.
  - `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
  - Hecho cuando: todo pasa.
  - Notas: `CLAUDE.md`: modelos nuevos en Data model (Bioger 360) y viñeta "Client tariff generation" bajo Client decision. `pnpm check-types` solo cubre `@repo/shared` (api/web no tienen ese script): OK; `tsc` de api y `tsc -b` de web ya verificados en T6/T7. `pnpm --filter api test`: 80 suites, 994 tests OK. `pnpm lint` falla por errores **previos** en archivos no tocados (web: 23 errores en `ui/map.tsx`, `waste-requests.tsx`, `parameters.tsx`, etc.; api: 55 errores en `Auth.ts`, `main.ts`, `prisma-waste-request.repository.ts`, etc.); los archivos de este spec pasan `eslint` sin errores. Lint de api corrido sin `--fix` para no reformatear archivos ajenos.

- [x] **T9. Revisión manual (usuario)**
  - Casos del criterio de aceptación 1–8 del spec.
  - Notas (2026-11-03, navegador + consultas SQL, cliente QA GARCIA GUARDO con portal `qa+portal-garcia@bioger.test`):
    - Criterio 1 OK: RCH-00067 sin tarifa de transporte → aviso + "Previsualizar" deshabilitado; API preview → 422 con tarifa de residuo inactiva/eliminada + transporte sin tarifa; con la tarifa inactiva la pantalla muestra "No se puede cotizar: …" (tras el arreglo de `i18n-errors.ts`).
    - Criterios 2, 3 y 7 OK: aceptar RCH-00085 en el portal → `GENERADA`, referencias a `COTIZACION_PAB`, `CONTRATO_CICLO_COMPLETO` y `CONTRATO_FIRMADO`, actor = usuario del portal, 2 versiones a precio de lista (`valorNegociado` nulo) con vigencia del contrato; `ClienteTarifa*` sin filas (igual que antes con precio de lista).
    - Criterio 4 OK: aceptar RCH-00092 (transporte sin tarifa de vehículo) → solicitud `PROGRAMADA`, generación `PENDIENTE_REVISION` con `TRANSPORTE_SIN_TARIFA`, versión solo del residuo.
    - Criterio 6 OK: RCH-00067 con misma tarifa de residuo y vehículo que RCH-00085, negociada (1.000 / 300.000) y contrato 2026-11-03 → 2027-11-03, aceptada en el portal → versiones nuevas con `valorNegociado`, referencia a `ClienteTarifaResiduo/Vehiculo`; las de RCH-00085 quedan con `validUntil` 2026-11-02 y `supersededBy` → RCH-00067. `acceptQuote` siguió escribiendo `ClienteTarifa*` como siempre.
    - Criterio 5: cubierto por el índice único de `waste_request_id` + `findByWasteRequest` previo; no se puede re-disparar desde la UI (la solicitud aceptada ya no está en `COTIZADA`).
    - Criterio 8: no ejercitado en navegador (el `try/catch` + `logger.warn` quedó revisado en código).
    - Datos de QA modificados para la prueba: RCH-00067 devuelta por SQL a `PENDIENTE_COTIZACION` con el residuo/tarifas de RCH-00085; tarifas `QAMVS7Y58S Tarifa residuo/vehículo` restauradas (`deleted_at` nulo) y `ACTIVA`; contraseña del usuario de portal QA cambiada vía `admin/set-user-password`. El envío de la cotización de RCH-00067 se hizo por API (`PATCH /quote`) porque el clic en "Enviar al cliente" no se registró; la vista previa sí se hizo en la UI.
