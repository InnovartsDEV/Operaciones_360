# Plan de implementación — Unicidad por cédula y por placa

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Cada tarea se delega a un **subagente Sonnet**; Claude audita el código resultante y corrige errores antes de marcarla.
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes).
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas" de la tarea.
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Validación con nest-zod + schemas de `@repo/shared` (nunca class-validator).
- Tras cambiar `packages/shared`: rebuild y, si web no refleja, borrar `apps/web/node_modules/.vite`.
- Migraciones Prisma: SQL escrito/revisado a mano (índices parciales no se declaran en `schema.prisma`); la aplica el usuario.

## Decisiones adicionales (plan)

- Patrón de servicio igual a `ZonesService`: método privado `assertUnique…(organizationId, llave, excludeId?)` que usa un `findBy…` del puerto del repositorio y lanza `ConflictException`.
- Cada repositorio gana su búsqueda por llave (solo `deletedAt: null`, scoped a la organización): `findByPlate`, y `findByDocument` en drivers, crew members y companies.
- La traducción de `P2002` a `ConflictException` vive en el servicio (captura el error de `create`/`update`), reusando el mismo mensaje que el pre-chequeo. Helper de detección de violación única compartido dentro de `route-scheduling` si ya hay uno reutilizable (`prisma-route-departure.repository.ts` tiene un `isUniqueViolation` local); si no, uno nuevo en `route-scheduling/domain`.
- Normalización en el servicio, antes del pre-chequeo y antes de persistir; el repositorio guarda lo que recibe.
- Orden de fases: migración y contratos → API → web → verificación. Las tareas de API dependen del shared (T2); la migración (T1) puede aplicarse en cualquier momento antes de probar.

---

## Fase 1 — Datos y contratos compartidos

- [x] **T1. Migración: backfill, pre-chequeo y índices únicos parciales**
  - Nueva migración en `apps/api/prisma/migrations/` (SQL a mano), en este orden:
    1. Backfill: `vehicles.plate` normalizada (sin espacios/guiones, mayúsculas); `trim` de `drivers.number_document`, `transportation_companies.number_document`, `driver_crew_members.document_number`; mayúsculas en `drivers.number_document` cuando `type_document = 'PASAPORTE'`.
    2. Pre-chequeo (bloque `DO`) por tabla: si hay duplicados activos sobre la llave ya normalizada, `RAISE EXCEPTION` listando organización, valor y cantidad. No modifica datos.
    3. Índices: `vehicles (organization_id, plate) WHERE deleted_at IS NULL`; `drivers` y `transportation_companies (organization_id, type_document, number_document) WHERE deleted_at IS NULL`; `driver_crew_members (organization_id, document_number)` único normal.
  - Sin cambios en `schema.prisma` (igual que clients/forms/tariffs); verificar que `prisma migrate status` no reporte drift.
  - Hecho cuando: migración aplica limpio sobre BD sin duplicados; con duplicados sembrados aborta con el listado; `prisma generate` sin cambios.
  - Notas: SQL en `20261006130000_fleet_unique_plate_document`. Índice de empresas con nombre corto (`transportation_companies_org_id_type_doc_number_doc_key`) por el límite de 63 caracteres. Backfill y pre-chequeo corren en la misma transacción de la migración (si aborta, el backfill se revierte). `prisma validate` OK. **Pendiente: la aplica el usuario** y verifica `migrate status`.

- [x] **T2. Shared: helper de normalización de documento**
  - `packages/shared/src/`: función `normalizeTypedDocumentNumber(typeDocument | null, numberDocument)` (`trim`; mayúsculas si es PASAPORTE) exportada desde el index; reutilizar `normalizePlate` existente (verificar que ya se exporta).
  - Tests del helper en shared si el paquete tiene runner; si no, cubrirlos desde los specs de api.
  - Rebuild de `@repo/shared`.
  - Hecho cuando: `packages/shared` compila y exporta ambos helpers.
  - Notas: `normalizeDocumentNumber` ya existía en `lib/document-number.ts` (para clientes: solo dígitos, quita DV de NIT; 10 usos en apps). El helper nuevo se llama `normalizeTypedDocumentNumber(typeDocument, numberDocument)`. `@repo/shared` no tiene runner de tests; se cubre desde specs de api. Build OK.

---

## Fase 2 — API

- [x] **T3. Vehículos: placa única**
  - `vehicles/domain/ports/vehicle.repository.port.ts` + `prisma-vehicle.repository.ts`: `findByPlate(organizationId, plate)`.
  - `vehicles.service.ts`: normalizar placa con `normalizePlate`, rechazar vacía con `BadRequestException`, `assertUniquePlate` en `create` y en `update` (solo si cambia la placa, excluyendo el propio id), traducir `P2002`. Mensaje: `Ya existe un vehículo con la placa "X".` (+ "(inactivo)" y sugerencia si `isActive = false`).
  - Specs de `vehicles.service` (si no existe, crearlo): casos del spec.
  - Hecho cuando: specs en verde; crear/editar con placa ocupada → 409.
  - Notas: `vehicles.service.spec.ts` nuevo (14 tests). Helper `isUniqueViolation` en `route-scheduling/domain/unique-violation.ts`. El 409 por P2002 no lleva sufijo de inactivo (no se conoce el estado del otro registro).

