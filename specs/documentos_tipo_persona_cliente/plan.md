# Plan de implementación — Documentos del cliente según tipo de persona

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

## Regla anti-cascada

- `personType` es opcional en todas las firmas nuevas; ausente o `null` equivale a `JURIDICA`, y con `JURIDICA` todo resuelve igual que hoy.
- `effectiveCuandoFor` es la única fuente del "cuándo" efectivo, en api y web.
- Antes de cerrar cada tarea: `grep` de los lectores de `cuando`, `requiredAtIntake`, `supportDocument`, `visibleInQuote` y confirmar que sin tipo de persona no cambian.

---

## Fase 1 — Datos y contratos

- [ ] **T1. Schema Prisma + migración**
  - Enum `TipoPersona`; `Client.personType` nullable.
  - `prisma validate` + `migrate dev --create-only` + `generate`.
  - Notas:

- [ ] **T2. Shared**
  - `TIPO_PERSONA` + etiquetas; `personType` en `createClientSchema`/`updateClientSchema` (opcional) y `clientPortalRegisterSchema` (obligatorio); `NO_APLICA` y opciones de `cuandoPersonaNatural`; `effectiveCuandoFor`; `isSupportDocument` y `quote-signable-documents` con `personType` opcional; `personType` en el resultado del precheck y en la entidad de cliente.
  - Rebuild de `@repo/shared`.
  - Notas:

- [ ] **T3. Catálogo: atributo nuevo**
  - Seed: atributo `cuandoPersonaNatural`, etiqueta nueva de `cuando`, valores por defecto para natural.
  - Script idempotente (`db:seed:tipo-persona`) que agrega la definición del atributo a las organizaciones existentes sin asignar valores.
  - Notas:

## Fase 2 — API

- [ ] **T4. Clientes**
  - Crear/editar con `personType` (`/clients`, registro del portal, herramienta IA). Sync Siesa sin cambios. Respuestas incluyen `personType`.
  - Notas:

- [ ] **T5. Derivación del catálogo por tipo**
  - `deriveDocumentCatalogs(sources, personType?)` con `effectiveCuandoFor`; `NO_APLICA` excluye el documento. `WasteRequestCatalogsService` acepta `personType` opcional.
  - Notas:

- [ ] **T6. Solicitud y cotización**
  - `precheck`/`submit`/`create` (interno y portal): obligatorios según el tipo del cliente (verificados: solo RUT, sin cambio). `precheck` devuelve `personType`.
  - `QuoteAuthorizationDocumentsService`: obligatorios y opcionales de cotización según el tipo del cliente de la solicitud.
  - Notas:

## Fase 3 — Web

- [ ] **T7. Cliente**
  - Selector en `ClientForm` y en `/portal/registro`; columna o insignia en `/clients`; tipo en la ficha del cliente y en el detalle de la solicitud.
  - Notas:

- [ ] **T8. Documentos en wizard, panel y edición**
  - `WasteRequestWizard`, `WasteRequestDocumentsPanel`, `WasteRequestEditDocuments` y la autorización de cotización del portal usan el "cuándo" efectivo con el `personType` del precheck o de la solicitud.
  - Notas:

## Fase 4 — Verificación

- [ ] **T9. Verificación final**
  - `tsc` de shared, api y web; jest existente de api.
  - Revisión manual: cliente sin tipo (igual que hoy), cliente natural nuevo (sin Cámara de Comercio), cliente jurídico nuevo (todo), cliente verificado (solo RUT), autorización de cotización con documentos por tipo, configuración del atributo en parámetros.
  - Lint: lo corre el usuario.
  - Notas:
