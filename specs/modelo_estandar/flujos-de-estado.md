# Flujos de solicitudes por empresa · diseño

Primera propuesta: 2026-12-03 (W1 a W4, sin aprobar). Rehecha el 2026-12-09 y 2026-12-10, en la rama `feat/flujos-por-empresa`. W0 (inventario) hecho el 2026-12-10. **E1 a E22 aprobadas por el dueño el 2026-12-10** tal como se recomiendan. W1 hecho el 2026-12-10 (§10). W2 hecho el 2026-12-10 (§11).

Diagrama del flujo de BIOGER, con requisitos, salidas y filas por etapa: https://claude.ai/artifact/QQSHVo57KpA3fjwJTauaKw

## 1. Qué resuelve

Hoy el flujo de una solicitud está en el código: `WASTE_REQUEST_STATUS_TRANSITIONS` en `@repo/shared` (solo los cambios manuales) y unos 15 métodos de `waste-requests.service.ts` que ponen el estado de destino a mano. Toda empresa usa el de BIOGER, y los servicios (Cotización, Cartera) lo cambian con `if` en el código.

Con este diseño cada empresa tiene su flujo guardado en la base: sus etapas con su nombre, lo que cada etapa pide para salir y a dónde puede ir. BIOGER sigue igual.

**Decisión del dueño (2026-12-09): máquina de estados con requisitos, no motor de procesos.** Una solicitud está en una sola etapa. Cada etapa tiene una lista de requisitos que se cumplen en cualquier orden. Si Gan Dynamic responde "sí" a dos o más de las preguntas de §9, se evalúa un motor de procesos existente (Operaton o bpmn-engine si cada empresa configura su flujo; DBOS si el flujo vive en código). No se construye uno propio.

**Decisión del dueño (2026-12-03), sigue vigente:** los estados actuales no se renombran; `orders.status` y la API se conservan.

**Qué no es:** no reemplaza la lógica de cotización, cartera o programación, que sigue en el código. El flujo solo decide a qué etapa se pasa y qué falta para pasar.

## 2. Cuatro conceptos

| Concepto | Qué es | Ejemplo de BIOGER |
|---|---|---|
| Flujo | El camino de una solicitud en una empresa | "Solicitudes BIOGER" |
| Etapa | Dónde está la solicitud ahora (una sola) | `BLOQUEADA` |
| Requisito | Lo que falta para salir de la etapa | "Cartera al día" (lo calcula el sistema), "Aprobar mora" (lo marca una persona) |
| Salida | A qué etapa se puede pasar, con qué botón o evento, y qué requisitos exige | "Aprobar mora" → `PENDIENTE_COTIZACION`, exige `MORA_APROBADA` |

El código dispara **acciones** de un catálogo fijo (`QUOTE_SEND`, `CLIENT_ACCEPT`…) y el flujo de la empresa da el destino. Cuando el código necesita algo general ("¿está en curso?", "¿es final?") pregunta por la **categoría** de la etapa, nunca por su código.

## 3. Decisiones del dueño

| # | Pregunta | Recomendación |
|---|---|---|
| E1 | ¿Para qué entidades? | Solo solicitudes. `entity_type` queda listo para paradas o alquiler cuando Gan Dynamic lo pida |
| E2 | ¿Alcance? | Estados más requisitos, sin motor de procesos. Acciones del sistema fijas en código y acciones manuales propias de la empresa |
| E3 | ¿8 categorías fijas? | Sí: `OPEN`, `BLOCKED`, `QUOTING`, `QUOTED`, `SCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED` |
| E4 | ¿Quién decide el destino? | El flujo. El código dispara la acción |
| E5 | ¿Varios destinos para una acción? | Condiciones con prioridad: gana la primera que se cumple, la última va sin condición. Tener prendido un servicio de la empresa es una condición más (`modulo-activo`) |
| E6 | ¿De dónde salen los requisitos? | Del catálogo de comprobaciones del código (el mismo de las condiciones). `AUTO`: lo calcula el sistema. `MANUAL`: lo marca alguien con permiso |
| E7 | ¿Dónde se declaran? | En la etapa (su lista), y cada salida dice cuáles exige. Rechazar nunca debe exigir cartera al día |
| E8 | ¿Lo marcado a mano sobrevive si la solicitud vuelve a la etapa? | No: cada marca queda ligada a la entrada en la etapa |
| E9 | ¿Se guardan los `AUTO`? | No. Se calculan en el detalle y al hacer la transición; el historial guarda una foto |
| E10 | ¿`orders.status`? | Pasa de enum a texto, con llave compuesta a la etapa de su versión. Los códigos de BIOGER no cambian |
| E11 | ¿Plantillas de flujo? | En el código (datos versionados). Se copian a la empresa al prender Solicitudes |
| E12 | ¿Qué motor ejecuta el flujo? | Una función pura propia en `@repo/shared`. El grafo es plano y el validador y los requisitos son nuestros igual; XState solo aportaría estados en paralelo, y eso ya es el caso del motor de procesos |
| E13 | ¿Versiones y migración? | Sí, en W5. Hasta entonces cada empresa tiene solo la v1 |
| E14 | ¿Correos configurables en el flujo? | Solo para acciones manuales propias, en W5. Los correos de hoy siguen en el código con su acción |
| E15 | ¿Quién edita los flujos? | El superadmin; el administrador de la empresa más adelante |
| E16 | ¿Varios flujos por empresa? | Sí en las tablas. Al crear se usa el de por defecto; elegir otro espera a Gan Dynamic |
| E17 | ¿Nombre distinto para el cliente en el portal? | Sí, `client_name` opcional (hoy lo hace `statusPresentation` en la web) |

Decisiones nuevas que salen del inventario (§5.4): E18 a E22.

## 4. Modelo de la base

Todas las tablas llevan `organization_id`: el filtro por empresa de C3 las cubre sin excepciones. Ids `uuidv7()`, fechas `timestamptz`.

```
workflows ─< workflow_versions ─< workflow_states ─< workflow_state_requirements
                     │                 ▲   ▲                    ▲
                     └──< workflow_transitions ─< workflow_transition_requirements
                               └─< workflow_transition_conditions

orders (workflow_version_id, status) ──► workflow_states (version_id, code)
orders ─< order_requirement_checks ──► workflow_state_requirements
orders ─< order_status_changes
```

Enums nuevos: `workflow_entity_type` (`ORDER`), `workflow_version_status` (`DRAFT`, `PUBLISHED`, `ARCHIVED`), `workflow_state_category` (E3), `workflow_trigger` (`MANUAL`, `CLIENT`, `SYSTEM`), `workflow_requirement_kind` (`AUTO`, `MANUAL`).

### 4.1 Tablas nuevas (W1)

| Tabla | Columnas | Reglas de la base |
|---|---|---|
| `workflows` | `entity_type`, `code`, `name`, `description`, `is_default`, `is_active`, `template_code`, `template_version` | Único `(organization_id, entity_type, code)`; único parcial: un `is_default` por empresa y entidad |
| `workflow_versions` | `workflow_id`, `version`, `status`, `published_at`, `published_by_user_id`, `notes` | Único `(workflow_id, version)`; único parcial: una `PUBLISHED` por flujo. Un trigger impide tocar etapas, requisitos, salidas y condiciones de una versión que no esté en `DRAFT` |
| `workflow_states` | `version_id`, `code`, `name`, `client_name`, `category`, `color`, `position`, `is_initial`, `is_final` | `code` con formato `^[A-Z][A-Z0-9_]{1,49}$`; único `(version_id, code)`, que es la llave de las demás tablas |
| `workflow_state_requirements` | `version_id`, `state_code`, `code`, `kind`, `check_key`, `params` (jsonb), `label`, `permission`, `position` | FK compuesta a la etapa; único `(version_id, state_code, code)`; `CHECK`: `AUTO` exige `check_key`, `MANUAL` exige `permission` y no lleva `check_key` |
| `workflow_transitions` | `version_id`, `from_code` (nulo = regla de entrada), `action`, `to_code`, `label`, `trigger`, `permission`, `priority`, `requires_reason`, `allows_loop` | FK compuestas `(version_id, from_code)` y `(version_id, to_code)` a la etapa; único `(version_id, from_code, action, priority)` (con `NULLS NOT DISTINCT` para las de entrada) |
| `workflow_transition_requirements` | `transition_id`, `requirement_id`, `version_id` | FK compuestas por `version_id`; un trigger revisa que el requisito sea de la etapa de origen |
| `workflow_transition_conditions` | `transition_id`, `check_key`, `params`, `negate`, `position` | Mismo catálogo que los `AUTO`, más `modulo-activo` |
| `order_requirement_checks` | `order_id`, `workflow_version_id`, `requirement_id`, `stage_entry_change_id`, `checked_by_user_id`, `checked_at`, `note`, `revoked_at`, `revoked_by_user_id` | FK `(order_id, workflow_version_id)` → `orders(id, workflow_version_id)`; `stage_entry_change_id` → `order_status_changes` (E8); único parcial `(order_id, requirement_id, stage_entry_change_id)` sin revocar |

Requisito y condición usan el mismo catálogo, pero **un requisito bloquea** (422 y la pantalla dice qué falta) y **una condición elige** el destino sin avisar.

### 4.2 Cambios en tablas que existen (W3)

- `orders`: `workflow_version_id` (no nulo desde W1), `status` de enum a `text`, FK `(workflow_version_id, status)` → `workflow_states(version_id, code)` con `RESTRICT`, único `(id, workflow_version_id)`.
- `order_status_changes`: `from_status` y `to_status` a texto; `workflow_version_id`, `action`, `trigger`, `idempotency_key`, `requirements_snapshot` (jsonb); único `(order_id, idempotency_key)`. El trigger `order_status_changes_record` se quita en el mismo paso en que el motor escribe la tabla.
- El enum `WasteRequestStatus` se borra en W3.

### 4.3 Para W5

`workflow_transition_effects` (`transition_id`, `effect_key`, `params`, `position`) y `workflow_effect_outbox` (`status_change_id`, `effect_key`, `params`, `status`, `attempts`, `next_attempt_at`), escrita en la misma transacción que el cambio y enviada por BullMQ.

## 5. Inventario (W0, 2026-12-10)

### 5.1 Quién cambia el estado hoy

Todos los cambios pasan por `PrismaWasteRequestRepository` (`create`, `writeStatus` vía `updateStatus`, `applyQuote` y `acceptQuote`), salvo el avance a ejecución, que usa `order.updateMany` directo. La sincronización con Siesa no escribe estados: llama a `revalidateClient`.

| Acción | Método (archivo) | Endpoint y permiso | Desde → hacia | Quién | Qué revisa antes |
|---|---|---|---|---|---|
| `SUBMIT` | `persist` → `resolveEntry` (`waste-requests.service.ts`) | `POST /orders`, `POST /orders/drafts/:id/submit` (`wasteRequest:create`); portal `POST .../requests` (`client`) | (nueva) → `BLOQUEADA` si cliente no verificado; → `BLOQUEADA` si cartera vencida o Siesa sin respuesta; si no → `PROGRAMADA` (+`pendienteDeProgramacion`) | Sistema, al guardar | `client.siesaVerified`, `CarteraCheckPort` |
| `CREDIT_APPROVE` / `CREDIT_REJECT` | `decideCartera` | `PATCH /orders/:id/cartera-decision` (`wasteRequest:decideCartera`) | `BLOQUEADA` → `PENDIENTE_COTIZACION` (con Cotización) o `PROGRAMADA` (sin ella), + `carteraOverdueApproved`; rechazo → `RECHAZADA` | Persona | Estado `BLOQUEADA` y `carteraHasOverdue === true`; motivo obligatorio |
| `ERP_CLIENT_CREATED` | `revalidateClient` | `PATCH /orders/:id/revalidate-client` (`wasteRequest:validateClient`); sincronización con Siesa (`source: 'siesa-sync'`) | `PENDIENTE_CREACION_SIESA` → `BLOQUEADA` si hay mora; si no → `PROGRAMADA` (+`pendienteDeProgramacion`) | Sistema o persona | Cliente ya verificado (si no, 400); cartera consultada en vivo (si falla, 400 y no cambia) |
| `QUOTE_SEND` | `generateQuote` → `prepareQuote` → `applyQuote` | `PATCH /orders/:id/quote` (`wasteRequest:update`) | `PENDIENTE_COTIZACION` → `COTIZADA` | Persona | Configuración de ejes si hay transporte (422); tarifas completas y vigentes (422); motivo si el total difiere del calculado; correo del cliente si no tiene cuenta del portal (422); datos que pide el motor de plantillas (422) y motor disponible (503) |
| `CLIENT_ACCEPT` | `applyClientDecision` → `acceptQuote` | portal `POST .../respond` (`client`) | `COTIZADA` → `PENDIENTE_CREACION_SIESA` si el cliente no está verificado; si no → `PROGRAMADA` | Cliente | Contrato firmado subido (`QuoteAuthorizationDocumentsService.missingRequired…`); sin transporte, plan de entrega en planta válido |
| `CLIENT_REJECT` | `applyClientDecision` | portal `POST .../respond` (`client`) | `COTIZADA` → `RECHAZADA_CLIENTE` | Cliente | Motivo obligatorio |
| `START_EXECUTION` | `WasteRequestProgressService.recompute` + `decideProgressActions` (`waste-request-progress.ts`) | Al finalizar un pesaje o cambiar servicios | `PROGRAMADA` → `EN_EJECUCION` | Sistema | Al menos un viaje finalizado (`hasFinalizedTrip`) |
| `CLOSE` | `closeManually` | `POST /orders/:id/close` y `PATCH /orders/:id/status` a `CERRADA` (`wasteRequest:update`) | `PROGRAMADA` o `EN_EJECUCION` → `CERRADA` | Persona | Motivo de 5 caracteres o más; ningún servicio en ruta o recolectando |
| Cambio manual | `changeStatus` | `PATCH /orders/:id/status` (`wasteRequest:update`); herramienta del asistente | Lo que permita `isManualWasteRequestStatusTarget` (§5.2) | Persona | Motivo (salvo `PENDIENTE` → revisión); a `PROGRAMADA` exige cliente verificado; `PROGRAMADA` → `PENDIENTE_COTIZACION` exige `pendienteDeProgramacion` y ningún servicio sin cancelar |

**Lo que hace el código además del cambio** (sigue en el código, pegado a su acción):

- Correos: cliente nuevo por verificar, validación de Siesa pendiente o cartera retenida (`SUBMIT`, `ERP_CLIENT_CREATED`); cotización lista (`QUOTE_SEND`); avisos de aceptación y rechazo (`CLIENT_*`).
- `QUOTE_SEND`: genera la cotización y el contrato en el motor de plantillas y guarda el estudio de crédito.
- `CLIENT_ACCEPT`: guarda las tarifas negociadas, registra `ClienteTarifaGeneracion` y crea la propuesta de entrega en planta.
- Al entrar a `RECHAZADA`, `CERRADA` o `PENDIENTE_COTIZACION`, `writeStatus` cancela las propuestas de entrega pendientes; al entrar a `RECHAZADA` o `CERRADA`, cancela también las ventanas de recibo activas (H-W4).
- Marcas: `pendienteDeProgramacion`, `carteraOverdueApproved` y los datos de cartera se escriben junto con el estado.

### 5.2 Cambios manuales permitidos hoy

De `WASTE_REQUEST_STATUS_TRANSITIONS` quitando los destinos solo del sistema (`COTIZADA`, `PENDIENTE_CREACION_SIESA`, `EN_EJECUCION`). Sin Cotización (`quotesEnabled === false`) desaparece `PENDIENTE_COTIZACION` como destino y `PENDIENTE` gana `PROGRAMADA`.

| Desde | Con Cotización | Sin Cotización |
|---|---|---|
| `PENDIENTE` | `BLOQUEADA`, `PENDIENTE_COTIZACION`, `CERRADA`, `RECHAZADA` | `PROGRAMADA`, `BLOQUEADA`, `CERRADA`, `RECHAZADA` |
| `BLOQUEADA` | `PENDIENTE_COTIZACION`, `PROGRAMADA`, `CERRADA`, `RECHAZADA` | `PROGRAMADA`, `CERRADA`, `RECHAZADA` |
| `PENDIENTE_COTIZACION` | `CERRADA`, `RECHAZADA` | igual |
| `COTIZADA` | `CERRADA`, `RECHAZADA` | igual |
| `PROGRAMADA` | `PENDIENTE_COTIZACION`, `CERRADA`, `RECHAZADA` | `CERRADA`, `RECHAZADA` |
| `EN_EJECUCION` | `CERRADA` | igual |
| `PENDIENTE_CREACION_SIESA` | `CERRADA`, `RECHAZADA` | igual |
| `RECHAZADA_CLIENTE` | `PENDIENTE_COTIZACION`, `RECHAZADA` | `RECHAZADA` |
| `CERRADA`, `RECHAZADA` | finales | finales |

### 5.3 Catálogo de comprobaciones

| Clave | Qué lee hoy | Uso en el flujo v1 |
|---|---|---|
| `cliente-verificado` | `clients.siesa_verified` (sin Siesa, el cliente nace verificado: `initialSiesaVerified`) | Condición de entrada y de `CLIENT_ACCEPT`; requisito de "Pasar a programación" y de `ERP_CLIENT_CREATED` |
| `cartera-al-dia` | `CarteraCheckPort`; snapshot en `order_credit_checks` (`carteraHasOverdue`) | Condición de entrada y de `ERP_CLIENT_CREATED` |
| `cartera-consultable` | `carteraCheckFailed` / respuesta del puerto | Condición de entrada; requisito de `ERP_CLIENT_CREATED` |
| `mora-confirmada` | `carteraHasOverdue === true` | Requisito para que aparezca "Aprobar mora" |
| `ya-cotizada` | `order_quotes` con valor | No hace falta en v1 (ver H-W6) |
| `tarifas-completas` | `validateTariffGeneration` (modo `quote`) | Requisito de `QUOTE_SEND` |
| `ejes-definidos` | `tripsCount !== null` con transporte | Requisito de `QUOTE_SEND` |
| `correo-portal` | cuenta del portal o `client.email` | Requisito de `QUOTE_SEND` |
| `contrato-firmado` | `QuoteAuthorizationDocumentsService` | Requisito de `CLIENT_ACCEPT` |
| `con-pendiente-programacion` | `orders.pendiente_de_programacion` | Requisito de "Devolver a cotización" |
| `sin-servicios-activos` | servicios de la solicitud distintos de `CANCELADO` | Requisito de "Devolver a cotización" |
| `sin-servicios-en-curso` | ningún servicio en `EN_RUTA`/`RECOLECTANDO` (`CLOSE_BLOCKING_SERVICE_STATUSES`) | Requisito de `CLOSE` desde `PROGRAMADA` y `EN_EJECUCION` |
| `viaje-finalizado` | `hasFinalizedTrip` | Condición de `START_EXECUTION` |
| `modulo-activo` | `organization_modules` (`QUOTES`, `CREDIT_CHECK`…) | Condición: reemplaza `quotesEnabled` |

Lo que no es requisito sino dato de la acción: el motivo (`requires_reason`), el valor y las observaciones de la cotización, el plan de entrega en planta del cliente.

### 5.4 Comparación con el historial

`order_status_changes` de BIOGER en la base de pruebas: 29 pares distintos. Todos tienen explicación.

| Desde → hacia | Veces | Explicación |
|---|---|---|
| (nueva) → `BLOQUEADA` / `PROGRAMADA` | 221 / 121 | `SUBMIT` |
| (nueva) → otros estados | 37 | Carga inicial de D4 (la migración copió el estado de las solicitudes que ya existían) |
| `BLOQUEADA` → `PENDIENTE_COTIZACION` / `PROGRAMADA` / `RECHAZADA` | 60 / 27 / 25 | `CREDIT_*` y cambio manual |
| `PENDIENTE_COTIZACION` → `COTIZADA` | 42 | `QUOTE_SEND` (2 sin usuario: caso 23 por SQL) |
| `COTIZADA` → `PROGRAMADA` | 35 | `CLIENT_ACCEPT` |
| `PROGRAMADA` → `CERRADA` / `EN_EJECUCION` | 23 / 1 | `CLOSE` / `START_EXECUTION` |
| `PROGRAMADA` → `PENDIENTE_COTIZACION` | 1 | Cambio manual "devolver a cotización" |
| `RECHAZADA_CLIENTE` → `PENDIENTE_COTIZACION` | 1 | Cambio manual |
| `COTIZADA` / `PENDIENTE_COTIZACION` → `CERRADA` | 1 / 3 | Cambio manual |
| `BLOQUEADA` → `PENDIENTE` y `PROGRAMADA` → `PENDIENTE` | 24 / 25 | **Caso 42 por SQL** (`update orders set status = 'PENDIENTE'`), sin usuario |
| `PENDIENTE` → `PROGRAMADA` / `BLOQUEADA` / `PENDIENTE_COTIZACION` | 25 / 17 / 1 | Cambio manual que hace el caso 42 después |
| `PENDIENTE_COTIZACION` → `PENDIENTE` | 17 | Caso 42 por SQL |
| `BLOQUEADA` → `COTIZADA` | 2 | Casos 23 y 40 por SQL |
| `PENDIENTE_COTIZACION` → `BLOQUEADA` | 2 | Caso 36 por SQL (y su vuelta) |

Conclusión: el código no hace ningún cambio que el inventario no tenga. Los que no son del código vienen de casos que preparan datos por SQL (23, 36, 40 y 42) o de la carga inicial.

### 5.5 Hallazgos para que el dueño confirme

| # | Hallazgo | Propuesta |
|---|---|---|
| H-W1 | **Un cliente verificado y al día nace en `PROGRAMADA`, sin cotizar.** Solo se cotiza cuando se aprueba una mora o desde un cambio manual. Empresas sin Siesa (como terew) tienen todos sus clientes verificados, así que con Cotización prendida nunca cotizan solas | E18: el flujo v1 de BIOGER lo reproduce igual. La plantilla "Con cotización" para empresas nuevas manda la solicitud a cotizar al entrar, con la condición `modulo-activo{QUOTES}` antes de la regla de "verificado y al día". ¿Así quiere BIOGER? |
| H-W2 | **`PENDIENTE` ya no la crea el código.** Solo la usan el caso 42 (por SQL) y las solicitudes viejas | E19: se queda en el flujo v1 como etapa de legado, con sus salidas manuales de hoy. Se quita cuando no queden solicitudes en ella |
| H-W3 | **Dos puertas para aprobar mora con permisos distintos.** `decideCartera` pide `wasteRequest:decideCartera`; el cambio manual `BLOQUEADA` → `PENDIENTE_COTIZACION`/`PROGRAMADA` pide solo `wasteRequest:update` y deja `carteraOverdueApproved` igual | E20: en el flujo, todas las salidas de `BLOQUEADA` con mora confirmada exigen `MORA_APROBADA` (que pide `decideCartera`). Es un cambio para quien hoy tiene `update` sin `decideCartera` |
| H-W4 | **Efectos ligados al estado de destino, no a la acción.** `writeStatus` cancela propuestas y ventanas de recibo según a qué estado se entra | En el motor se vuelven efectos del código por **categoría** (`CANCELLED`, `COMPLETED`) y por la acción "devolver a cotización". Así funcionan igual con estados propios de otra empresa |
| H-W5 | **`updateStatus` se usa sin cambiar el estado** (asignar responsable, confirmar programación, agregar vehículo, reprogramar entrega): reescribe `statusChangedAt`/`statusChangedBy`, así que esa fecha no dice cuándo cambió el estado | E21: en W3 esas operaciones dejan de tocar `statusChangedAt`. Cambia lo que muestra la API en ese campo; el historial ya es correcto porque el trigger solo registra cambios reales |
| H-W6 | `CLAUDE.md` dice que la revalidación sale de `BLOQUEADA` y salta a `PROGRAMADA` si ya estaba cotizada. El código solo revalida desde `PENDIENTE_CREACION_SIESA` | Se corrige `CLAUDE.md`. La condición `ya-cotizada` no hace falta en v1 |
| H-W7 | **Una solicitud bloqueada porque Siesa no respondió no sale sola** cuando Siesa vuelve: solo con un cambio manual | E22: v1 lo deja igual. Agregar la salida automática (`CREDIT_CLEAR` al sincronizar) sería una mejora aparte |
| H-W8 | `CLAUDE.md` dice que cotizar exige cuenta del portal (409). Hoy, si no la tiene, se invita al cliente y solo falla (422) si no tiene correo | Se corrige `CLAUDE.md` |

## 6. Flujo v1 de BIOGER

Plantilla `CON_COTIZACION_Y_CARTERA`, versión 1. Las etapas guardan los códigos de hoy. Las condiciones `modulo-activo{QUOTES}` reproducen `quotesEnabled`, así que la misma plantilla sirve a terew (sin Cotización en la práctica, por H-W1).

### 6.1 Etapas

| Código | Nombre | Categoría | Inicial / final |
|---|---|---|---|
| `PENDIENTE` | Pendiente | `OPEN` | legado (H-W2) |
| `BLOQUEADA` | Bloqueada | `BLOCKED` | |
| `PENDIENTE_COTIZACION` | Pendiente de cotizar | `QUOTING` | |
| `COTIZADA` | Cotizada | `QUOTED` | |
| `RECHAZADA_CLIENTE` | Rechazada por el cliente | `QUOTING` | |
| `PENDIENTE_CREACION_SIESA` | Pendiente de creación en Siesa | `BLOCKED` | |
| `PROGRAMADA` | Programada | `SCHEDULED` | |
| `EN_EJECUCION` | En ejecución | `IN_PROGRESS` | |
| `CERRADA` | Cerrada | `COMPLETED` | se puede reabrir (§12) |
| `RECHAZADA` | Rechazada | `CANCELLED` | final |

