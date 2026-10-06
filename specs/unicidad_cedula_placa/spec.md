# Unicidad por cédula y por placa en flota

## Historia de usuario

Hoy se puede crear dos vehículos con la misma placa y dos conductores (o auxiliares, o empresas transportadoras) con el mismo documento dentro de una misma organización. Eso rompe la programación (un vehículo "duplicado" recibe asignaciones y rutas por separado), el pesaje (la placa del viaje se resuelve contra el vehículo) y el portal del conductor (la cédula identifica a la persona). Hay que garantizar que la placa y el documento sean únicos por organización, con un mensaje claro cuando el usuario intenta repetirlos.

## Contexto técnico (estado actual)

- `Vehicle.plate` (`schema.prisma`) no tiene unique; solo `@@index([organizationId])`. `createVehicleSchema` valida `z.string().min(1)`. Repositorio y servicio (`vehicles.service.ts`) crean y actualizan sin verificar duplicados.
- `Drivers` (`typeDocument` + `numberDocument`) solo tiene `@@unique([organizationId, userId])`. `createDriverSchema` valida el formato del número según el tipo (CC, CE, TI, PASAPORTE) pero no lo normaliza al guardar. `drivers.service.ts` no verifica duplicados.
- `DriverCrewMember` (`documentNumber`, sin tipo de documento, sin soft delete: el borrado es físico) sin unique. `CrewEditor.tsx` ya evita duplicar por `documentNumber` en el catálogo del lado cliente y traga cualquier error de creación (`.catch(() => {})`).
- `TransportationCompany` (`typeDocument` + `numberDocument`, soft delete con `deletedAt`) sin unique.
- Patrón existente en el repo: índices únicos parciales `WHERE deleted_at IS NULL` creados en migración (`20260910165424_soft_delete_aware_unique_indexes`: clients, forms, tariffs, vehicle_assigned), y validación previa en el servicio con `ConflictException` en español (ej. `ZonesService.assertUniqueCode`: "Ya existe una zona con el código …").
- `normalizePlate` ya existe en `@repo/shared` (`entities/disposal-trip.ts`): quita espacios y guiones y pasa a mayúsculas. Hoy solo se aplica al buscar viajes de pesaje, no a la placa del vehículo.
- Otros consumidores de la placa del vehículo: pesaje (`disposal-trips.service.ts` compara `normalizePlate(vehicle.plate)`), herramienta de IA `vehicle-tools.ts` (compara `toLowerCase()`), ordenamiento por `upper(v.plate)` en agenda.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Alcance | Vehículos (placa), conductores (documento), auxiliares (documento) y empresas transportadoras (documento) |
| Ámbito de unicidad | Por organización (la misma placa/cédula puede existir en organizaciones distintas) |
| Llave de conductores y empresas | `tipo de documento + número de documento` (CC 123 y CE 123 son personas distintas) |
| Llave de auxiliares | `número de documento` (no tienen tipo de documento) |
| Placa | Se guarda normalizada con `normalizePlate` (sin espacios ni guiones, mayúsculas); `abc-123` y `ABC 123` son la misma placa. Backfill normaliza las existentes |
| Registros eliminados | No bloquean (índice único parcial `WHERE deleted_at IS NULL`). Aplica a vehículos, conductores y empresas; los auxiliares se borran físicamente, así que el índice es único normal |
| Duplicados existentes | La migración falla con mensaje claro si ya hay duplicados activos (tras normalizar); se limpian a mano antes de aplicar. No hay resolución automática |

## Decisiones adicionales (a validar si no convienen)

- **Número de documento**: se guarda con `trim`; para `PASAPORTE` además en mayúsculas (el patrón acepta letras en cualquier caso, así `ab1234567` y `AB1234567` no coexisten).
- **Inactivos cuentan**: un registro inactivo (`isActive = false`, no eliminado) sigue bloqueando el duplicado; el mensaje lo indica para que el usuario lo reactive en vez de crear otro.
- **Sin cruce entre entidades**: un conductor puede además figurar como auxiliar con su misma cédula, y una empresa puede compartir número con un conductor. La unicidad es dentro de cada entidad.

## Alcance funcional

### 1. Modelo de datos y migración
- Índices únicos parciales (creados por SQL en la migración, no declarables en `schema.prisma`, igual que clients/forms/tariffs):
  - `vehicles (organization_id, plate) WHERE deleted_at IS NULL`.
  - `drivers (organization_id, type_document, number_document) WHERE deleted_at IS NULL`.
  - `transportation_companies (organization_id, type_document, number_document) WHERE deleted_at IS NULL`.
  - `driver_crew_members (organization_id, document_number)` (único normal).
- Backfill previo al índice: normalizar `vehicles.plate`; `trim` en `number_document` / `document_number`; mayúsculas en `drivers.number_document` cuando `type_document = 'PASAPORTE'`.
- Pre-chequeo al inicio de la migración: si existen duplicados (sobre los valores ya normalizados, solo registros activos) la migración aborta con un error que lista organización, valor y cantidad, por tabla. No modifica datos.

