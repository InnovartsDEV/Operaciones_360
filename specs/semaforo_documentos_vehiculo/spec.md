# Semáforo de documentos del vehículo en los selectores de servicio puntual y ruta fija

## Historia de usuario

Al registrar un servicio puntual (o una ruta fija) quien programa elige el vehículo sin saber si sus documentos (SOAT, revisión técnico-mecánica, póliza ambiental) están en regla; hay que salir a la pantalla de Vehículos para averiguarlo. En la lista desplegable del vehículo, al lado de la placa, debe verse un estado `doc: …` con estilo semáforo (verde, amarillo, rojo) para decidir de un vistazo.

## Contexto técnico (estado actual)

- `Vehicle.documents: VehicleDocumentView[]` (`packages/shared/src/entities/vehicle-document.ts`) ya viaja en la lista `GET /api/vehicles`: una entrada por tipo (`SOAT`, `TECNOMECANICA`, `POLIZA_AMBIENTAL`) con `status`: `VIGENTE | POR_VENCER | VENCIDO | SIN_DOCUMENTO`. El estado lo calcula el API (`computeVehicleDocumentStatus`, fecha calendario de Bogotá, alerta de "por vencer" a 30 días, `VEHICLE_DOCUMENT_ALERT_DAYS`).
- `apps/web/src/lib/vehicle-documents.ts` ya tiene `VEHICLE_DOCUMENT_STATUS_CLASS` (verde / ámbar / rojo / gris) y `summarizeVehicleDocuments` (etiquetas tipo "1 vencido", "Al día"), usados en `vehicles.tsx` y `conductor/vehiculo.tsx`. Esa función no se toca: sus etiquetas y su orden de gravedad son otros.
- Selector de servicio puntual: `ScheduledServiceForm.tsx` (`#ss-vehicle`, `useActiveVehicles()`), ítem hoy `placa — nombre`.
- Selector de ruta fija: `FixedRouteForm.tsx` (`#route-vehicle`, `useVehicles()` filtrado por `isActive`), mismo formato de ítem.
- `apps/web` no tiene runner de tests (solo `dev`, `build`, `lint`, `preview`).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Etiquetas | `doc: al día` (verde), `doc: faltan documentos` (amarillo), `doc: expirados` (rojo) |
| Mapeo | Verde: los tres documentos con archivo y no vencidos (incluye `POR_VENCER`). Amarillo: algún documento `SIN_DOCUMENTO` y ninguno vencido. Rojo: algún documento `VENCIDO` |
| Prioridad | Gana el peor estado: expirados > faltan documentos > al día |
| Comportamiento | Solo informativo: se puede elegir cualquier vehículo activo; no se bloquea ni se avisa aparte |
| Alcance | Selector de vehículo en servicio puntual y en ruta fija. No incluye reasignación en Programación |
| Cambios de API | Ninguno |

## Decisiones adicionales (a validar si no convienen)

- **Vehículo sin lista de documentos** (`documents` vacío o ausente): amarillo `doc: faltan documentos`.
- **`POR_VENCER` cuenta como verde**: el semáforo no muestra el aviso de próximo vencimiento (queda en la pantalla de Vehículos).
- **Trigger del selector**: el badge es parte del contenido del ítem, así que también se ve en el valor seleccionado del trigger; se acepta porque ayuda a ver el estado tras elegir.
- **No solo color**: cada estado lleva punto de color y texto, para no depender del color (accesibilidad).
- **Frescura**: el estado se calcula en el API al cargar la lista de vehículos (`staleTime` operativo); no hay recálculo en el cliente.

## Alcance funcional

### 1. Resumen semáforo (lib web)
- Nueva función pura en `apps/web/src/lib/vehicle-documents.ts` que recibe `documents` y devuelve `{ level: 'green' | 'yellow' | 'red', label }` con las etiquetas y la prioridad de las decisiones. Reutiliza los estilos existentes (verde/ámbar/rojo) en lugar de definir colores nuevos.
- `summarizeVehicleDocuments` y sus usos actuales no cambian.

### 2. Componente de presentación
- Pastilla pequeña reutilizable (punto + texto `doc: …`) que recibe los documentos del vehículo. Vive junto a los componentes de vehículo del feature de scheduling o en `components/vehicle/`, según donde encaje con el patrón existente.
- Texto corto y de una sola línea; legible en claro y oscuro.

### 3. Selector de servicio puntual
- Cada ítem de `#ss-vehicle` muestra `placa — nombre` seguido de la pastilla, alineada al lado de la placa.
- Elegir un vehículo sigue disparando `handleVehicleChange` igual que hoy.

### 4. Selector de ruta fija
- Mismo tratamiento en `#route-vehicle` de `FixedRouteForm.tsx`.

## Fuera de alcance
- Bloquear o advertir al elegir un vehículo con documentos vencidos o faltantes.
- Mostrar qué documento falta o cuántos días restan (tooltip o detalle).
- Selectores de reasignación en `/route-schedule`, filtros por estado, y cambios en `vehicles.tsx` o el portal del conductor.
- Cambios en el cálculo de estados o en el umbral de 30 días.
- Validación en el API al programar.

## Criterios de aceptación
1. En el selector de vehículo del servicio puntual, cada vehículo activo muestra a su lado `doc: al día`, `doc: faltan documentos` o `doc: expirados`.
2. Un vehículo con los tres documentos cargados y vigentes (o por vencer) muestra verde `doc: al día`.
3. Un vehículo con algún documento sin cargar y ninguno vencido muestra amarillo `doc: faltan documentos`.
4. Un vehículo con algún documento vencido, aunque otro falte, muestra rojo `doc: expirados`.
5. Un vehículo sin documentos registrados muestra amarillo `doc: faltan documentos`.
6. El selector de ruta fija muestra lo mismo.
7. Se puede seleccionar cualquier vehículo activo sin importar el color; el registro funciona igual que antes.
8. Los colores y el texto se leen bien en modo claro y oscuro; el estado se entiende sin depender del color.
9. `/vehicles` y el portal del conductor se ven igual que antes.

## Archivos impactados (referencia para implementación)
- `apps/web/src/lib/vehicle-documents.ts`
- Nuevo componente de pastilla (feature `scheduling/components/` o `components/vehicle/`)
- `apps/web/src/features/scheduling/components/ScheduledServiceForm.tsx`
- `apps/web/src/features/scheduling/components/FixedRouteForm.tsx`
- Verificar (sin cambios esperados): `apps/api/src/modules/route-scheduling/vehicles/infrastructure/http/vehicles.controller.ts` devuelve `documents` en el listado.

## Pruebas esperadas
- `apps/web` no tiene runner: la lógica de prioridad se mantiene en una función pura y se verifica con `pnpm --filter web exec tsc -b` y `eslint`.
- Revisión manual (la hace el usuario) con vehículos de cada caso: al día, por vencer, faltan documentos, vencido, vencido + faltante, sin documentos.