No hay etapa inicial: la solicitud nace por las reglas de entrada (salidas con `from_code` nulo). `is_initial` queda para flujos que sí la tengan.

### 6.2 Requisitos por etapa

| Etapa | Código | Tipo | Comprobación o permiso |
|---|---|---|---|
| `BLOQUEADA` | `CLIENTE_VERIFICADO` | AUTO | `cliente-verificado` |
| `PENDIENTE_COTIZACION` | `TARIFAS` | AUTO | `tarifas-completas` |
| `PENDIENTE_COTIZACION` | `EJES` | AUTO | `ejes-definidos` |
| `PENDIENTE_COTIZACION` | `CORREO_PORTAL` | AUTO | `correo-portal` |
| `COTIZADA` | `CONTRATO_FIRMADO` | AUTO | `contrato-firmado` |
| `PENDIENTE_CREACION_SIESA` | `CLIENTE_EN_SIESA` | AUTO | `cliente-verificado` |
| `PENDIENTE_CREACION_SIESA` | `CARTERA_CONSULTADA` | AUTO | `cartera-consultable` |
| `PENDIENTE` | `CLIENTE_VERIFICADO` | AUTO | `cliente-verificado` |
| `PROGRAMADA` | `PENDIENTE_PROGRAMACION` | AUTO | `con-pendiente-programacion` |
| `PROGRAMADA` | `SIN_SERVICIOS` | AUTO | `sin-servicios-activos` |
| `PROGRAMADA` | `SERVICIOS_QUIETOS` | AUTO | `sin-servicios-en-curso` |
| `EN_EJECUCION` | `SERVICIOS_QUIETOS` | AUTO | `sin-servicios-en-curso` |

### 6.3 Salidas

`P` = prioridad. "Exige" = requisitos que bloquean. "Si" = condición que elige destino. Todas las manuales piden `wasteRequest:update` salvo que se diga otro permiso.

| Desde | Acción | Quién | P | Hacia | Exige | Si | Motivo |
|---|---|---|---|---|---|---|---|
| (entrada) | `SUBMIT` | Sistema | 1 | `BLOQUEADA` | | no `cliente-verificado` | |
| (entrada) | `SUBMIT` | Sistema | 2 | `BLOQUEADA` | | no `cartera-al-dia` o no `cartera-consultable` | |
| (entrada) | `SUBMIT` | Sistema | 3 | `PROGRAMADA` | | | |
| `PENDIENTE` | `REVIEW` | Persona | 1 | `PENDIENTE_COTIZACION` | | `modulo-activo{QUOTES}` | no |
| `PENDIENTE` | `REVIEW` | Persona | 2 | `PROGRAMADA` | `CLIENTE_VERIFICADO` | | no |
| `PENDIENTE` | `BLOCK` | Persona | 1 | `BLOQUEADA` | | | sí |
| `BLOQUEADA` | `CREDIT_APPROVE` (`decideCartera`) | Persona | 1 | `PENDIENTE_COTIZACION` | | `modulo-activo{QUOTES}`, `mora-confirmada` | sí |
| `BLOQUEADA` | `CREDIT_APPROVE` (`decideCartera`) | Persona | 2 | `PROGRAMADA` | | `mora-confirmada` | sí |
| `BLOQUEADA` | `TO_QUOTE` (`decideCartera` con mora, E20) | Persona | 1–2 | `PENDIENTE_COTIZACION` | | `modulo-activo{QUOTES}` | sí |
| `BLOQUEADA` | `TO_SCHEDULING` (`decideCartera` con mora, E20) | Persona | 1–2 | `PROGRAMADA` | `CLIENTE_VERIFICADO` | | sí |
| `PENDIENTE_COTIZACION` | `QUOTE_SEND` | Persona | 1 | `COTIZADA` | `TARIFAS`, `EJES`, `CORREO_PORTAL` | | no |
| `COTIZADA` | `CLIENT_ACCEPT` | Cliente | 1 | `PENDIENTE_CREACION_SIESA` | `CONTRATO_FIRMADO` | no `cliente-verificado` | no |
| `COTIZADA` | `CLIENT_ACCEPT` | Cliente | 2 | `PROGRAMADA` | `CONTRATO_FIRMADO` | | no |
| `COTIZADA` | `CLIENT_REJECT` | Cliente | 1 | `RECHAZADA_CLIENTE` | | | sí |
| `RECHAZADA_CLIENTE` | `REQUOTE` | Persona | 1 | `PENDIENTE_COTIZACION` | | `modulo-activo{QUOTES}` | sí |
| `PENDIENTE_CREACION_SIESA` | `ERP_CLIENT_CREATED` (`validateClient` o sincronización) | Sistema | 1 | `BLOQUEADA` | `CLIENTE_EN_SIESA`, `CARTERA_CONSULTADA` | no `cartera-al-dia` | no |
| `PENDIENTE_CREACION_SIESA` | `ERP_CLIENT_CREATED` | Sistema | 2 | `PROGRAMADA` | `CLIENTE_EN_SIESA`, `CARTERA_CONSULTADA` | | no |
| `PROGRAMADA` | `START_EXECUTION` | Sistema | 1 | `EN_EJECUCION` | | `viaje-finalizado` | no |
| `PROGRAMADA` | `BACK_TO_QUOTE` | Persona | 1 | `PENDIENTE_COTIZACION` | `PENDIENTE_PROGRAMACION`, `SIN_SERVICIOS` | `modulo-activo{QUOTES}` | sí |
| `PROGRAMADA`, `EN_EJECUCION` | `CLOSE` | Persona | 1 | `CERRADA` | `SERVICIOS_QUIETOS` | | sí (5+ caracteres) |
| `PENDIENTE`, `BLOQUEADA`, `PENDIENTE_COTIZACION`, `COTIZADA`, `PENDIENTE_CREACION_SIESA` | `CLOSE` | Persona | 1 | `CERRADA` | | | sí |
| `CERRADA` | `REOPEN` (`wasteRequest:reopen`) | Persona | 1 | `PENDIENTE_COTIZACION` | `SIN_SERVICIOS` | `modulo-activo{QUOTES}` | sí |
| Todas las no finales salvo `EN_EJECUCION` | `REJECT` (`decideCartera` en `BLOQUEADA` con mora; `update` en el resto) | Persona | 1 | `RECHAZADA` | | | sí |

Una salida cuya única opción tiene una condición que no se cumple (por ejemplo `REQUOTE` sin Cotización) no se ofrece: es lo mismo que hoy hace `wasteRequestStatusTransitions` al quitar `PENDIENTE_COTIZACION`.

### 6.4 Efectos del código

Se disparan por acción o por categoría de destino, no por código de etapa:

| Cuándo | Efecto |
|---|---|
| Entrar a una etapa `CANCELLED` o `COMPLETED` | Cancelar propuestas de entrega pendientes y ventanas de recibo activas |
| `BACK_TO_QUOTE`, `TO_QUOTE`, `CREDIT_APPROVE` a `QUOTING`, `REQUOTE` | Cancelar propuestas de entrega `ENTREGA_SOLICITUD` pendientes |
| `SUBMIT` a `BLOQUEADA` | Correo según el motivo (cliente nuevo, Siesa sin respuesta, cartera retenida) |
| `ERP_CLIENT_CREATED` a `BLOQUEADA` | Correo de cartera retenida |
| `QUOTE_SEND` | Generar documentos, guardar estudio de crédito, correo de cotización |
| `CLIENT_ACCEPT` | Tarifas negociadas, `ClienteTarifaGeneracion`, propuesta de entrega en planta, avisos |
| Llegar a `SCHEDULED` (salvo `START_EXECUTION`) | `pendienteDeProgramacion = true` |
| `BACK_TO_QUOTE` | `pendienteDeProgramacion = false` |
| `CREDIT_APPROVE`, o `TO_QUOTE`/`TO_SCHEDULING` con mora | `carteraOverdueApproved = true` |

## 7. Lo que hay que cambiar en el código (para dimensionar)

- Escrituras de estado: 9 lugares (§5.1), todos en `pom/waste-requests` más el avance de ejecución.
- Lecturas por código de estado: unas 40 en la API (17 archivos), la web (21 archivos) y `@repo/shared` (4). Algunas coincidencias son de otras entidades con estados del mismo nombre (propuestas de entrega). Pasan a categoría o a "¿está disponible la acción?" en W4.
- Web: `WasteRequestStatusForm.tsx`, `WasteRequestDetail.tsx` y `WasteRequestsTable.tsx` usan `wasteRequestStatusTransitions`, `canChangeWasteRequestStatus` y `statusAfterReview`; pasan a leer las salidas disponibles de la API.

## 8. Fases

| Fase | Qué | Cómo se prueba | Riesgo |
|---|---|---|---|
| **W0** ✅ | Inventario (§5), flujo v1 en filas (§6), preguntas a Gan Dynamic (§9) | Todo cambio del historial explicado (§5.4) | Bajo |
| **W1** ✅ | Tablas, enums, triggers, validador del grafo y motor puro en `@repo/shared`, catálogo de acciones y comprobaciones, plantillas. Cada empresa con Solicitudes recibe su v1; se llena `orders.workflow_version_id`. `status` sigue siendo enum y manda | Foto de la API idéntica, casos, pruebas unitarias del motor con el flujo v1 y la tabla de §5.2 | Bajo |
| **W2** ✅ | Motor en sombra: cada cambio de estado del servicio pregunta también al motor y anota `[Workflow]` si no coincide | Casos 05 a 46 y humo con cero diferencias | Medio |
| **W3** | El motor manda: acciones, `status` a texto con llave, historial escrito por el motor (sin trigger), idempotencia, `POST /orders/:id/transitions`, marcar requisitos manuales. `PATCH status` se traduce a una acción. E20 y E21 entran aquí | Foto de la API de BIOGER idéntica salvo E20/E21; historial con las mismas filas | Alto |
| **W4** | El código pregunta por categoría o por acción disponible (§7). La web muestra requisitos, botones y nombres desde los datos | Foto del texto visible de BIOGER igual salvo la lista de requisitos. Caso nuevo: flujo propio en terew con un requisito manual | Medio |
| **W5** | Pantalla de flujos (superadmin), versiones y migración, efectos configurables con su cola | Humo y caso de migración | Medio |

Lo de Gan Dynamic entra como datos después de W4, o como motor de procesos si responde "sí" a dos o más preguntas de §9.1.

## 9. Preguntas para Gan Dynamic

### 9.1 ¿Hace falta un motor de procesos?

1. ¿Hay pasos que van por caminos distintos y luego se juntan? Por ejemplo, alistar la máquina y tramitar la póliza por separado, y despachar cuando las dos estén listas.
2. ¿Hay tareas asignadas a personas o áreas, que necesitan una bandeja de pendientes con plazo?
3. ¿Hay plazos que disparan algo solos? Por ejemplo, "si el cliente no confirma en 48 horas, se escala al jefe".
4. ¿Quieren ver como un solo proceso todo, desde la solicitud hasta la factura, pasando por viajes y entregas?

### 9.2 Su flujo

5. Para transporte de carga: ¿por qué pasos pasa un pedido desde que llega hasta que se cierra? ¿Cómo llaman a cada paso?
6. Para alquiler de maquinaria y vehículos: lo mismo. ¿Hay entrega, uso en obra y devolución? ¿Se inspecciona el equipo al devolverlo?
7. ¿Qué revisan antes de avanzar? Cartera, documentos del cliente, póliza, anticipo, aprobación de alguien.
8. ¿Cotizan siempre, o a clientes con tarifa acordada los programan directo?
9. ¿Un mismo cliente puede pedir transporte y alquiler? ¿Son pedidos distintos?
10. ¿Qué ve el cliente de cada paso, si tiene portal?

## 10. W1 hecho (2026-12-10)

**Qué se hizo:**
- `packages/shared/src/workflow/`: tipos (`definition.ts`), motor puro (`engine.ts`: `resolveTransition`, `availableActions`, `evaluateCondition`), validador del grafo (`validate.ts`), catálogo de 15 acciones y 12 comprobaciones de solicitudes (`order-catalog.ts`) y la plantilla v1 (`order-templates.ts`, `ORDER_WORKFLOW_CURRENT_TEMPLATE`: 10 etapas, 12 requisitos, 38 salidas, 17 exigencias, 19 condiciones).
- Migración `20261210120000_w1_flujos_por_empresa`: los 5 enums, las 8 tablas de §4.1 y `orders.workflow_version_id` (nulo hasta W3). `CHECK` de formato y de forma de requisitos; triggers de versión inmutable, de estado de versión, de requisito de la etapa de origen y de versión por defecto al insertar una solicitud. El único `NULLS NOT DISTINCT` de las salidas va en SQL a mano: es la única diferencia que reporta `prisma migrate diff`.
- `pom/order-workflow/`: `ensureOrderWorkflow` copia la plantilla, publica la v1 y liga las solicitudes de la empresa (SQL directo, sin tocar `updated_at`). Corre al crear una empresa (`afterCreateOrganization`) y, al arrancar la API, para las que no tengan flujo (`OrderWorkflowBootstrap`, que además no deja arrancar si la plantilla no es válida).

**Ajustes frente a §6, que el dueño debe conocer:**
- Aprobar mora no es un requisito manual: las salidas de `BLOQUEADA` con `mora-confirmada` piden el permiso `wasteRequest:decideCartera` (E20). El flujo v1 de BIOGER no tiene requisitos `MANUAL`; la tabla `order_requirement_checks` queda para otras empresas.
- `PENDIENTE` → `PROGRAMADA` exige `CLIENTE_VERIFICADO`, como hoy `changeStatus`; "devolver a cotización" exige `PENDIENTE_PROGRAMACION` y `SIN_SERVICIOS`, dos requisitos separados.
- Todas las empresas reciben la misma plantilla, que reproduce el comportamiento de hoy. La plantilla para empresas nuevas de E18 (cotizar al entrar) espera a W3, cuando el flujo mande: antes, el código y el flujo no coincidirían.

**Pruebas:**
- `order-workflow-template.spec.ts`, 62 pruebas: plantilla válida; mismos códigos de etapa; desde cada uno de los 10 estados, con y sin Cotización, los mismos destinos manuales que `isManualWasteRequestStatusTarget` y la misma regla de motivo; entrada igual a `resolveEntry` en sus 5 combinaciones; aceptación, revalidación con el ERP, decisión de cartera, inicio de ejecución, cotizar, devolver a cotización y cerrar; E20; error si falta una comprobación; y 6 casos del validador.
- API: 104 suites, 1272 pruebas en verde (antes 103 y 1210).
- Foto de la API, vieja (dist de C6.9) en 3012 y nueva en 3002 sobre la misma base ya migrada: 810 respuestas idénticas; dos corridas de la vieja también idénticas entre sí.
- Casos 05 a 46 contra la API nueva: fallan los mismos que ya fallaban por datos gastados (12, 17, 18, 20, 21, 23, 28, 30, 39 y 43). El 29 encontró una llave sin índice (`workflow_transition_requirements.version_id`); se agregó y pasa 10/10.
- Caso nuevo `casos/47`: cada empresa con flujo por defecto publicado, ninguna solicitud sin versión ni ligada a otra empresa, la forma del flujo de BIOGER, una empresa nueva creada por la API recibe su flujo, y los triggers (no se cambia una versión publicada, no vuelve a borrador, una salida no exige requisitos de otra etapa): 13/13.
- Web: build y lint en verde, `routeTree.gen.ts` igual (la web no cambia). Humo con la API en 3000: 6/6.

## 11. W2 hecho (2026-12-10)

Decisiones S1 a S8 aprobadas por el dueño el 2026-12-10 tal como se recomendaron.

**Qué se hizo:**
- `pom/order-workflow/infrastructure/workflow-definition.reader.ts`: lee el flujo publicado de la solicitud desde la base y lo convierte a `WorkflowDefinition`. Las versiones publicadas se guardan en memoria por id.
- `pom/order-workflow/domain/order-check-evaluator.ts` (`orderChecks`): deriva de la solicitud `cliente-verificado`, `cartera-al-dia`, `cartera-consultable`, `mora-confirmada`, `ejes-definidos`, `con-pendiente-programacion`, `sin-servicios-activos` y `sin-servicios-en-curso`. Los datos que el servicio acaba de calcular mandan (S3): la cartera recién consultada, el viaje finalizado y, porque el código los acaba de exigir, tarifas completas y correo del portal al cotizar y contrato firmado al aceptar. Sus evaluadores propios llegan en W3.
- `pom/order-workflow/domain/workflow-shadow.ts` (`judgeShadow`) y `application/order-workflow-shadow.service.ts` (`OrderWorkflowShadow.observe`): comparan y anotan `[Workflow] ok`, `[Workflow] diferencia`, `[Workflow] diferencia esperada (E20)` o `[Workflow] error`. Ignora los cambios que no mueven el estado (S8) y nunca lanza (S4). Compara también el permiso que pide la salida contra el del endpoint (S7).
- Enganches (S1): 10 en `waste-requests.service.ts` (registrar, revalidar ×2, cerrar, cambio manual, cotizar, decidir cartera, aceptar ×2, rechazo del cliente) y 1 en `waste-request-progress.service.ts` (iniciar ejecución). La sombra entra como último parámetro `@Optional()` de los dos servicios.
- `waste-requests/domain/order-services.ts`: `findBusyService` y `hasActiveServices`, la regla de "servicio que impide cerrar" que antes vivía dentro del servicio; ahora la usan el servicio y el evaluador.

**Corrección encontrada por las pruebas:** un cambio manual desde `PENDIENTE_COTIZACION` evaluaba también "Enviar cotización" (acción dedicada) y fallaba por una comprobación que el cambio manual no tiene. El cambio manual ahora solo evalúa acciones no dedicadas.

**Pruebas:**
- `workflow-shadow.spec.ts` (15 pruebas: evaluador, comparación y servicio de sombra con dobles) y 2 nuevas en `waste-request-progress.service.spec.ts` (avisa "iniciar ejecución" y no avisa si ya estaba en ejecución). API: 105 suites y 1288 pruebas en verde.
- Foto de la API, W1 (3012) contra W2 (3002) sobre los mismos datos: 825 respuestas idénticas; dos corridas de W1 iguales entre sí.
- Casos 05 a 47 contra W2: fallan los mismos de siempre (12, 17, 18, 20, 21, 23, 28, 30, 39 y 43) más el 14, que choca con un servicio que dejó una corrida anterior a la misma hora (ya pasó en C6.9). **La sombra no anotó ninguna diferencia ni ningún error.**
- Caso nuevo `casos/48`: provoca la revalidación con el ERP (apaga Cartera en BIOGER para no depender de Siesa) y el rechazo del cliente desde el portal, y después lee el log (`API_LOG`): 16/16, 21 observaciones `ok`, 0 esperadas (E20), 0 diferencias, 0 errores. La sombra pasó por 8 de los 10 tipos de cambio. Sin recorrer en local, y así lo dice el caso: **enviar cotización** (el motor de plantillas no responde; los casos 23 y 40 ponen `COTIZADA` por SQL) e **iniciar ejecución** (ningún caso que pase termina un pesaje sobre una solicitud programada). Los cubren la prueba de la plantilla y la del servicio de avance, no un recorrido real.
- Humo de la web contra W2: 6/6. **Ojo de entorno:** el humo reutiliza cualquier Vite en el puerto 5173, y había uno del repo `operations360/AuthModule` que pide rutas viejas de la API (404). Con un Vite de esta rama en 5174 (`E2E_WEB_URL=http://localhost:5174`) pasa.

**Para W3:** E20 no apareció en los casos porque el usuario de prueba es admin (tiene `decideCartera`). Antes de W3 conviene probar a mano un cambio manual de `BLOQUEADA` con mora hecho por un comercial sin `decideCartera`, o por un rol propio con solo `update`.

## 12. Reabrir solicitudes cerradas (2026-12-11)

Al unir `feat/modelo-estandar` (commit `4ae89dd1`, traído de producción) entró el permiso `wasteRequest:reopen`: una solicitud `CERRADA` sin servicios activos vuelve a `PENDIENTE_COTIZACION` con motivo, solo con Cotización. La plantilla v1 lo reproduce: acción `REOPEN` en el catálogo, `CERRADA` deja de ser final (queda en categoría `COMPLETED`; la única etapa final es `RECHAZADA`), requisito `SIN_SERVICIOS` (`sin-servicios-activos`) en `CERRADA` y la salida `REOPEN` marcada `allows_loop`. La migración `20261211090000_w1_reabrir_solicitud_cerrada` agrega lo mismo a las v1 ya publicadas (apaga los triggers de inmutabilidad durante el parche; la rama no se ha desplegado). Las 108 versiones publicadas de la base local quedaron iguales a la plantilla.

## 13. W3 · diseño (2026-12-11, T1 a T10 aprobadas por el dueño el 2026-12-11)

Hoy hay 13 escrituras de estado: 11 en `waste-requests.service.ts` (vía `updateStatus`, `applyQuote` y `acceptQuote` del repositorio, que terminan en `writeStatus`) y 1 en `waste-request-progress.service.ts` (`order.updateMany` directo). El historial lo escribe el trigger `order_status_changes_record`. El enum `WasteRequestStatus` lo usan `orders.status`, `order_status_changes.from_status/to_status` y 3 importaciones de `@prisma/client`; hay SQL directo con `status` en 8 archivos.

| # | Pregunta | Recomendación |
|---|---|---|
| T1 | ¿W3 de una vez o en dos partes? | **Dos.** **W3a**, base sin cambio de comportamiento: `status` a texto con llave `(workflow_version_id, status)`, `workflow_version_id` no nulo, columnas nuevas del historial, el motor escribe el historial en la misma transacción y se quita el trigger, idempotencia y concurrencia. **W3b**, el motor decide: cada método dispara su acción y el flujo da el destino, `POST /orders/:id/transitions`, `PATCH status` traducido, requisitos manuales, E20 y E21. Cada parte con su foto de la API y su commit |
| T2 | ¿Dónde vive el motor? | `pom/order-workflow/application/order-transition.service.ts` (`OrderTransitions.apply(order, action, input)`). El servicio de solicitudes sigue haciendo sus validaciones y efectos propios (cotización, cartera, programación); solo le pide el destino al motor y le pasa los datos que escribe junto con el estado. Los efectos de §6.4 que dependen del destino (`writeStatus` cancela propuestas y franjas) pasan a depender de la **categoría** (`CANCELLED`, `COMPLETED`) y de la acción, no del código |
| T3 | ¿Tipo de `status` en la API? | Texto en la base y en Prisma. En la API y en `@repo/shared` sigue el tipo `WasteRequestStatus` (los 10 códigos de BIOGER) hasta W4, porque ninguna empresa puede tener etapas propias antes de W5. Se borra el enum de Postgres y los `::"WasteRequestStatus"` del SQL directo |
| T4 | ¿Idempotencia y concurrencia? | Cabecera opcional `Idempotency-Key` en `POST /transitions` y `PATCH status`: repetida con la misma acción devuelve la solicitud sin volver a cambiar nada (único `(order_id, idempotency_key)`). Siempre: el cambio se escribe con `WHERE status = <origen>`; si otro lo movió antes, 409 `La solicitud cambió de estado; recarga e intenta de nuevo`. Las acciones del sistema (`START_EXECUTION`, `ERP_CLIENT_CREATED` por sincronización) usan una llave derivada de la acción y del último cambio |
| T5 | ¿Historial sin trigger? | El motor escribe `order_status_changes` con `action`, `trigger`, `workflow_version_id` y `requirements_snapshot` (los requisitos con su valor al salir). Las filas viejas quedan con `action` nulo. **Consecuencia:** un `UPDATE orders SET status` por SQL ya no deja historial; los casos 23, 36, 40 y 42 que preparan datos así se ajustan para insertar también la fila del historial (helper común en `scripts/modelo-estandar`) |
| T6 | ¿Qué hace `POST /orders/:id/transitions`? | Recibe `{ action, reason? }` y ejecuta solo acciones **no dedicadas** (`REVIEW`, `BLOCK`, `TO_QUOTE`, `TO_SCHEDULING`, `REQUOTE`, `BACK_TO_QUOTE`, `CLOSE`, `REJECT`, `REOPEN`). Las dedicadas siguen en sus endpoints (cotizar, decidir cartera, revalidar, aceptar o rechazar desde el portal), porque llevan datos propios. Permiso: el de la salida. `PATCH /orders/:id/status` sigue igual por fuera y por dentro busca la acción manual que lleva de la etapa actual a ese destino; si hay dos, gana la de menor prioridad que se cumpla |
| T7 | ¿`GET /orders/:id/transitions` (acciones disponibles con lo que falta) en W3 o W4? | **W3, solo API** (es aditivo y lo usan las pruebas). La web lo empieza a leer en W4 |
| T8 | ¿Requisitos manuales en W3? | Sí en la API: `POST` y `DELETE /orders/:id/requirements/:code` (marcar y quitar, ligado a la entrada en la etapa, E8). El flujo de BIOGER no tiene ninguno, así que se prueba con pruebas unitarias y con una versión de prueba en una empresa de prueba creada por el caso nuevo. La pantalla espera a W4 |
| T9 | ¿E20 y E21? | Entran en W3b como se aprobaron. E20: el comercial sin `decideCartera` ya no puede sacar de `BLOQUEADA` una solicitud con mora confirmada por el cambio manual (403). E21: asignar responsable, confirmar programación, agregar vehículo y reprogramar entrega dejan de tocar `statusChangedAt`/`statusChangedBy` |
| T10 | ¿Qué pasa con la sombra de W2? | Se quita al final de W3b. Sus comparaciones pasan a pruebas del motor con los mismos casos. El caso 48 se reescribe para leer el historial (acción por fila) en vez del log |

