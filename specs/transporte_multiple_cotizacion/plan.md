# Plan de implementación — Varios transportes en la misma solicitud y cotización (Fase 1)

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Claude implementa cada tarea directamente (sin subagentes).
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes).
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas".
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Validación con nest-zod + schemas de `@repo/shared`.
- Sin specs de prueba nuevos. Mientras se implementa, solo `tsc`. Jest y revisión manual al final. Lint lo corre el usuario.
- Tras cambiar `packages/shared`: rebuild y, si web no refleja, borrar `apps/web/node_modules/.vite`.
- La migración la genera Prisma (`migrate dev --create-only`) y la aplica el usuario. No se escribe SQL a mano.

## Regla de impacto acotado (aplica a todas las tareas)

- Toda rama nueva se activa solo cuando la solicitud tiene líneas (`transportLines.length > 0`). Sin líneas, el código existente corre sin cambios.
- El wizard envía `transportLines` solo si hay más de una línea o alguna en ruta; con una sola individual, envía el formato actual.
- No se cambian firmas públicas existentes: solo parámetros opcionales con default que reproduce el comportamiento actual.
- No se tocan `route-scheduling`, `scheduling-integration`, báscula, avance, cierre automático, AI tools, exportación ni liquidación.
- Antes de cerrar cada tarea: buscar los lectores de lo modificado (`grep`) y confirmar que ninguno cambia de resultado sin líneas.

## Decisiones de diseño (plan)

- Líneas y puntos viven en el submódulo `waste-requests` (entidad, puerto, repositorio Prisma, servicio). La modalidad de tarifa vive en `tariffs`.
- Una función de dominio pura (`waste-requests/domain/transport-lines.ts`) concentra: validación de estructura, kg por punto y por línea (conversión a kg actual), viajes, paradas, valores (`roundMoney`), línea principal y valores de cabecera. La usan creación, edición, endpoint de líneas y cotización.
- La misma lógica de cálculo se expone en `@repo/shared` (o se duplica mínima en web) para que el wizard muestre viajes, paradas y valores antes de enviar, como hoy muestra el transporte.
- Los ítems siguen siendo la unidad de precio de residuos; solo ganan `transportPointId`. En el payload, los ítems van dentro de su punto y el servidor los aplana.
- Guardado de solicitud + líneas + puntos + asignación de ítems + cabecera en una sola transacción.

---

## Fase 1 — Datos y contratos compartidos

- [ ] **T1. Schema Prisma + migración**
  - Enum `ModalidadTransporte`; `TarifaVehiculo.modalidad` default `INDIVIDUAL`; unicidad `(organizationId, vehicleTypeId, modalidad)` no eliminadas.
  - Modelos `WasteRequestTransport` y `WasteRequestTransportPoint`; `WasteRequestItem.transportPointId`; `ClienteTarifaVersion.modalidad`.
  - `prisma validate` + `migrate dev --create-only` + `generate`.
  - Notas:

- [ ] **T2. Shared: tipos, schemas y cálculo**
  - `ModalidadTransporte` + etiquetas; tipos de línea y punto; `transportLineInputSchema` (con puntos e ítems por punto); `transportLines?` en schemas de creación interna, portal y edición, y reglas de `applyWasteRequestRules` condicionadas a su presencia; `replaceTransportLinesSchema`; `transportLines?` en la entidad y en `QuoteBreakdown`; `modalidad` en schemas de tarifa de vehículo.
  - Función pura de cálculo (viajes, paradas, valores, principal) compartida por api y web.
  - Rebuild de `@repo/shared`.
  - Notas:

## Fase 2 — Tarifas con modalidad

- [ ] **T3. API de tarifas de vehículo**
  - Crear/editar con modalidad, duplicado por tipo + modalidad, `findSelectable` con `modalidad` opcional (default `INDIVIDUAL`).
  - Revisar llamadores de `findSelectable`/`findByVehicleType`. El precheck y el catálogo de la cotización piden también `RUTA`.
  - Notas:

- [ ] **T4. Pantalla de tarifas**
  - Modalidad en el formulario ("Valor por parada" en ruta), columna y filtro.
  - Notas:

## Fase 3 — Líneas en la solicitud (API)

- [ ] **T5. Dominio de líneas**
  - `domain/transport-lines.ts`: validación (individual 1 punto, ruta ≥ 2, ítems en exactamente un punto, puntos con ítems), cálculo, principal, cabecera, `tariffValue`.
  - Notas:

- [ ] **T6. Repositorio y entidad**
  - Entidad con `transportLines` (puntos e ítems por punto); lecturas incluyen líneas ordenadas; escritura transaccional de líneas en creación, edición y reemplazo.
  - Notas:

- [ ] **T7. Creación y edición con líneas**
  - `create`/`submit`/`update` (interno y portal): si llegan `transportLines`, validar tarifas seleccionables de la modalidad para el cliente y configuración de ejes activa del tipo, derivar cabecera y guardar en transacción. Sin líneas, sin cambios.
  - Notas:

- [ ] **T8. Endpoint `PUT :id/transport-lines`**
  - Solo `PENDIENTE_COTIZACION` con transporte, permiso `wasteRequest:update`, `@Audited('WasteRequest')`. Reemplaza líneas, puntos, asignación y valores negociados; recalcula cabecera y totales.
  - Notas:

- [ ] **T9. Cotización con líneas**
  - `resolveQuotePricing`/`projectQuote` ignoran `vehicleTariffValue` del cuerpo con líneas; `refreshQuoteTariffs` por línea; `validateTariffGeneration` con pendientes por línea.
  - Notas:

- [ ] **T10. Aceptación con líneas**
  - `acceptQuote`: `ClienteTarifaVehiculo` por línea. `ClientTariffGenerationService`: versión por línea con `modalidad`.
  - Notas:

## Fase 4 — Documentos y vistas

- [ ] **T11. Desglose, PDF y correo**
  - `buildQuoteBreakdown` con `transportLines`; `quote-template-payloads.ts` una fila por línea; correo con filas por línea.
  - Notas:

- [ ] **T12. Wizard (interno y portal) y edición**
  - `WasteDetailStep`: sección "Transportes" (agregar/quitar línea, modalidad, tipo, configuración de ejes, tarifa, viajes manuales, puntos con `PickupAddressField`/mapa, residuos por punto); resumen de viajes, paradas y valores; validación en `waste-request-validation.ts`; envío en formato actual con una sola individual. Revisar `waste-requests_.$id.edit` y `Confirmation.tsx`.
  - Notas:

- [ ] **T13. Pantalla de cotización**
  - `WasteRequestQuoteForm`: editor de líneas igual al del wizard + valor negociado por línea; guarda con el endpoint nuevo; bloquea "Previsualizar" si falta tarifa o hay ítems/puntos sin asignar.
  - Notas:

- [ ] **T14. Portal y detalle**
  - Portal (`routes/portal/$id.tsx`): transportes con puntos y filas de cotización por línea.
  - Detalle interno: lista de transportes y puntos + aviso de programación.
  - Notas:

## Fase 5 — Verificación

- [ ] **T15. Verificación final**
  - `tsc` de shared, api y web; jest existente de api.
  - Revisión manual: solicitud con un solo transporte individual (flujo actual completo), individual + ruta de 3 puntos, dos individuales de distinto tipo, creación desde portal e interno, cotización, PDF, correo, portal, aceptación, historial de tarifas y programación de la línea principal.
  - Lint: lo corre el usuario.
  - Notas:
