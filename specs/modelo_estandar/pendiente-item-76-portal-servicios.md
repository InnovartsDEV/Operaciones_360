# Item 76 — servicios del portal para empresas sin Residuos

Estado: **F1, F2, F3a y F4 hechos el 2026-12-16** (`2a5eca59`, `5a2b909a`, `a58aff6b`, `ce2af396` y el commit de F4; ver `TRASPASO.md` ítem 89). F3b espera la decisión D2 del dueño.
Registrado: 2026-12-15. Revisado contra el código: 2026-12-16.
Referencia: `specs/modelo_estandar/TRASPASO.md`, ítem 76 (C6.8).

Reparto: **opencode escribe el código** siguiendo este plan; **Claude audita** al terminar cada fase (ver "Auditoría").

## Contexto

En C6.8 (2026-12-09) el portal del cliente aprendió `wasteEnabled` por empresa y se ajustaron textos para empresas sin `WASTE` (empresa de prueba `terew`). Quedó un pendiente:

> En `/portal/servicios`, una empresa sin Residuos o sin `RECEIVING` recibe 403 de `deliveries/references`, `deliveries/recurring` y `deliveries/proposals`. La pantalla abre igual, pero esas llamadas fallan.

El dueño indicó que las entregas en planta se necesitan también en empresas sin Residuos (caso Gan Dynamic).

## Diagnóstico (verificado en código)

### Backend
- `pom/client-portal/infrastructure/http/client-portal-deliveries.controller.ts:26` → `@RequiresModule('CUSTOMER_PORTAL', 'RECEIVING', 'WASTE')`. Incluye `references`, `cartera-status`, `proposals`, `proposals/replacements`, `proposals/:id/cancel`, `POST /`, `recurring`, `PATCH recurring/:id`.
- `yms/delivery-proposals/infrastructure/http/delivery-proposals.controller.ts:26` → `@RequiresModule('RECEIVING', 'WASTE')` (lado admin: revisar/aprobar propuestas). **No estaba en la versión anterior del documento.**
- `packages/shared/src/lib/organization-modules.ts:76` → `RESOURCE_MODULE.deliveryProposal: ['RECEIVING', 'WASTE']`. Lo usan `isPermissionInEnabledModules`/`filterGrantedByModules`, así que también oculta "Propuestas de entrega" en el menú del admin (`AppLayout.tsx:56`, `nav-links.ts:55`) y la ruta `delivery-proposals.tsx`. Hay un test fijo de este valor en `apps/api/src/lib/organization-modules.spec.ts:56-59`.
- `client-portal-generators.controller.ts:18` y `client-portal-reports.controller.ts:14` → `@RequiresModule('CUSTOMER_PORTAL', 'WASTE')`. Correcto que sigan exigiendo `WASTE`; hoy no dan 403 solo porque el sidebar los oculta con `wasteEnabled`.
- `client-portal-weighings.controller.ts` no declara `@RequiresModule`. Es transversal (sin `:organizationId`), filtra por cuentas del usuario; se deja como está (fuera de alcance).
- `ClientPortalService.myOrganizations` (`pom/client-portal/application/client-portal.service.ts:74-123`) solo devuelve `wasteEnabled`. Ya existe `getEnabledModules(prisma, organizationId)` en `apps/api/src/lib/organization-modules.ts:15` (con caché de 30 s); `isModuleEnabled` lo usa por debajo.
- La lógica de entregas es genérica: `DeliveryEligibilityService` (`yms/delivery-proposals/application/delivery-eligibility.service.ts`) valida ítems (`wasteTypeId` = ítem genérico, recurso `TMS_CORE`) y unidades de medida; no usa tratamiento, celda ni generadores. Solo el texto de error de la línea 121 habla de "residuos".
- **Bloqueo real para empresas sin cotizaciones**: `listReferences` (`client-portal-deliveries.service.ts:66-85`) y `requireEligible` (`delivery-eligibility.service.ts:68-110`) exigen `order.contract.contractStartDate/EndDate`. Esas fechas solo se escriben en `applyQuote` (`pom/waste-requests/infrastructure/persistence/prisma-waste-request.repository.ts:692-719`), es decir, con el módulo `QUOTES` + motor de plantillas. Lo mismo exige `pom/scheduling-integration/adapters/client-contract-coverage.adapter.ts`. Una empresa sin `QUOTES` nunca tendría referencias aunque se quite `WASTE`.
- Cartera en entregas (`hasOverdueCartera`, línea 468): si el cliente no está `siesaVerified` o tiene `allowOverdueCarteraActions`, no bloquea; si no, llama a `CarteraCheckPort`. Sin Siesa los clientes nacen verificados, así que se consulta el adaptador local; hay que comprobar que con datos vacíos responde "sin mora" (ver F4).

### Frontend
- `apps/web/src/lib/portal.ts:25-33`: `ClientPortalOrganization` solo tipa `wasteEnabled`.
- `features/pom/customer-portal/pages/PortalServicesPage.tsx:53-56`: consulta `references`, `recurring` y `proposals` con `enabled = !!organization`, sin mirar módulos. `canSchedule` (línea 66) no mira módulos. Botones "Entregas recurrentes"/"Solicitar entrega" (líneas 96-100) y pestañas de entregas visibles siempre.
- `components/deliveries/client-deliveries-api.ts`: los hooks **ya aceptan** `enabled` (no hay que añadirlo).
- `PortalSidebar.tsx:105,142` oculta Generadores e Informes con `terms.wasteEnabled`.

## Decisiones

- **D1 (tomada)**: las entregas en planta dependen de `CUSTOMER_PORTAL` + `RECEIVING` (portal) y de `RECEIVING` (admin). `WASTE` deja de ser requisito. Base: el dueño pidió entregas para empresas sin Residuos.
- **D2 (pendiente del dueño, bloquea F3b)**: sin cotización, ¿de dónde salen las fechas de contrato que habilitan una orden como referencia de entregas? Opciones:
  - a) **(recomendada)** El personal fija la vigencia (inicio/fin) en la orden desde el detalle cuando la empresa no tiene `QUOTES`; se guarda en el mismo `order.contract` (sin cambio de esquema).
  - b) Sin `QUOTES` no se exige contrato: la orden contratada vale como referencia sin límite de fechas.
  - c) Tomar la vigencia de las tarifas del cliente.

## Reglas para opencode (obligatorias)

1. Leer `CLAUDE.md` raíz antes de empezar. **No escribir comentarios en el código.**
2. No editar `apps/web/src/routeTree.gen.ts` ni componentes de `components/ui/` a mano.
3. No tocar los archivos con cambios sin commitear que ya están en el árbol de trabajo y no pertenecen a esta tarea (ver `git status` antes de empezar; trabajar solo en los archivos listados por fase).
4. No añadir excepciones a `apps/api/src/architecture.spec.ts` ni a `scripts/check-architecture.mjs`.
5. Tras cambiar `packages/shared`, compilarlo (`pnpm --filter @repo/shared build`) **antes** de correr jest del API.
6. Un commit por fase, mensaje convencional en español (ej. `feat(portal): módulos activos por empresa en el portal`), terminando con la línea de coautor que use el equipo. No hacer push.
7. Al terminar cada fase: correr las verificaciones de esa fase, pegar la salida en el resumen y **detenerse** para auditoría. No empezar F3b sin la decisión D2.
8. Si algo del plan no coincide con el código, parar y reportarlo en vez de improvisar.

## Plan

### F1 · Contrato de organización del portal

API — `pom/client-portal/application/client-portal.service.ts`:
- En `myOrganizations`, reemplazar el mapa `wasteEnabledByOrg` por uno de módulos: `getEnabledModules(this.prisma, org.id)` por organización (import desde `../../../../lib/organization-modules`, mismo lugar que `isModuleEnabled`).
- Devolver por organización `enabledModules: OrganizationModuleCode[]` (ordenado, para respuestas estables) y conservar `wasteEnabled` (= incluye `WASTE`).
- Quitar el import de `isModuleEnabled` si queda sin uso.