**Pruebas de W3a:** foto de la API idéntica (sin excepciones); casos 05 a 48 con los mismos fallos de siempre; historial con las mismas filas que antes para los mismos pasos. **Pruebas de W3b:** foto idéntica salvo E20/E21; pruebas del motor por acción; caso nuevo con `POST /transitions`, idempotencia, 409 por concurrencia y un requisito manual.

## 14. W3a hecho (2026-12-11)

**Qué se hizo:**
- Migración `20261211100000_w3a_estado_texto_historial`: se quita el trigger `order_status_changes_record`; `orders.status`, `order_status_changes.from_status` y `to_status` pasan a texto (conversión que conserva los datos); `orders.workflow_version_id` no nulo; llave `orders (workflow_version_id, status)` → `workflow_states (version_id, code)` con `RESTRICT`; `order_status_changes` gana `workflow_version_id` (no nulo, llenado desde la solicitud), `action`, `trigger`, `idempotency_key` (único por solicitud) y `requirements_snapshot`; se borra el enum `WasteRequestStatus`.
- `pom/order-workflow/infrastructure/order-status-history.ts`: `recordOrderStatusChange` (la fila del historial, en la misma transacción), `lockOrderStatus` (`FOR UPDATE`), `assertOrderStatus` (409 si el estado cambió), `statusChangeInstant` (la misma fecha que ponía el trigger), `defaultOrderWorkflowVersionId` y `normalizeIdempotencyKey`.
- Repositorio de solicitudes: `create` liga la versión por defecto y escribe la fila de entrada; `writeStatus` bloquea la fila, compara `expectedStatus` y escribe la fila si el estado cambió. `updateStatus` corre ahora en una transacción y los efectos (cancelar propuestas y franjas) van después, fuera de ella, como antes. Las 13 escrituras de `waste-requests.service.ts` pasan `expectedStatus`, también las 4 que no cambian el estado (antes podían devolver en silencio un estado que otro acababa de cambiar).
- Avance a ejecución: escribe solo si la solicitud sigue en el estado leído y deja su fila del historial.
- `PATCH /orders/:id/status` acepta `Idempotency-Key` (hasta 200 caracteres): repetida, devuelve la solicitud sin cambiar nada; si una petición igual gana la carrera, la otra recibe la misma respuesta en vez del 409.
- En TypeScript el tipo sigue siendo `WasteRequestStatus` de `@repo/shared`; Prisma devuelve texto y `asOrderStatus` lo convierte (T3).
- Scripts: `setOrderStatus` en `casos/lib.mjs` (cambia el estado y deja la fila del historial en una sola sentencia) reemplaza 11 `update orders set status` de los casos 23, 36, 40, 42 y 48; `call` acepta cabeceras. Los seeds `seed-etapa2` y `seed-prueba-bascula` ligan la versión y escriben la fila.

**Pruebas:**
- API: 106 suites, 1293 pruebas en verde (nuevas: `order-status-history.spec.ts` y la fila del historial en `waste-request-progress.service.spec.ts`). Web: tipos en verde.
- Foto de la API, vieja (W2, 3012) contra nueva (W3a, 3002) sobre la base migrada: 857 respuestas idénticas; dos corridas de la vieja también idénticas entre sí.
- Casos 05 a 48 contra W3a: fallan los mismos de siempre (12, 17, 18, 20, 21, 23, 28, 30, 39 y 43). El 35 y el 47 se ajustaron: el 35 exigía que ninguna tabla `order%` tuviera `jsonb` y ahora excluye `order_status_changes.requirements_snapshot`; el 47 cuenta las filas de la plantilla con `REOPEN` (13 requisitos, 39 salidas, 18 exigencias, 20 condiciones). El 48: 20 `ok`, 0 diferencias.
- Caso nuevo `casos/49`: sin enum ni trigger, estado texto, la llave rechaza un estado ajeno al flujo, la fila del historial con usuario, motivo, llave y versión, repetir la llave no cambia nada, otra llave sobre la misma transición da 400, llave larga 400: 14/14.
- Historial después de la corrida: 868 filas, cada solicitud con historial, la última fila igual al estado de la solicitud y la misma versión de flujo; los únicos 2 cortes de cadena ya existían antes de W3a.

## 15. W3b hecho (2026-12-11)

**Qué se hizo:**
- `pom/order-workflow/domain/order-transition.ts`: `decideOrderTransition` (destino de una acción, con los requisitos que faltan por nombre), `decideManualTarget` (para `PATCH status`: la acción manual no dedicada que lleva al destino pedido, prefiere la que se cumple), `requirementsSnapshot` (foto de los requisitos de la etapa de origen; `null` si la comprobación no se calculó) y `orderStatusEffect` (efectos por categoría y acción, H-W4).
- `OrderTransitions` (`application/order-transitions.service.ts`): lee la versión de la solicitud, arma el contexto (comprobaciones de la solicitud y de lo que el servicio acaba de calcular, servicios de la empresa, requisitos manuales marcados desde la entrada a la etapa) y devuelve destino, categoría y registro para el historial. 400 si la salida no existe (con el mensaje de siempre en `PATCH status`), 422 si falta un requisito, 403 si falta el permiso de la salida (E20). `view` arma lo que devuelve `GET /orders/:id/transitions`.
- `OrderRequirements` (`application/order-requirements.service.ts`): marcar y quitar requisitos manuales de la etapa actual; la marca queda ligada a la fila del historial con la que la solicitud entró a la etapa (E8), así que deja de contar al salir.
- `waste-requests.service.ts`: las 9 escrituras que cambian el estado (registrar, revalidar ×2, cerrar, cambio manual, cotizar, decidir cartera, aceptar ×2, rechazo del cliente) piden el destino a `nextStatus` y escriben ese destino con su registro; el código conserva sus validaciones, mensajes y efectos. Los motivos de entrada y `pendienteDeProgramacion` salen de la categoría de la etapa. Cotizar resuelve antes de generar los documentos.
- Avance a ejecución: `START_EXECUTION` pasa por el flujo; si el flujo no la permite, no cambia el estado y lo anota en el log.
- Repositorio: los efectos (cancelar propuestas y franjas) leen `transition.effect` en vez del código de destino; el historial guarda `action`, `trigger` y `requirements_snapshot`.
- E21: asignar responsable, confirmar programación, agregar vehículo y reprogramar entrega ya no escriben estado, motivo, fecha ni autor (`status` opcional en `WasteRequestStatusUpdate`); los 4 métodos dejaron de recibir el usuario. Reprogramar entrega ahora solo relee la solicitud.
- Endpoints nuevos: `GET /orders/:id/transitions`, `POST /orders/:id/transitions` (`{ action, reason? }`, `Idempotency-Key`; las acciones dedicadas responden 400), `POST` y `DELETE /orders/:id/requirements/:code`. Esquemas y tipos en `@repo/shared` (`workflow/order-transition-api.ts`).
- T10: se borró la sombra (`order-workflow-shadow.service.ts`, `workflow-shadow.ts` y su prueba). Las pruebas de `orderChecks` pasaron a `order-transitions.spec.ts`, con pruebas nuevas del motor y del servicio (destino, 400, 422, E20 con y sin mora, requisito manual marcado y sin marcar).
- Casos: `setOrderStatus` marca sus filas con la acción `PRUEBA_SQL`. El caso 48 (`48-flujo-manda.mjs`) ya no lee el log: comprueba que toda fila desde `CASOS_DESDE` tiene acción, foto de requisitos y el disparador que corresponde. El 47 cuenta solo el flujo por defecto. Caso nuevo 50.

**Diferencias para el dueño:**
- E20 y E21, como se aprobaron.
- Asignar responsable en una solicitud `PENDIENTE_COTIZACION`, `CERRADA` o `RECHAZADA` ya no cancela propuestas ni franjas pendientes (antes se disparaba porque reescribía el mismo estado).

**Pruebas:**
- API: 106 suites, 1296 pruebas en verde. Web: tipos en verde.
- Foto de la API, W3a (3012) contra W3b (3002) sobre los mismos datos: 874 respuestas idénticas; dos corridas de W3a iguales entre sí.
- Casos 05 a 50 contra W3b: fallan los mismos de siempre (12, 17, 18, 20, 21, 23, 28, 30, 39 y 43) y el 14, que choca otra vez con un servicio de una corrida anterior a la misma hora (ya pasó en C6.9 y W2). El 47 se ajustó (13/13). El 48: 17/17; el flujo decidió registrar, bloquear, aprobar mora, pasar a cotizar, revisar, rechazar, cerrar, revalidar, aceptar y rechazar del cliente. Sin recorrer en local, igual que en W2: enviar cotización (motor de plantillas) e iniciar ejecución (pesaje).
- Caso nuevo `casos/50`, 22/22: crea en BIOGER un flujo de prueba que no es el de por defecto (`PRUEBA_W3B`, inactivo, copia del v1 con el requisito manual `REVISADO` que exige Bloquear), pasa a él una solicitud y prueba GET y POST `transitions`, 422 sin el requisito, marcar, no duplicar, quitar, 400 para un requisito automático, 404 para uno ajeno, la fila del historial con acción, disparador, foto y versión, idempotencia, que la marca no cuenta en la etapa siguiente, 400 para acciones dedicadas o ausentes; E20 con un rol propio (`prueba_w3b`, solo leer y actualizar solicitudes): 403 con mora y 200 sin ella; E21 con asignar responsable. Devuelve la solicitud a su flujo y estado.
- Historial: 916 filas, cada solicitud con historial y la última fila igual a su estado. 4 filas tienen otra versión que la solicitud: son del caso 50, hechas mientras la solicitud estaba en el flujo de prueba (el historial guarda la versión con la que se hizo el cambio).

**Hallazgo aparte (no es de W3b):** `GET /schedule` y `GET /schedule/week` sin fecha responden 500 (`parseDateOnly` sobre `undefined`) en vez de 400. Lo provoca uno de los casos.

## 16. W4 · diseño (2026-12-11, U1 a U8 aprobadas por el dueño el 2026-12-14)

**Inventario.** Fuera de la plantilla, el código pregunta por el código del estado en unos 80 lugares: API 18 archivos (la mayoría en `waste-requests.service.ts`, más el asistente, Siesa, programación, citas de entrega y cobertura de contrato), web 16 archivos (detalle, tabla y formulario de estado de solicitudes, tablero, asistente de creación, portal del cliente con su línea de tiempo) y `@repo/shared` 5 (`WASTE_REQUEST_STATUS_TRANSITIONS`, etiquetas, colores, estado "pendiente de programación" para mostrar). Hay coincidencias que no son de solicitudes (propuestas de entrega, viajes, correos con `APROBADA`/`RECHAZADA`) y se dejan.

Se agrupan en tres clases:
1. **Guardas de una acción** (p. ej. `status !== 'PENDIENTE_COTIZACION'` antes de cotizar, `!== 'BLOQUEADA'` antes de decidir cartera, `!== 'COTIZADA'` antes de responder): pasan a "¿la etapa actual tiene esta acción?", con el mismo mensaje de error.
2. **Agrupaciones** (en curso, final, cartera congelada, estados con contrato, elegibles para citas, filtros por omisión, lista del asistente): pasan a categoría.
3. **Textos y colores** (etiquetas, insignias, opciones del formulario, filtros): salen del flujo de la empresa.

