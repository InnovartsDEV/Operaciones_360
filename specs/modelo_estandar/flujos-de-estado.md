# Flujos de estado por empresa · diseño

Propuesta del 2026-12-03. Sin construir: falta la aprobación del dueño (§9).

## 1. Qué resuelve

Hoy los estados de las solicitudes son un enum (`WasteRequestStatus`) y las transiciones están en código. Toda empresa usaría los de Bioger.
Con este diseño cada empresa define sus estados y transiciones, sin programar, y Bioger sigue igual.

**Decisión del dueño (2026-12-03):** los estados actuales no se renombran. `orders.status` y la API se conservan.

## 2. Idea central: código propio, categoría fija

El código toma decisiones con el estado (cotizar, programar, cerrar). Si cada empresa inventa los nombres, el código no puede compararlos.
Por eso cada estado tiene dos datos:

| Dato | Quién lo define | Para qué |
|---|---|---|
| `code` y `name` | La empresa | Lo que ve el usuario |
| `category` | El sistema (enum fijo) | Lo que usa el código |

| Categoría | Estados de Bioger |
|---|---|
| `OPEN` | `PENDIENTE` |
| `BLOCKED` | `BLOQUEADA`, `PENDIENTE_CREACION_SIESA` |
| `QUOTING` | `PENDIENTE_COTIZACION`, `RECHAZADA_CLIENTE` |
| `QUOTED` | `COTIZADA` |
| `SCHEDULED` | `PROGRAMADA` |
| `IN_PROGRESS` | `EN_EJECUCION` |
| `COMPLETED` | `CERRADA` |
| `CANCELLED` | `RECHAZADA` |

## 3. Tablas

| Tabla | Columnas principales | Reglas de la base |
|---|---|---|
| `workflows` | `organization_id`, `entity_type` (`ORDER`), `code`, `name`, `is_default`, `is_active` | Único `(organization_id, entity_type, code)`; un solo `is_default` por empresa y entidad |
| `workflow_versions` | `workflow_id`, `version`, `status` (`DRAFT`, `PUBLISHED`, `ARCHIVED`), `published_at` | Único `(workflow_id, version)`; una sola `PUBLISHED` por flujo |
| `workflow_states` | `version_id`, `code`, `name`, `category`, `is_initial`, `is_final`, `position` | Único `(version_id, code)`; un solo `is_initial` por versión |
| `workflow_transitions` | `version_id`, `from_state_id`, `action`, `to_state_id`, `trigger` (`MANUAL`, `CLIENT`, `SYSTEM`), `permission`, `allows_loop` | Único `(from_state_id, action)`; origen y destino de la misma versión |
| `workflow_transition_rules` | `transition_id`, `kind` (`GUARD`, `HOOK`), `key`, `params` (JSON), `position` | Único `(transition_id, kind, position)` |

Cambios en tablas actuales:

- `orders`: `workflow_version_id` y `workflow_state_id`, con una llave compuesta a `workflow_states (version_id, id)`. La base impide que un pedido tenga un estado de otra versión.
- `order_status_changes`: `action`, `from_state_id`, `to_state_id` e `idempotency_key`, con único `(order_id, idempotency_key)`. Hoy un trigger llena esta tabla. Pasa a escribirla el motor, y el trigger se retira en el mismo paso para no duplicar filas.

## 4. Versionado

- Una versión publicada no se edita: un trigger rechaza cambios en sus estados, transiciones y reglas.
- Editar crea un `DRAFT` copiado de la publicada. Al publicar, la anterior pasa a `ARCHIVED`.
- Cada pedido queda ligado a la versión con la que nació y termina con ella, aunque esté archivada.
- **Migrar es explícito:** el administrador entrega un mapa estado viejo → estado nuevo. El sistema muestra cuántos pedidos mueve, rechaza el mapa si falta un estado con pedidos, y migra por lotes. Cada pedido deja una fila `MIGRATE` en el historial y no ejecuta hooks.
- No se borra un estado ni una versión que tenga pedidos o historial (`RESTRICT`).

## 5. Validación del grafo

Corre al guardar (muestra avisos) y al publicar (bloquea). Es una función pura en `@repo/shared`, para que la pantalla y la API usen la misma.