### 2. Normalización y contratos compartidos
- `@repo/shared`: helper para normalizar el número de documento (`trim`, y mayúsculas si el tipo es PASAPORTE) reutilizado por api y web. `normalizePlate` se reutiliza tal cual.
- Una placa que queda vacía tras normalizar (ej. `---`) se rechaza con 400.
- Los schemas de creación/edición no cambian de forma; la normalización ocurre en el servicio del API (el cliente puede mostrar lo que escribió; el backend es la fuente de verdad).

### 3. API
- Cada servicio (`VehiclesService`, `DriversService`, `DriverCrewMembersService`, `TransportationCompaniesService`) valida antes de crear y de actualizar con un método de búsqueda por llave en su repositorio (solo registros no eliminados, scoped a la organización), excluyendo el propio registro al editar.
- En actualización parcial, la llave se arma con los valores efectivos: si solo cambia el tipo o solo el número, se completa con el otro valor del registro existente. Si la llave no cambia, no se valida.
- Duplicado → `409 Conflict` con mensaje en español, por ejemplo:
  - `Ya existe un vehículo con la placa "ABC123".`
  - `Ya existe un conductor con el documento CC 1020304050.`
  - `Ya existe un auxiliar con el documento 1020304050.`
  - `Ya existe una empresa transportadora con el documento NIT 900123456.`
  - Si el existente está inactivo se agrega "(inactivo)" y la sugerencia de reactivarlo.
- Carrera entre dos peticiones simultáneas: el error `P2002` del índice se traduce al mismo `409` (no un 500).
- Los valores guardados salen normalizados en todas las respuestas.
- Herramienta de IA `vehicle-tools.ts`: la búsqueda por placa compara con `normalizePlate` en ambos lados.

### 4. Web
- Formularios de vehículo, conductor, auxiliar y empresa muestran el mensaje del `409` del servidor (toast de error) sin cerrar el diálogo, para que el usuario corrija o reactive el registro existente.
- `CrewEditor.tsx`: si el alta de auxiliar al catálogo devuelve `409` se asume que ya existe y se continúa agregándolo a la tripulación (hoy el error se traga sin distinguir causa; se deja explícito).
- No se agregan errores en línea por campo ni chequeo en vivo mientras se escribe.

## Fuera de alcance
- Unicidad entre entidades distintas (conductor vs auxiliar vs empresa) o global entre organizaciones.
- Tripulación snapshot en rutas fijas / servicios programados (`FixedRoute` / `ScheduledService` crew): son copias por servicio y pueden repetir documento.
- `DisposalTrip.plate` (placa del viaje de pesaje, texto libre histórico).
- Herramienta de fusión de duplicados o resolución automática en la migración.
- Cambios al formato de validación del documento por tipo (ya existente).
- Validación de formato de placa (colombiana u otra); solo se normaliza y se exige no vacía.

## Criterios de aceptación
1. Crear un vehículo con una placa ya existente en la organización (ej. `abc-123` vs `ABC123`) responde 409 con mensaje claro; en otra organización se permite.
2. Editar un vehículo para dejarlo con la placa de otro responde 409; editarlo sin cambiar la placa funciona.
3. Mismo para conductores con la misma pareja `tipo + número`; `CC 123…` y `CE 123…` conviven.
4. Mismo para empresas (tipo + número) y auxiliares (número).
5. Un registro eliminado no bloquea: se puede crear otro con la misma placa/documento.
6. Un registro inactivo sí bloquea y el mensaje lo indica.
7. Dos creaciones simultáneas con la misma llave: una gana, la otra recibe 409 (no 500).
8. Placas y documentos existentes quedan normalizados tras la migración; si había duplicados activos la migración aborta listándolos.
9. La búsqueda por placa de la herramienta de IA ignora espacios, guiones y mayúsculas.
10. En web, el toast muestra el mensaje del servidor al intentar duplicar.

## Archivos impactados (referencia para implementación)
- `apps/api/prisma/migrations/<nueva>/migration.sql` (pre-chequeo, backfill, índices parciales)
- `packages/shared/src/` (helper de normalización de documento, export; `schemas/vehicle.ts` y `entities/disposal-trip.ts` por `normalizePlate`)
- `apps/api/src/modules/route-scheduling/vehicles/**` (service, repo port + prisma repo, specs)
- `apps/api/src/modules/route-scheduling/fleets/{drivers,driver-crew-members,transportation-companies}/**` (service, repo port + prisma repo, specs)
- `apps/api/src/modules/ai/application/tools/vehicle-tools.ts`
- `apps/web/src/features/scheduling/components/{VehicleForm,DriverForm,DriverCrewMemberForm,TransportationCompanyForm,CrewEditor}.tsx`

## Pruebas esperadas
- Unit de cada servicio: crear con llave libre; crear con llave ocupada (409, incluye caso normalizado y caso inactivo); actualizar sin cambiar llave; actualizar a llave ocupada; actualización parcial (solo tipo / solo número); misma llave en otra organización.
- Unit de repositorio/servicio: `P2002` traducido a 409.
- Unit del helper de normalización de documento y de placa vacía tras normalizar.
- Unit de `vehicle-tools` con placa en distinto formato.
- `pnpm check-types`, `pnpm lint`, `pnpm --filter api test`.
- Migración: probar contra BD local con y sin duplicados sembrados.