- [x] **T4. Conductores: tipo + documento únicos**
  - Puerto + `prisma-driver.repository.ts`: `findByDocument(organizationId, typeDocument, numberDocument)`.
  - `drivers.service.ts`: normalizar número (T2), `assertUniqueDocument` en `create` y `update` (llave efectiva = valores del dto completados con los del registro actual; solo valida si la llave cambia), traducir `P2002`.
  - Revisar que `driver-portal-provisioning.service.ts` (solo actualiza `userId`) no se ve afectado.
  - Specs de `drivers.service`.
  - Hecho cuando: specs en verde; `CC 123` y `CE 123` conviven; duplicado → 409.
  - Notas: `drivers.service.spec.ts` nuevo (20 tests). En update, un número legado sin normalizar cuenta como llave cambiada: se valida y se persiste normalizado. `driver-portal-provisioning` sin cambios.

- [x] **T5. Auxiliares: documento único**
  - Puerto + `prisma-driver-crew-member.repository.ts`: `findByDocument(organizationId, documentNumber)`.
  - `driver-crew-members.service.ts`: `trim` del documento, `assertUniqueDocument` en `create` y `update`, traducir `P2002`. Mensaje: `Ya existe un auxiliar con el documento X.`
  - Specs de `driver-crew-members.service`.
  - Hecho cuando: specs en verde; duplicado → 409.
  - Notas: `driver-crew-members.service.spec.ts` nuevo (16 tests).

- [x] **T6. Empresas transportadoras: tipo + documento únicos**
  - Puerto + `prisma-transportation-company.repository.ts`: `findByDocument(organizationId, typeDocument, numberDocument)`.
  - `transportation-companies.service.ts`: mismo patrón que T4 (sin mayúsculas especiales: `trim`).
  - Specs de `transportation-companies.service`.
  - Hecho cuando: specs en verde; duplicado → 409.
  - Notas: `transportation-companies.service.spec.ts` nuevo (12 tests).

- [x] **T7. Herramienta de IA: búsqueda de placa normalizada**
  - `apps/api/src/modules/ai/application/tools/vehicle-tools.ts`: comparar con `normalizePlate` en ambos lados en lugar de `toLowerCase()`.
  - Spec de la herramienta si existe; si no, cubrir el caso en uno nuevo.
  - Hecho cuando: `abc 123`, `ABC-123` y `abc123` encuentran el mismo vehículo.
  - Notas: Spec nuevo `vehicle-tools.spec.ts` (no había specs de tools); mockea `./permission-gate` porque importa `@thallesp/nestjs-better-auth` (ESM, Jest no lo carga). 4/4 tests OK.

---

## Fase 3 — Web

- [x] **T8. Mostrar el mensaje del 409 en los formularios**
  - `apps/web/src/features/scheduling/components/{VehicleForm,DriverForm,DriverCrewMemberForm,TransportationCompanyForm}.tsx`: en `onError` de la mutación, `toast.error` con el mensaje del servidor; el diálogo no se cierra. Reusar el helper de extracción de mensaje de error del cliente API si existe.
  - `CrewEditor.tsx`: el alta al catálogo distingue `409` (ya existe → continúa) de otros errores (muestra toast) en lugar del `.catch(() => {})` genérico.
  - Hecho cuando: intentar duplicar muestra el mensaje del servidor; `pnpm --filter web lint` y `tsc` limpios.
  - Notas: Las 4 forms ya mostraban `save.error` en un `Alert` dentro del diálogo (queda visible mientras se corrige y no cierra el diálogo), así que se dejaron intactas en lugar de duplicarlo con un toast. Solo cambió `CrewEditor.tsx`: el 409 del alta al catálogo se ignora (el auxiliar igual entra a la tripulación) y otros errores muestran `toast.error`; se quitó el `onError` de la mutación que avisaba con `toast.warning` incluso en 409. `tsc -b` y eslint limpios.

---

## Fase 4 — Verificación

- [x] **T9. Verificación final**
  - `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
  - El usuario aplica la migración y verifica `prisma migrate status` sin drift.
  - Revisión manual (el usuario): crear duplicado de placa / cédula / auxiliar / empresa en cada formulario; verificar el mensaje y que registros eliminados no bloquean.
  - Hecho cuando: todos los criterios de aceptación del spec cumplidos.
  - Notas: api: 51 suites / 604 tests OK; `tsc --noEmit` del api solo falla en 3 specs ajenos (siesa-clients-sync, local-cartera-check, planned-route), preexistentes. web `tsc -b` OK, shared `check-types` OK, eslint de lo tocado limpio. **Pendiente del usuario:** aplicar la migración, `migrate status`, prueba manual en la UI.