Shared — `packages/shared`:
- Añadir helper puro `portalDeliveriesEnabled(enabledModules: Iterable<string>): boolean` → `CUSTOMER_PORTAL` y `RECEIVING` activos. Ubicarlo en `src/lib/organization-modules.ts` y exportarlo por el índice existente. Lo usan API (F3a) y web (F2).

Web — `apps/web/src/lib/portal.ts`:
- `ClientPortalOrganization` gana `enabledModules: OrganizationModuleCode[]` (tipo desde `@repo/shared`).

Pruebas:
- `client-portal.service.spec.ts`: caso que verifica `enabledModules` y `wasteEnabled` para una org con `['CUSTOMER_PORTAL','RECEIVING']` y otra con `['CUSTOMER_PORTAL','WASTE','RECEIVING']`. Ajustar mocks existentes de `organizationModule.findMany` si hace falta; invalidar caché (`invalidateOrganizationModules`) en `beforeEach`.
- Test unitario del helper en `apps/api/src/lib/organization-modules.spec.ts`.

Verificación: `pnpm --filter @repo/shared build`, `pnpm --filter api test -- client-portal organization-modules`, `pnpm check-types`.

### F2 · Portal: no llamar ni mostrar entregas si el servicio no está

`features/pom/customer-portal/pages/PortalServicesPage.tsx`:
- `const deliveriesEnabled = !!organization && portalDeliveriesEnabled(organization.enabledModules)`.
- Pasar `deliveriesEnabled` como `enabled` a `useDeliveryReferences`, `useRecurringDeliveries`, `useDeliveryProposals`, y `deliveriesEnabled && dialog !== null` a `useDeliveryCarteraStatus`.
- `canSchedule = deliveriesEnabled && hasReferences && isOnline`.
- Ocultar (no deshabilitar) los botones "Entregas recurrentes" y "Solicitar entrega", las pestañas de entregas recurrentes/propuestas y los avisos de propuestas pendientes cuando `!deliveriesEnabled`. La pestaña "Servicios" queda siempre.
- Si la pestaña activa es de entregas y la organización cambia a una sin entregas, volver a `'servicios'`.
- Revisar `PortalServicesTable` y `ClientRecurringDeliveriesTable`: si reciben `proposals`, aceptar `undefined` sin romper.

`PortalSidebar.tsx`: sin cambios de comportamiento (Generadores/Informes siguen con `wasteEnabled`, que es correcto porque sus controladores exigen `WASTE`).

Buscar otros consumidores de `/deliveries` en el portal (`rg "deliveries" apps/web/src/features/pom/customer-portal`) y aplicar el mismo gating (p. ej. `PortalDetailPage` si consulta propuestas).

Verificación: `pnpm --filter web lint`, `pnpm --filter web build`. Humo manual o Playwright: portal de un cliente de `terew` (sin `WASTE`, sin `RECEIVING`) en `/portal/servicios` → cero peticiones a `/deliveries/*` en red y sin botones/pestañas de entregas; portal de Bioger → igual que antes.

### F3a · Desacoplar entregas de `WASTE` (D1)

- `client-portal-deliveries.controller.ts:26` → `@RequiresModule('CUSTOMER_PORTAL', 'RECEIVING')`.
- `delivery-proposals.controller.ts:26` → `@RequiresModule('RECEIVING')`.
- `packages/shared/src/lib/organization-modules.ts:76` → `deliveryProposal: 'RECEIVING'`; actualizar `organization-modules.spec.ts:56-59`.
- `delivery-eligibility.service.ts:121`: mensaje genérico, p. ej. `'Solo puedes entregar los ítems de la solicitud de referencia.'`. Buscar el texto en specs y en `scripts/modelo-estandar/casos` y actualizarlo.
- Revisar sin cambiar lógica (solo reportar si encuentran algo): `ClientPortalDeliveriesService`, `tms/scheduled-services/application/client-deliveries.service.ts`, `tms/fixed-routes/application/client-recurring-deliveries.service.ts`, `yms/delivery-proposals/application/delivery-proposal-store.service.ts`. Buscar usos de `ORDER_EXTENSION`, `treatment`, `disposal`, generadores o `isModuleEnabled(..., 'WASTE')` en el camino de entregas. Si aparecen, parar y reportar.
- Revisar textos visibles con "residuo" en las pantallas de entregas del portal y del admin (`DeliveryProposalReviewForm.tsx`, componentes de `components/deliveries/`): usar `usePortalTerms`/`useBusinessTerms` como el resto de C6.8.
- Actualizar `flujos-de-estado.md` solo si menciona `deliveryProposal` con `WASTE`.

Verificación: `pnpm --filter @repo/shared build`, `pnpm --filter api test`, `pnpm --filter api lint`, `pnpm --filter web lint`, `pnpm check-types`.

### F3b · Referencias de entrega sin cotización (espera D2)

No empezar hasta que el dueño elija. Con la opción a):
- Endpoint de personal para fijar vigencia en `order.contract` cuando la org no tiene `QUOTES` (permiso `wasteRequest:update`, auditado), validando inicio ≤ fin.
- UI en el detalle de la orden, visible solo sin `QUOTES` y si la org tiene `RECEIVING`.
- `client-contract-coverage.adapter.ts` y `listReferences` no cambian (ya leen `order.contract`).
El plan detallado de F3b se escribe aquí cuando se decida.

### F4 · Pruebas de punta a punta y documentación

- Nuevo caso `scripts/modelo-estandar/casos/55-entregas-sin-residuos.mjs` (seguir el estilo de `54-correos-por-salida.mjs` y `lib.mjs`):
  - Org sin `WASTE` y sin `RECEIVING`: `GET /api/customer-portal/organizations` trae `enabledModules` sin `RECEIVING`; `/deliveries/references` → 403.
  - Misma org con `RECEIVING` activado: `/deliveries/references`, `/recurring`, `/proposals`, `/cartera-status` → 200; `cartera-status.blocked === false` para un cliente sin mora. Tras F3b: crear entrega sobre una orden con vigencia → 201.
  - Bioger: las mismas llamadas siguen respondiendo 200 y el flujo actual de propuestas funciona.
  - Al final restaurar los módulos originales de la org de prueba.
- Playwright: extender `apps/web/e2e/smoke.spec.ts` o un spec nuevo con el humo de F2.
- `TRASPASO.md`: nuevo ítem con lo hecho, commits y lo que queda (F3b si sigue pendiente).

## Auditoría (Claude, al terminar cada fase)

Claude revisará:
- Diff contra este plan, fase por fase; nada fuera de los archivos listados.
- Reglas de opencode (sin comentarios, sin tocar archivos generados ni ajenos, sin excepciones de arquitectura).
- Que `wasteEnabled` siga existiendo y que Bioger no cambie (mismas respuestas y pantallas).
- Que ninguna pantalla del portal llame endpoints de un módulo apagado (red del navegador en `terew`).
- Que los guards de API y `RESOURCE_MODULE` queden coherentes entre sí y con la UI.
- Salida real de tests, lint y check-types; rerun local de los que fallen o falten.
- `/code-review` sobre el diff de cada fase.

## Criterios de aceptación

- `/portal/servicios` no genera peticiones 403 para empresas sin `RECEIVING`.
- Botones y pestañas de entregas solo aparecen con `CUSTOMER_PORTAL` + `RECEIVING`.
- Con `RECEIVING` y sin `WASTE`, los endpoints de entregas del portal y de propuestas del admin responden 200.
- Tras F3b: una empresa sin `WASTE` ni `QUOTES` puede operar entregas en planta completas.
- Bioger y empresas con `WASTE` sin cambios funcionales.
- Tests, lint, check-types y casos en verde; `TRASPASO.md` actualizado.
