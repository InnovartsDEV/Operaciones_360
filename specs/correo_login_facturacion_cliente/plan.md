# Plan de implementación — Correo de inicio de sesión y de facturación del cliente

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Claude implementa cada tarea directamente (sin subagentes).
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes).
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas".
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código. Validación con nest-zod + schemas de `@repo/shared`.
- Sin specs nuevos: solo se ajustan fixtures existentes; verificación con tipos, lint, suite existente y revisión manual.
- Tras cambiar `packages/shared`: rebuild y, si web no refleja, borrar `apps/web/node_modules/.vite`.
- La migración la aplica el usuario.

## Decisiones adicionales (plan)

- Unicidad de `email` en el servicio igual que `assertUniqueCode`/`assertUniqueDocument` (`ConflictException`), más traducción de `P2002` al mismo 409.
- La sincronización con `User.email` vive en `ClientsService.update` y se ejecuta en una transacción Prisma junto con la actualización del cliente (el repositorio expone un método para actualizar cliente + usuario vinculado, o el servicio usa `PrismaService.$transaction`; se elige el que encaje con el puerto actual).
- Helper de dominio `clientContactEmail(client) = billingEmail ?? email` en `@repo/shared` (`entities/client.ts`), reutilizado por payload de cotización, precheck, portal y formularios web.

---

## Fase 1 — Datos y contratos compartidos

- [x] **T1. Schema Prisma + migración**
  - `schema.prisma`: `billingEmail String? @map("billing_email")`, `email String?`, `@@unique([organizationId, email], where: { deletedAt: null })`.
  - Migración `20261030120000_client_login_billing_email/migration.sql` (SQL a mano): renombre, columna nueva, copia desde `client_portal_accounts`/`users`, pre-chequeo de duplicados, índice parcial.
  - `prisma generate`; `prisma migrate status`/diff sin drift tras aplicar.
  - Hecho cuando: migración aplica limpio; con duplicado sembrado aborta con listado; cliente Prisma expone ambos campos.
  - Notas: SQL escrito a mano (renombre en vez del drop/add que generaría Prisma, para no perder datos). `schema.prisma` actualizado, `prisma validate` y `prisma generate` OK. `migrate diff` entre el schema anterior y el nuevo da el mismo estado final que la migración (columnas `TEXT`, índice `clients_organization_id_email_key` parcial). **Pendiente: la aplica el usuario** (`prisma migrate deploy` o `migrate dev`) y verifica `migrate status`.

- [x] **T2. Shared: entidad, schemas y helper**
  - `entities/client.ts`: `billingEmail`, `email`, helper `clientContactEmail`.
  - `schemas/client.ts`: `email` (correo, trim, minúsculas, nullable, opcional), `billingEmail` (string, trim, nullable, opcional).
  - Rebuild de `@repo/shared`.
  - Hecho cuando: shared compila y exporta el helper.
  - Notas (2026-10-30, post-migración): `clientContactEmail` toma solo la primera dirección de `billingEmail` (separadores `;`, `,`, espacios), y si no hay, la primera de `email`. Motivo: 1.519 clientes migrados con correos de Siesa, algunos con varias direcciones.
  - Notas: `email` = `z.string().trim().toLowerCase().pipe(z.email(...))` para que el trim ocurra antes de validar el formato. `clientContactEmail` trata cadenas en blanco como vacías. Build OK; probado: `' Foo@Bar.COM '` → `foo@bar.com`, `'x'` rechazado, `null`/`undefined` aceptados.

---

## Fase 2 — API

- [x] **T3. Clientes: persistencia, unicidad y sincronización con el usuario**
  - `client.entity.ts`, `prisma-client.repository.ts`: ambos campos en create/update/mapeo.
  - `clients.service.ts`: `assertUniqueEmail` en create/update; en update, resolver usuario vinculado (cuenta de portal cuyo `User.email` = `email` anterior), validar correo libre en `users`, bloquear vaciado, actualizar cliente + usuario en transacción; `P2002` → 409.
  - `invitePortalAccess`: mensaje nuevo si falta `email`.
  - Hecho cuando: crear/editar con correo repetido → 409; editar con usuario vinculado cambia `User.email`.
  - Notas: puerto ganó `findByEmail`, `findPortalUserByEmail`, `isUserEmailTaken` y `ClientUpdateOptions.portalUserId`; el repo actualiza cliente + `User.email` en `$transaction` cuando hay usuario vinculado. Búsquedas de correo sin distinguir mayúsculas. `P2002` se traduce re-consultando quién tiene el correo (cliente → 409 cliente, usuario → 409 usuario; si no, se relanza). `tsc` del API: solo fallan fixtures de specs (T7).