| # | Pregunta | Recomendación |
|---|---|---|
| U1 | ¿W4 de una vez o en dos partes? | **Dos.** **W4a, API:** cada solicitud trae su etapa (`workflowState: { code, name, clientName, category, color }`); `GET /orders/workflow` da las etapas del flujo por defecto de la empresa (para filtros y leyendas); las guardas pasan a acción disponible y las agrupaciones a categoría. Foto de la API igual salvo el campo nuevo. **W4b, web:** pantallas con nombres, colores, botones y requisitos desde los datos |
| U2 | ¿Qué pasa con `WASTE_REQUEST_STATUS_TRANSITIONS`, `isManualWasteRequestStatusTarget` y `statusAfterReview`? | Se borran al final de W4b. `changeStatus` deja de consultarlos: el flujo ya dice si la salida existe (el mensaje de 400 es el mismo). Las reglas que hoy solo están en el código de `changeStatus` (reabrir sin servicios, devolver a cotización sin servicios, cliente verificado para programar) ya son requisitos del flujo y se quitan del código |
| U3 | ¿Cómo se ve el formulario de cambio de estado? | Igual que hoy (lista de destinos y motivo), pero alimentado por `GET /orders/:id/transitions`: una opción por acción, con el nombre de la acción y, si está bloqueada, lo que le falta. **Cambian unos textos:** hoy las opciones dicen "Pendiente de programación" o "Volver a cotización" (textos armados en la web); pasarían a decir el nombre de la acción del flujo ("Pasar a programación", "Devolver a cotización"). ¿Se aceptan los nombres del flujo, o se ajustan los nombres de las acciones de la plantilla para que queden idénticos a hoy? Recomiendo ajustar la plantilla (migración como la de `REOPEN`) para que BIOGER no note el cambio |
| U4 | ¿Dónde se muestran los requisitos? | En el detalle de la solicitud, una sección "Qué falta para avanzar" con los requisitos de la etapa (cumplido, pendiente) y, si son manuales, una casilla para marcarlos (con permiso). BIOGER no tiene manuales: verá solo los automáticos. ¿Se muestran también a BIOGER o solo cuando la etapa tiene requisitos manuales? Recomiendo mostrarlos siempre que la etapa tenga requisitos, plegados por omisión |
| U5 | ¿El portal del cliente? | Su línea de tiempo y sus textos están armados para el flujo de BIOGER (`portal-timeline.ts`, `portal-status.ts`). En W4b solo cambian el nombre (usa `clientName` de la etapa si existe, si no `name`) y las preguntas por agrupación (categoría). La línea de tiempo por etapas configurable espera a conocer el flujo de Gan Dynamic |
| U6 | ¿"Pendiente de programación" (estado de mostrar)? | Se queda como hoy: es `PROGRAMADA` + `pendienteDeProgramacion`, una marca del código, no una etapa. Se calcula por categoría `SCHEDULED` en vez de por código |
| U7 | ¿La plantilla para empresas nuevas (E18: con Cotización la solicitud entra a cotizar)? | Se deja para W5 con las versiones: cambiar la plantilla de entrada exige que el flujo nuevo y el viejo convivan, y eso es W5 |
| U8 | ¿Cómo se prueba? | API: foto igual salvo `workflowState` y la ruta nueva; casos 05 a 50. Web: una foto nueva del **texto visible** de BIOGER (Playwright: lista de solicitudes, detalle de 10 solicitudes en estados distintos, formulario de estado, portal) antes y después; igual salvo la sección de requisitos (U4) y lo que se decida en U3. Caso nuevo: flujo propio en terew con una etapa de nombre distinto y un requisito manual, que la web muestra sin cambios de código |

## 17. W4a hecho (2026-12-14)

La API deja de preguntar por códigos de estado de BIOGER fuera de la plantilla: pregunta por la categoría de la etapa o por si la etapa ofrece una acción.

- `@repo/shared/workflow/order-stage.ts`: `OrderWorkflowStateRef` (`code`, `name`, `clientName`, `category`, `color`), `OrderWorkflowStages`, y las agrupaciones por categoría `ORDER_IN_PROGRESS_CATEGORIES` (`SCHEDULED`, `IN_PROGRESS`), `ORDER_CLOSED_CATEGORIES` (`COMPLETED`, `CANCELLED`), `ORDER_CONTRACTED_CATEGORIES` (las tres de contrato) con `isOrderInProgress` e `isOrderClosedCategory`. `isWasteRequestOverdue` recibe la categoría.
- Cada solicitud trae `workflowState`, leído de la etapa de **su** versión del flujo (relación `orders (workflow_version_id, status)` → `workflow_states`), en la API interna y en el portal.
- `GET /orders/workflow` (`wasteRequest:read`): etapas del flujo por defecto de la empresa, en orden, con `isInitial`/`isFinal`.
- `OrderStages` (`pom/order-workflow/application/order-stages.service.ts`, sin dependencias de better-auth): `offers(orden, acción)`, `stages`, `defaultVersionId`. `OrderTransitions` los reexpone y suma `manualOption` (la salida manual que lleva al destino pedido, sin evaluar requisitos ni permisos).
- **Guardas → acción ofrecida**, con el mismo mensaje: cotizar y sus pasos previos (`QUOTE_SEND`), decidir cartera (`CREDIT_APPROVE`), responder la cotización y subir documentos de autorización (`CLIENT_ACCEPT`), revalidar con el ERP y "esperando al ERP" en propuestas de entrega, sincronización de Siesa y detalle de propuestas (`ERP_CLIENT_CREATED`).
- **Agrupaciones → categoría**: en curso (servicio, repositorio, avance, filtros, vencidas, listas para cerrar), cartera congelada (cerrada o rechazada), cobertura de contrato y elegibilidad de citas, resumen de reportes (cotizadas + programadas + cerradas + rechazadas por categoría, agrupando por versión y estado). El avance pasa a ejecución si la etapa ofrece `START_EXECUTION` (`decideProgressActions` recibe categoría y `offersStartExecution`, devuelve `startExecution`).
- **`changeStatus` (U2)** ya no usa `isManualWasteRequestStatusTarget` ni `statusAfterReview`: la salida sale de `manualOption` (400 con el mensaje de siempre si no existe), el motivo lo pide `requiresReason` de la salida, y las reglas que solo vivían en el código (permiso para reabrir, reabrir sin servicios, cliente verificado para programar, devolver a cotización sin servicios) quedan en los requisitos y permisos del flujo. **Cambian esos mensajes:** ahora son los del flujo (422 `No se puede …: falta …` y 403 `No tienes permiso para "Reabrir" (wasteRequest:reopen).`) en vez de 400/403 con texto propio. `carteraOverdueApproved` y `pendienteDeProgramacion` salen de la categoría y la acción. Las funciones viejas de `@repo/shared` siguen porque la web las usa; se borran en W4b.
- El asistente toma la lista de códigos de `wasteRequestStatusSchema`; el enum por empresa espera a W5.

**Pruebas:** API 106 suites, 1296 pruebas (ayudante `pom/order-workflow/testing/template-workflow.ts` con la etapa y las salidas de la plantilla). Web compila. Foto de la API: HEAD (`w4a-antes`, dos corridas iguales) contra W4a (`w4a-despues`), 882 respuestas: 29 cambian solo por `workflowState`; la otra es una foto de pesaje que el worktree de HEAD no tenía en disco. Casos 05 a 50: fallan los mismos de siempre (12, 17, 18, 20, 21, 23, 28, 30, 39 y 43); el 14 pasó. Caso nuevo 51 (8/8): etapas por defecto, `workflowState` en la lista, una solicitud en un flujo de prueba (`PRUEBA_W4A_ETAPA`, inactivo) muestra el nombre de su versión, 400 por salida inexistente y por motivo que pide el flujo.

## 18. W4b hecho (2026-12-14)

Las pantallas leen etapas, acciones y requisitos del flujo de la empresa. El dueño aprobó el 2026-12-14, además de U1 a U8, el riel de etapas, el panel "Qué falta para avanzar" con el siguiente paso, el historial de etapas y guardar el tono de color en la etapa.

**API y `@repo/shared`**
- Plantilla: el color de cada etapa es un tono (`OrderStageTone`: `yellow`, `red`, `amber`, `sky`, `emerald`, `teal`, `zinc`, `rose`), el que la web ya usaba. Las salidas manuales llevan la etiqueta que la web mostraba como destino ("Pendiente de cotizar", "Pendiente de programación", "Volver a cotización", "Renegociar (pendiente de cotizar)", "Bloqueada", "Cerrada", "Rechazada"). Los mensajes de error usan el verbo del catálogo (`ORDER_WORKFLOW_ACTIONS`), así que no cambian. Migración `20261214100000_w4b_etiquetas_y_tonos` (apaga los triggers de inmutabilidad, como la de `REOPEN`) aplica lo mismo a las v1 publicadas.
- `GET /orders/workflow` suma por etapa `actions` (todas las acciones que salen de ella) y `manualExits` (salidas manuales no dedicadas posibles con los servicios de la empresa). `GET /orders/:id/transitions` ordena las acciones por la posición de la etapa destino.
- `GET /orders/:id/history` (`wasteRequest:read`): historial de etapas con nombre de origen y destino de la versión de cada fila, acción, quién y motivo.
- `ClientDeliveryReference` (referencias de entregas del portal) trae `workflowState`.
- Se borraron `WASTE_REQUEST_STATUS_TRANSITIONS`, `wasteRequestStatusTransitions`, `isManualWasteRequestStatusTarget`, `statusAfterReview`, `canChangeWasteRequestStatus`, `canReopenWasteRequest`, `isWasteRequestInProgress`, las listas de estados de sistema e "en curso", y las etiquetas, variantes y tonos por código. `order-workflow-template.spec.ts` guarda una copia fija de las reglas viejas para seguir probando que la plantilla ofrece lo mismo.
- `orderStageDisplay` y `orderDisplayStages` resuelven nombre (o nombre para el cliente) y tono; "Pendiente de programación" sigue siendo un estado solo para mostrar (etapa en curso con `pendienteDeProgramacion`).

**Web**
- Insignia, tabla, tablero (columnas, ocultar columnas, aviso de cartera), filtro de estado, reportes por estado y confirmación del asistente salen del flujo.
- Detalle: riel de etapas (camino principal por categoría, la etapa actual resaltada con su tono y los desvíos insertados en su lugar), panel plegado "Qué falta para avanzar" (requisitos cumplidos o pendientes, casillas para los manuales y el siguiente paso con lo que falta) e historial de etapas en la pestaña Historial (reemplaza "Último cambio de estado").
- Formulario de cambio de estado: una opción por acción del flujo; las bloqueadas se ven deshabilitadas con lo que falta (antes no aparecían). Envía `POST /orders/:id/transitions`.
- "Cambiar estado" en la tabla aparece si la etapa tiene una salida manual que el usuario puede usar; en una solicitud cerrada con servicios aparece para quien puede reabrir y el formulario explica por qué no se puede. En el detalle aparece solo si hay una acción disponible, como antes.
- Portal: nombre para el cliente de la etapa, agrupaciones por categoría. Los textos propios de BIOGER por etapa se quedan, con un texto genérico por categoría para etapas que no conoce. La línea de tiempo configurable espera al flujo de Gan Dynamic (U5).
- Ocultar columnas del tablero por omisión sigue usando los códigos `BLOQUEADA`, `CERRADA`, `RECHAZADA` (preferencia de pantalla; los códigos que una empresa no tenga se ignoran).

**Pruebas**
- API 1296 pruebas. Web compila, regla de arquitectura en orden. El lint de la web ya fallaba antes por supresiones sobrantes en archivos que W4b no toca (`PickupLocationMap.tsx`, `user-preferences.ts`); no se podaron.
- Foto del texto visible (`apps/web/e2e/texto-solicitudes.spec.ts`, `out/texto/antes` y `out/texto/despues`): lista, tablero, 10 detalles en 9 estados, menús de acciones, formularios de estado y portal. Igual línea por línea salvo las líneas nuevas del riel y del panel (0 líneas quitadas). Para cubrir más estados se pasaron 4 solicitudes programadas de la base de pruebas a `COTIZADA`, `PENDIENTE_COTIZACION`, `RECHAZADA_CLIENTE` y `RECHAZADA` con `setOrderStatus`.
- Caso nuevo 52 (3/3): flujo de prueba no por defecto en BIOGER (`PRUEBA_W4B_WEB`) con `COTIZADA` renombrada y un requisito manual para cerrar; la web muestra el nombre en la insignia, el riel y la lista, el requisito con su casilla, "Cerrada" deshabilitada con lo que falta y habilitada al marcarlo, sin cambios de código. terew no tiene solicitudes ni catálogos para crearlas, por eso el caso usa BIOGER.

## 19. W5 · diseño (2026-12-14, por aprobar; pantallas aprobadas por el dueño el 2026-12-14)

**Objetivo.** Que el superadmin (E15) vea y edite el flujo de solicitudes de una empresa sin tocar código ni base: etapas, salidas, requisitos y condiciones, en borradores que se validan, se prueban y se publican como versión nueva; que las solicitudes abiertas pasen a la versión nueva de forma controlada (E13); y que una salida manual propia pueda mandar un correo (E14) por una cola.

Maqueta aprobada (lienzo de diseño): https://claude.ai/artifact/D4basUJb7KgDCYpHg5XrFC. Tres tableros: el editor con una etapa seleccionada, el editor con la pestaña Probar y el mapa de migración v1 → v2.

### 19.1 Pantalla: editor de flujos con React Flow