| Regla | Detalle |
|---|---|
| Un estado inicial | Exactamente uno |
| Estado final | Al menos uno; de un final no salen transiciones |
| Sin ambigüedad | `from_state + action` único (también en la base) |
| Alcanzables | Todo estado se alcanza desde el inicial |
| Con salida | Desde todo estado se llega a un final |
| Ciclos automáticos | Prohibidos: un ciclo solo de transiciones `SYSTEM` nunca se detiene |
| Ciclos manuales | Permitidos solo si una transición del ciclo tiene `allows_loop`. Bioger los necesita: `PROGRAMADA` vuelve a `PENDIENTE_COTIZACION` |
| Reglas válidas | Cada `key` existe en el catálogo y sus `params` cumplen el esquema |

Además, el motor limita a 10 las transiciones automáticas encadenadas.

## 6. Ejecutar una transición

`POST /orders/:id/transitions` con `{ action, expectedStateId, reason? }` y el encabezado `Idempotency-Key`.

Todo en una transacción:

1. Bloquea el pedido (`SELECT … FOR UPDATE`).
2. Busca la llave. Misma llave y misma acción: responde el resultado guardado y no repite nada. Misma llave con otra acción: 409.
3. Compara `expectedStateId` con el estado real. Si otro usuario ya lo movió: 409.
4. Busca la transición por estado y acción. Si no existe: 409.
5. Revisa el permiso y los guards. Si uno falla: 422 con su mensaje.
6. Actualiza el pedido y escribe el historial con la llave.

Los hooks (correos, Siesa) corren **después** de confirmar, por BullMQ, con el id del cambio como `jobId`. Para no perderlos si el proceso cae entre la confirmación y la cola, se guardan como pendientes en la misma transacción y un proceso los reenvía.
Los procesos internos arman la llave con el evento que los origina, por ejemplo `siesa-sync:<id>`.

## 7. Reglas dinámicas sin `eval`

La empresa elige de un catálogo registrado en NestJS; nunca escribe código ni expresiones.

```ts
@WorkflowGuard({ key: 'cartera-al-dia', label: 'Cartera al día', params: z.object({}), modules: ['TMS_CORE'] })
export class CarteraGuard implements WorkflowGuardHandler {}
```

| Guards iniciales | Hooks iniciales |
|---|---|
| Cartera al día, cliente verificado, tiene valor cotizado, documentos completos, tiene programación, motivo obligatorio | Correo al cliente, correo al comercial, notificación del portal |

Un guard de un módulo apagado no se ofrece. Si se elimina uno del código y una versión publicada lo usa, la API no arranca: así no se salta una regla en silencio.

## 8. Fases

| Fase | Qué | Riesgo |
|---|---|---|
| W1 | Tablas, validador del grafo y catálogo de reglas. Sin uso | Bajo |
| W2 | Flujo de Bioger versión 1 y pedidos ligados a él. `orders.status` sigue mandando; una comprobación compara los dos | Medio |
| W3 | El motor ejecuta las transiciones, con idempotencia. `orders.status` queda como copia para la API | Alto |
| W4 | Pantalla de administración y migración entre versiones | Medio |

Orden: la fase de solicitudes para cualquier ítem va entre W2 y W3.

**Cuidado en W2:** el flujo de Bioger no se puede copiar de `WASTE_REQUEST_STATUS_TRANSITIONS`. Esa constante solo tiene los cambios manuales; aceptar una cotización o revalidar la cartera mueven el estado desde `waste-requests.service.ts`. Hay que levantar las transiciones del código y compararlas con `order_status_changes`.

## 9. Decisiones del dueño

| # | Pregunta | Recomendación |
|---|---|---|
| W-A | ¿Se aprueban las 8 categorías fijas? | Sí. Agregar una después exige programar |
| W-B | ¿Quién edita los flujos? | El superadmin al principio; el administrador de la empresa cuando W4 esté probada |
| W-C | ¿Un flujo por empresa o varios (por ejemplo, transporte y alquiler)? | Varios. Las tablas ya lo permiten; el pedido elige al crearse |