- [x] **T4. Registro en portal y sync Siesa**
  - `client-portal-registration.service.ts`: 409 si el `email` ya existe en un cliente de la organización; `billingEmail` nulo.
  - `siesa-clients-sync.service.ts`: mapear correo de Siesa a `billingEmail`; no tocar `email`.
  - Hecho cuando: sync no altera el login; registro con correo de otro cliente → 409.
  - Notas: Registro: 409 "Ya existe un cliente con este correo…" si otro cliente de la org lo tiene. Siesa: `SiesaClientFields.billingEmail` (trim); además evita que un correo mal formado de Siesa rompa la sync con la validación nueva de `email`.

- [x] **T5. Cotización, precheck y portal**
  - `quote-template-payloads.ts`: `correo` y validación de faltantes con `clientContactEmail`.
  - `waste-requests.service.ts` (`existingClient`) y `client-portal-requests.service.ts`: exponer `billingEmail` y `email`, o el correo de contacto resuelto, según lo que consuma el front.
  - Hecho cuando: cotizar cliente sin `billingEmail` pero con `email` funciona; sin ambos → 422.
  - Notas: El perfil del portal y `existingClient` del precheck exponen `email` = `clientContactEmail(client)` (solo se usan para prellenar), así `solicitudes.nueva.tsx` y el wizard no cambian. Tipos compartidos intactos.

- [x] **T6. Herramienta de IA**
  - `client-tools.ts`: listar ambos; parámetros `email` (login) y `billingEmail` en crear/editar con descripciones claras.
  - Hecho cuando: compila y las descripciones distinguen ambos correos.
  - Notas: La lista devuelve `correoInicioSesion`/`correoFacturacion`; crear/editar aceptan `email` y `correoFacturacion`. El tool no pasa por el ValidationPipe, así que normaliza/valida `email` con `createClientSchema.shape.email` (400 si es inválido).

- [x] **T7. Fixtures y seed**
  - `clients.service.spec.ts`, `siesa-clients-sync.service.spec.ts`, `local-cartera-check.adapter.spec.ts`: agregar `billingEmail`/ajustar expectativas.
  - `scripts/seed-etapa2.ts`: `requesterEmail` con el helper.
  - Hecho cuando: `pnpm --filter api test` en verde.
  - Notas: También `local-cartera-check.adapter.spec.ts`. `pnpm --filter api test`: 80 suites / 994 tests OK.

---

## Fase 3 — Web

- [x] **T8. Formularios**
  - `ClientForm.tsx`: dos campos con etiqueta y ayuda.
  - `QuoteContractFields.tsx`: faltante solo si no hay ninguno.
  - `WasteRequestForm.tsx`, `portal/solicitudes.nueva.tsx`: `requesterEmail` con el helper.
  - Hecho cuando: web compila; el formulario guarda ambos correos.
  - Notas: `portal/solicitudes.nueva.tsx` sin cambios (ver T5). Errores 409/400 se muestran en la alerta del formulario sin cerrar el diálogo (comportamiento existente).

---

## Fase 4 — Cierre

- [x] **T9. Verificación y documentación**
  - `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
  - `CLAUDE.md`: modelo `Client` con `email` (login) y `billingEmail` (facturación, Siesa).
  - Hecho cuando: todo en verde.
  - Notas: `tsc` api y web limpios; eslint de los archivos tocados limpio. `pnpm --filter web lint` tiene 23 errores previos en archivos no tocados (mapas, `dev-dist`, etc.).

- [ ] **T10. Revisión manual (usuario)**
  - Criterios de aceptación 1–8 del spec.