Ruta `/workflows` (Plataforma → "Flujos de solicitudes", solo superadmin, sobre la empresa activa). Tres zonas, con el estilo Canopy (grises, un solo verde para lo principal, ámbar para lo pendiente, sin sombras):

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ Solicitudes · v2 borrador ▾   [Ordenar] [Validar] [Publicar v2]  v1 publicada    │
├────────────┬───────────────────────────────────────────────────┬─────────────────┤
│ Etapas     │   (Entrada)──Registrar──►┌──────────────┐         │ Etapa           │
│ + Abierta  │        │                 │● Programada  │         │ Nombre  [     ] │
│ + Bloqueo  │        ▼                 │ En curso     │         │ Para el cliente │
│ + Cotiz.   │ ┌──────────────┐ Pasar a │ 3 requisitos │         │ Categoría  [▾]  │
│ + Cotizada │ │● Bloqueada   │────────►└──────────────┘         │ Color      [▾]  │
│ + Program. │ │ Bloqueo      │                 │ Cerrar         │ Requisitos      │
│ + En curso │ └──────────────┘                 ▼                │  ☐ Póliza  (m)  │
│ + Cerrada  │                           ┌──────────────┐        │  ✓ Tarifas (a)  │
│ + Cancel.  │                           │● Cerrada     │        │ [+ requisito]   │
│            │                           └──────────────┘        │                 │
├────────────┴───────────────────────────────────────────────────┴─────────────────┤
│ 2 problemas: "Cotizada" no tiene salida · "Aceptar" lleva a una etapa final       │
└──────────────────────────────────────────────────────────────────────────────────┘
```

- **Lienzo (React Flow 13, flujo controlado).** Cada etapa es un nodo propio (`StageNode`): punto del tono, nombre, categoría en gris, marcas "Inicial"/"Final" y cuántos requisitos tiene. Cada salida es un edge propio (`ExitEdge`) con la etiqueta de la acción; el que dispara lo indica el trazo: persona sólido, cliente con ícono, sistema punteado. Si una acción tiene varios destinos por prioridad (E5), cada uno es un edge con su número. Las reglas de entrada salen de un nodo fijo "Entrada". Fondo de puntos, controles de zoom y minimapa; el seleccionado se marca en verde.
- **Paleta a la izquierda.** Arrastrar una categoría al lienzo crea una etapa de esa categoría (patrón de arrastrar desde la barra lateral con `screenToFlowPosition`). Unir dos etapas con el mouse crea una salida manual y abre su formulario.
- **Barra superior.** Ruta, aviso de modo soporte con la empresa, selector de versión ("v2 · Borrador"), fecha de la versión publicada, solicitudes abiertas en ella y estado de guardado. Botones Ordenar, Validar y Publicar (el único verde). No hay botón de simular: probar vive en el inspector (§19.4).
- **Inspector a la derecha, con tres pestañas: Etapa, Salidas y Probar.** Se edita en formularios, no dentro del nodo. El código de la etapa se muestra pero no se cambia. Etapa: nombre, nombre para el cliente, categoría, tono, inicial/final y requisitos (automáticos del catálogo de comprobaciones o manuales con permiso). Salida: acción (del catálogo), destino, quién la dispara, permiso, motivo obligatorio, prioridad, condiciones (catálogo y servicios de la empresa) y requisitos que exige (solo de la etapa de origen, como pide el trigger).
- **Barra de problemas abajo.** El validador que ya existe (`validateWorkflow`) corre en el navegador con cada cambio; al hacer clic en un problema se centra la etapa o salida.
- **Acomodo.** Las posiciones se guardan por versión. Si no hay, un botón "Ordenar" acomoda de izquierda a derecha por categoría con dagre; también se acomoda solo al crear una versión desde una plantilla.

### 19.2 Versiones y publicación

- Una versión publicada no se toca (trigger de W1). "Nueva versión" copia la publicada en un **borrador**; solo hay un borrador por flujo.
- El borrador se guarda entero: `PUT /admin/workflows/:id/draft` reemplaza en una transacción sus etapas, requisitos, salidas y condiciones. Más simple que un endpoint por elemento y el lienzo ya tiene todo el grafo.
- "Publicar" valida en el servidor (el mismo validador más las llaves de la base), marca el borrador `PUBLISHED` y la versión anterior `ARCHIVED`. Las solicitudes nuevas entran a la versión nueva; las abiertas siguen en la suya hasta migrarlas (§19.3).
- Reglas de seguridad del editor: las acciones dedicadas que el código dispara (registrar, enviar cotización, aceptar, rechazar del cliente, revalidar con el ERP, iniciar ejecución) deben existir en la versión desde las etapas donde el código las usa; una etapa con solicitudes abiertas no se puede borrar del borrador sin decir a dónde van al migrar.

### 19.3 Migrar solicitudes abiertas: mapa v1 → v2

Después de publicar, la pantalla "Migrar a vN" es un mapa en dos columnas con el mismo lienzo de React Flow: a la izquierda las etapas de la versión anterior, cada una con cuántas solicitudes abiertas tiene; a la derecha las de la versión nueva. Las de mismo código vienen unidas por una línea con "N solicitudes". Una etapa que la versión nueva quitó sale en ámbar con una línea punteada "¿a dónde va?" hacia una casilla vacía; el superadmin la arrastra (une) a una etapa de la derecha. Las etapas cerradas y canceladas salen en gris ("se quedan en v1") y no se migran. A la derecha, un resumen: abiertas, listas y sin destino, qué hace la migración, la opción "Migrar después las que no tengan destino" y el botón "Migrar N solicitudes", deshabilitado mientras falte un destino. En una transacción: se cambia `workflow_version_id` y `status`, se escribe el historial con la acción de sistema `MIGRATE` y el motivo "Migración a la versión N". Las marcas manuales no pasan (E8). Se puede migrar por partes (por etapa).

### 19.4 Probar una etapa (pestaña del inspector)

Sin modo aparte: con una etapa seleccionada, la pestaña **Probar** del inspector lista sus salidas con el resultado de cada una (visto verde si se puede tomar, ámbar con "Falta: …" si no, y si pide motivo), calculado con el motor puro (`resolveTransition`, `availableActions`) sobre el borrador. **Supuestos** muestra solo las comprobaciones que piden las salidas de esa etapa, como casillas. Un campo permite cargar los datos de una solicitud real por folio (sus comprobaciones salen de `GET /orders/:id/transitions`). En el lienzo, las salidas de la etapa se pintan verde o ámbar y el resto se atenúa. No cambia ninguna solicitud ni llama a la API salvo para cargar una real.

### 19.5 Efectos configurables (E14)

Tabla `workflow_transition_effects` (§4.3) con un solo efecto al principio: **enviar correo** (al cliente, al responsable de la solicitud o a los miembros de un rol), con asunto y texto con variables (`{folio}`, `{etapa}`, `{motivo}`, `{cliente}`). Solo en salidas manuales no dedicadas: los correos de hoy siguen en el código. Al aplicar la salida se escribe `workflow_effect_outbox` en la misma transacción que el cambio de estado; un procesador de BullMQ lo envía con reintentos, como la cola de correo.

### 19.6 Fases

| Fase | Qué | Pruebas | Riesgo |
|---|---|---|---|
| **W5a** | API de flujos (leer versiones, crear borrador, guardar, validar, publicar, posiciones) y la pantalla con React Flow: lienzo, paleta, inspector (Etapa, Salidas, Probar), problemas y acomodo | Unitarias del guardado y de la publicación; caso nuevo que crea un borrador para terew, lo publica y crea una solicitud que entra a la versión nueva; humo de la pantalla | Medio |
| **W5b** | Migrar solicitudes abiertas entre versiones con el mapa v1 → v2 | Caso de migración en BIOGER: v2 con una etapa renombrada y otra quitada, migrar, historial con `MIGRATE` | Medio |
| **W5c** | Correos por salida con la cola | Caso con una salida manual que manda correo (Mailpit) | Bajo |

### 19.7 Preguntas

| # | Pregunta | Recomendación |
|---|---|---|
| V1 | ¿W5 en tres partes (editor, migración, correos)? | **Sí**, en ese orden, cada una con su visto bueno |
| V2 | ¿Dónde vive la pantalla? | Plataforma → "Flujos de solicitudes", solo superadmin, sobre la empresa activa (modo soporte). El permiso para el administrador de la empresa (`workflow:update`) se agrega cuando se decida |
| V3 | ¿Editar en el lienzo o en formularios? | **Lienzo para ver, mover y unir; formularios en el inspector para los datos.** Escribir dentro de los nodos es incómodo y choca con arrastrar |
| V4 | ¿Dónde se guardan las posiciones? | Columna `layout` (jsonb, `{ codigo: { x, y } }`) en `workflow_versions`, editable también en versiones publicadas porque no cambia el comportamiento. El trigger de inmutabilidad se ajusta para dejarla pasar |
| V5 | ¿Acciones manuales propias además del catálogo? | **Sí, solo manuales no dedicadas:** código propio (formato de siempre) y su nombre. Las acciones que dispara el código siguen siendo las del catálogo |
| V6 | ¿Requisitos automáticos propios? | **No.** Los automáticos salen del catálogo de comprobaciones del código (E6). Una empresa que necesite algo nuevo lo pide y se agrega al catálogo |
| V7 | ¿Librerías? | `@xyflow/react` 13 y `@dagrejs/dagre` para el acomodo. Sin componentes Pro. La marca de React Flow en el lienzo se queda visible salvo que se pague la suscripción Pro |
| V8 | ¿Plantillas al crear? | En W5a, "Nueva versión desde plantilla" con la actual de BIOGER y la de E18 "Con cotización" (la solicitud entra a cotizar). Otras plantillas cuando se conozca el flujo de Gan Dynamic |
| V9 | ¿Qué pasa con una solicitud en una etapa que el borrador quita? | Se puede quitar; al publicar, esas solicitudes siguen en la versión vieja hasta migrarlas (W5b), y la pantalla avisa cuántas quedan |
| V10 | ¿Correos en W5c a quién? | Al cliente, al responsable de la solicitud y a los miembros de un rol. Sin adjuntos |

**Respuestas del dueño (2026-12-14):**
- V1: sí, tres partes en ese orden.
- V2: en Plataforma, pero **con permiso**, no solo superadmin: permisos nuevos `workflow:read` (ver la pantalla), `workflow:update` (editar borradores) y `workflow:publish` (publicar y migrar). Por omisión los tiene solo `admin` el de ver; editar y publicar, el superadmin, hasta que se decida darlos a un rol.
- V3: como se recomienda.
- V4: **las versiones publicadas son inmutables, posiciones incluidas.** `layout` se guarda en la versión y solo se edita en el borrador; en una publicada el lienzo muestra las posiciones guardadas y "Ordenar" no guarda.
- V5: sí.
- V6: como se recomienda.
- V7: `@xyflow/react` y `@dagrejs/dagre`.
- V8: sí, pero por ahora todas las empresas usan el mismo flujo: "Nueva versión desde plantilla" ofrece solo la plantilla actual. La de E18 y otras esperan a que el cliente entregue sus plantillas y datos.
- V9: como se recomienda.
- V2 confirmado: `admin` trae solo `workflow:read`; `workflow:update` y `workflow:publish`, el superadmin hasta que se asignen a un rol.
- V10: **los destinatarios se configuran en cada salida**: el cliente de la solicitud, el responsable asignado, los miembros de uno o más roles, o correos fijos; se puede marcar más de uno.


## 20. W5a hecho (2026-12-14)

Editor de flujos con React Flow (`@xyflow/react` 13.1), versiones en borrador y publicación. dagre se usó al principio y salió con el orden por camino (ver "Orden del flujo" abajo).

**Permisos (V2).** Nuevos `workflow:read`, `workflow:update`, `workflow:publish` en `customStatement` (recurso del servicio Solicitudes). El rol `admin` trae solo `read`. El superadmin puede ver, editar y publicar siempre, aunque la empresa haya cambiado los permisos de `admin` (la API lo revisa en `WorkflowEditor.assertCan`, no con `@MemberHasPermission`; la ruta web lo deja pasar). La pantalla de roles muestra el recurso como "Flujos de solicitudes".

**Base.** Migración `20261214120000_w5a_layout_flujos`: `workflow_versions.layout` (jsonb, `{ codigo: { x, y } }`) y el trigger `workflow_version_status_guard` también impide cambiarla en una versión publicada (V4).

**API** (`pom/order-workflow/`, `WorkflowEditor` y `WorkflowsController`, ruta `/workflows`, servicio `ORDERS`):
- `GET /workflows`: flujos de la empresa con sus versiones y solicitudes abiertas por versión.
- `GET /workflows/catalog`: acciones, comprobaciones, servicios, permisos y plantillas.
- `GET /workflows/versions/:id`: definición, posiciones y solicitudes abiertas por etapa.
- `POST /workflows/:id/draft` (`{ from: PUBLISHED | TEMPLATE, templateCode? }`): un borrador por flujo (409 si ya hay).
- `PUT /workflows/versions/:id` (`{ definition, layout }`, esquema `saveWorkflowDraftSchema`): reemplaza el borrador en una transacción (`clearWorkflowDefinition` + `writeWorkflowDefinition`, sacada de `createFromTemplate`); 409 si la versión no es borrador; 422 si hay códigos repetidos, prioridades repetidas o salidas que exigen requisitos de otra etapa.
- `POST /workflows/versions/:id/validate`: `validateWorkflow` más las acciones que dispara el código (dedicadas, del sistema o del cliente) que la versión publicada tiene y el borrador quitó.
- `POST /workflows/versions/:id/publish`: valida, archiva la publicada y publica el borrador. Las solicitudes nuevas entran a la versión nueva; las abiertas siguen en la suya (V9).
- `DELETE /workflows/versions/:id`: descarta el borrador.
- Acciones manuales propias (V5): el validador ya las aceptaba (código válido y disparador manual).

**Web** (`features/pom/workflows/`, ruta `/workflows`, Plataforma → "Flujos de solicitudes"):
- Lienzo controlado: `StageNode` (tono, nombre, categoría, requisitos, solicitudes abiertas y fichas de salidas), nodo `Entrada`, `ExitEdge` (una línea por par de etapas, trazo por quién la dispara). El orden es automático (ver "Orden del flujo").
- Paleta para arrastrar o hacer clic y crear una etapa; unir dos etapas crea una salida manual propia (`PASAR_A_<ETAPA>`) y unir la Entrada crea una regla de registro.
- Inspector con pestañas Etapa (nombre, nombre para el cliente, categoría, tono, inicial/final, requisitos automáticos del catálogo o manuales con permiso), Salidas (lista, clic para editar) y Probar (§19.4, motor puro en el navegador; carga una solicitud real por folio). Al seleccionar una salida: acción del catálogo o propia, nombre, destino, quién la dispara, permiso, prioridad, motivo, permite volver, requisitos que exige y condiciones.
- Guardado automático del borrador (1,2 s después del último cambio). Problemas en vivo con `validateWorkflow`; "Validar" suma los del servidor; clic en un problema centra la etapa. Publicar y descartar con confirmación. Una versión publicada se ve en modo lectura; "Nueva versión" copia la publicada o parte de la plantilla (V8: solo la actual).
- `AppLayout` acepta `fullBleed` para pantallas a todo lo ancho. `index.css` declara el orden de capas `theme, base, xyflow, components, utilities`.

**Pruebas.** API 1304 (nuevas: `workflow-editor.service.spec.ts`). Web compila, lint de lo nuevo limpio, arquitectura en orden. Probado en el navegador con Playwright: ver la v1 publicada, crear el borrador, renombrar una etapa con guardado automático, Probar con "contrato firmado" apagado (Aceptar queda en ámbar con lo que falta). Caso nuevo 53 (15/15, repetible) en terew: borrador, guardado, 422 por prioridad repetida y por requisito repetido (antes daba 500; lo encontró la segunda corrida del caso), validación, no se publica sin una acción del sistema, publicar, versión anterior archivada, las solicitudes ven la etapa nueva, 409 al editar la publicada y la base no deja cambiar sus posiciones.
Casos 05 a 52: fallan los de siempre (12, 14, 17, 18, 20, 21, 23, 28, 30, 39 y 43); 52 pasa 3/3. Humo de Playwright 6/6, con `/workflows` agregada a las pantallas de admin.

**Orden del flujo (2026-12-14, después de ver el lienzo).** Con unas 40 salidas el dibujo de todas las líneas no se entendía. El dueño eligió, sobre la maqueta (fila "Ordenar el flujo" del mismo artifact), dos vistas con interruptor y el camino automático con opción manual:
- **Camino** (`lib/graph.ts`, `analyzeFlow`): el camino principal es una fila central de la Entrada al cierre; en automático es el recorrido hacia adelante (sin regresos ni cierres) que pasa por más etapas hasta una completada, sin contar bloqueos ni canceladas. Cada etapa fuera del camino se cuelga como desvío entre la etapa de la que sale y aquella a la que vuelve: arriba las de bloqueo, abajo las demás; las que no tienen entrada desde el camino quedan abajo a la izquierda y las finales fuera del camino abajo a la derecha. Solo se dibujan los tramos del camino (verde; punteado si no hay salida directa) y la entrada y la vuelta de cada desvío. Las demás salidas son fichas dentro de la etapa (↗ saltar, ↩ volver, ✓ cerrar, ⊘ rechazar); al pulsarlas se abren en el inspector. Las salidas entre el mismo par de etapas se agrupan en una línea y el inspector las lista por prioridad. Al seleccionar una etapa se dibujan todas sus salidas y el resto se atenúa. Las posiciones las calcula el código (no se arrastran) y se guardan en `layout` igual que antes.
- **Por fases** (`components/PhasesView.tsx`): columnas Entrada, Revisión, Cotización, Programación, Ejecución y Fin por categoría; cada etapa lista sus salidas como texto y los cierres como fichas. Para crear salidas se usa la vista Camino.
- **Manual**: en el inspector, "Camino principal" = Automático, Siempre o Nunca. Se guarda por etapa en `workflow_states.main_path` (null = automático; migración `20261214140000_w5a_camino_principal`) y en `WorkflowState.mainPath`.
- Pruebas: API del flujo 93; caso 53 16/16 (nueva: el camino manual se guarda con sí, no y automático); en el navegador, "Nunca en el camino" en Pendiente de cotizar la saca de la fila y queda guardado; humo 6/6.

**Arreglos al crear etapas (2026-12-14, commit `0723050d`).** Etapa nueva "Nueva etapa" con el nombre enfocado y código que sale del nombre hasta publicarla; avisos con nombres; "Agregar salida hacia" y "Agregar entrada desde" en la pestaña Salidas; descartar respondía 204 y el cliente lo leía como JSON (la pantalla se quedaba en el borrador borrado y el guardado automático reintentaba con 404 en bucle): ahora responde 200, el cliente acepta 204 y el guardado no reintenta solo.

## 21. W5c hecho (2026-12-15)

Correos configurables por salida (E14, V10). Solo en salidas manuales que no tienen pantalla propia (`dedicated`); los correos de hoy siguen en el código.

**Definición.** `WorkflowTransition.effects` (`@repo/shared`): `{ kind: 'send-email', to: { client, assignee, roles[], emails[] }, subject, body }`. Variables `{folio}`, `{cliente}`, `{etapa}`, `{etapa_anterior}`, `{accion}`, `{motivo}`, `{responsable}`, `{empresa}` (`WORKFLOW_EMAIL_VARIABLES`, `renderWorkflowText`). El esquema rechaza correos fijos mal escritos (400); el validador avisa `effect-not-allowed` (en una acción con pantalla propia, del sistema, del cliente o de entrada), `effect-no-recipients` y `effect-empty`. El catálogo del editor trae los roles de la empresa (`roles`: los de código más los propios activos).

**Base.** Migración `20261215100000_w5c_correos_por_salida`: `workflow_transition_effects` (inmutable en una versión publicada, mismo trigger que las condiciones) y `workflow_effect_outbox` (`status` PENDING, SENT, FAILED o SKIPPED; `attempts`, `last_error`, `recipients`, `next_attempt_at`, `sent_at`), ligada a la fila de `order_status_changes`.

**Envío.** `recordOrderStatusChange` escribe una fila por correo en la bandeja, en la misma transacción que el cambio (el registro de la salida, `OrderTransitionRecord.effects`, viene del motor). `WorkflowEffectsDispatcher` (`@Interval` de 5 s) toma filas pendientes con `FOR UPDATE SKIP LOCKED`, resuelve los destinatarios (correo del cliente = facturación o el de acceso, correo del responsable, miembros con alguno de los roles, correos fijos; sin repetir), reemplaza las variables con los nombres de la versión de la solicitud y lo pasa a la cola de correo (`MailPort.sendWorkflowNotice`, BullMQ con sus reintentos). Sin destinatarios queda SKIPPED; si falla, reintenta con espera doble (1, 2, 4… minutos) y a los 5 intentos queda FAILED.

**Web.** En el panel de la salida, "Mandar un correo al tomar esta salida": a quién (cliente, responsable, roles, otros correos), asunto, texto con botones de variables y vista previa con datos de ejemplo. Las líneas con correo llevan un sobre.

**Pruebas.** API 1311 (nuevas: `workflow-effect-mail.spec.ts`, bandeja en `order-status-history.spec.ts`). Caso nuevo 54 (11/11, repetible) con Mailpit: flujo de prueba `PRUEBA_W5C` de BIOGER con un correo en "Volver a cotización"; tomar la salida deja la fila en la bandeja ligada al historial, el despachador la marca enviada, va al correo fijo y a los admin, llega a Mailpit con etapas y motivo, una salida sin correo no escribe nada, la solicitud vuelve a su flujo; en terew, el validador no deja correo en "Enviar cotización" y un correo fijo mal escrito se rechaza. En el navegador: activar el correo en "Volver a cotización", marcar responsable y otros correos, guardado automático. Casos 48, 50 y 53 en verde; humo 6/6.

## 22. Editor simple · diseño (2026-12-15, aprobado por el dueño)

El flujo queda igual; cambia solo la pantalla `/workflows`, para que la use el administrador de la empresa sin saber de códigos ni permisos. Maqueta: https://claude.ai/artifact/DKWNmj7XsdwiwaSX44YFRA. Decisiones S1 a S6 aprobadas el 2026-12-15.

| # | Decisión |
|---|---|
| S1 | Las salidas que no son de una persona (cliente, sistema, reglas de entrada) y las acciones con pantalla propia (`dedicated`) quedan en solo lectura: solo se cambia el nombre que ven los usuarios. No se pueden quitar ni desde el panel ni con la tecla Suprimir |
| S2 | Camino es la única vista a la vista; "Por fases" pasa al menú ⋯ |
| S3 | No se muestran Inicial ni Final. `isFinal` se calcula al guardar: etapa terminada o cancelada **sin salidas** (con la plantilla da lo mismo que hoy: solo Rechazada; Cerrada tiene Reabrir). `isInitial` se conserva como venga (las entradas son reglas) |
| S4 | Probar es un botón de la barra que pone el lienzo en modo simulación; el panel muestra la prueba de la etapa elegida |
| S5 | "+ Etapa después de X" crea la etapa y una salida manual de X hacia ella |
| S6 | Pensado para el administrador de la empresa: nada técnico en lo básico |

**Barra.** Título, una etiqueta de estado (Borrador · guardado / Guardando… / Publicado el …) y la línea de solicitudes abiertas. Botones: Probar, ⋯ (versiones, empezar desde plantilla, ver por fases, descartar borrador) y uno principal: Editar (copia la versión publicada), Abrir el borrador o Publicar cambios (valida en el servidor antes de pedir confirmación). Validar deja de ser un botón: los avisos se ven en vivo abajo.

**Lienzo.** Sin paleta: "+ Etapa" y, con una etapa elegida, "+ Etapa después de …". La leyenda habla en palabras (la usa una persona, el cliente, la mueve el sistema).

**Etapa (una página, sin pestañas).** Nombre y color; "¿Qué pasa en esta etapa?" con las 8 categorías y una frase cada una (no se juntan: los efectos dependen de la categoría); "Antes de salir hay que…" con dos botones (alguien lo marca / lo revisa el sistema); salidas en tarjetas (candado en las de solo lectura) y "+ Salida hacia…"; "Más opciones" plegado: nombre para el cliente, camino principal, quién marca cada requisito manual y el código.

**Salida de una persona.** Nombre del botón, lleva a, pedir motivo, "Solo se puede si ya…" (requisitos de la etapa) y correos. "Más opciones": quién puede usarla (permiso con nombre legible), acción (solo las manuales sin pantalla propia, o una propia), condiciones como frase (comprobación o servicio + se cumple / no se cumple), orden entre salidas de la misma acción y "se puede volver".

**Salida de solo lectura.** Aviso de quién la dispara, nombre editable, y en lectura: lleva a, la usa, solo si, exige, y qué otra salida de la misma acción gana si no se cumple.

Sin cambios de API, de formato ni de validador. Pruebas: caso 53 y humo en verde, revisión en el navegador.

**Hecho el 2026-12-15** (sin commit). Web solamente: `lib/labels.ts` (categorías en palabras con su frase, quién usa cada salida, permisos con nombre legible desde `RoleForm`, condiciones como frase, `isLockedExit`), `StagePanel` y `ExitPanel` reescritos, `Legend.tsx` (la paleta se borró), barra y selección en `WorkflowEditorPage`. La selección del lienzo sigue a la del panel (antes, al elegir una salida desde la lista, React Flow volvía a seleccionar la etapa). Los avisos solo se muestran en el borrador. Pruebas: caso 53 16/16, humo 6/6, en el navegador sobre terew: Editar, panel de etapa, salida del cliente en solo lectura, salida manual con Más opciones y una condición, "+ Etapa después de Cotizada" (crea etapa y salida), Probar, menú ⋯ y Descartar borrador; sin errores en la consola.
