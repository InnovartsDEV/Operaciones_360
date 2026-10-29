# Buscador y filtros en la vista de vehículos

## Historia de usuario

En la vista de vehículos (`/vehicles`) la lista completa se muestra sin forma de acotarla. Con una flota grande, encontrar un vehículo exige recorrer la tabla o las tarjetas. Se necesita un buscador donde el usuario pueda escribir la placa, más filtros por estado (activo/inactivo) y por tipo de vehículo, que apliquen tanto en el modo tabla como en el modo tarjetas.

## Contexto técnico (estado actual)

- `apps/web/src/routes/vehicles.tsx` carga todos los vehículos con un solo `GET /api/vehicles` (sin paginación ni query params) y los renderiza en dos modos dentro de un `Tabs` (`view`: `table` | `cards`). En `table` hay doble render: `RecordCardList` (móvil) y `DesktopOnly` + `Table` (escritorio). En `cards` se usa `Card` por vehículo.
- `Vehicle` tiene `plate`, `name`, `vehicleTypeId` (id de un `Parameter` del catálogo `WASTE_REQUEST_CATALOG_CODES.vehicleType`) e `isActive`.
- El nombre del tipo se resuelve en la ruta con `useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType)` (`vehicleTypeParams.data`).
- `StatStrip` calcula totales sobre la lista completa (`vehicles`).
- `normalizePlate` en `@repo/shared` (`entities/disposal-trip.ts`) quita espacios/guiones y pasa a mayúsculas; ya se usa para comparar placas en pesaje y se define como criterio de unicidad en `specs/unicidad_cedula_placa`.
- Patrón visual de buscador existente: `WeighingTab.tsx` (ícono `Search` absoluto a la izquierda de un `Input`, con `Label`).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Campo de búsqueda | Solo placa (no busca por nombre) |
| Coincidencia | Parcial (contiene), ignorando espacios, guiones y mayúsculas, comparando con `normalizePlate` en ambos lados. `abc1` o `ab c-1` encuentran `ABC-123` |
| Filtro de estado | Una sola selección: Todos / Activos / Inactivos. Por defecto: Todos |
| Filtro de tipo | Una sola selección: Todos los tipos / cada tipo del catálogo de tipos de vehículo. Por defecto: Todos |
| Filtrado | En el cliente sobre la lista ya cargada; no cambia el API |
| Persistencia | Estado local del componente (no en URL, no en storage). Se reinicia al salir de la vista |
| Alcance de la vista | Los mismos filtros aplican a modo tabla (escritorio y móvil) y modo tarjetas; el estado se conserva al alternar entre modos |

## Decisiones adicionales (a validar si no convienen)

- **Combinación**: los tres criterios se combinan con AND.
- **Estadísticas**: `StatStrip` sigue mostrando totales de toda la flota, sin verse afectado por los filtros.
- **Debounce**: no hay; al ser filtrado en memoria el resultado es inmediato al escribir.
- **Tipos sin catálogo**: vehículos con `vehicleTypeId` nulo solo aparecen con "Todos los tipos".
- **Opciones del filtro de tipo**: salen de `vehicleTypeParams.data` (catálogo), no de los tipos presentes en la flota.

## Alcance funcional

### 1. Barra de filtros
- Se ubica entre el `StatStrip` y el contenido (tabla/tarjetas), visible en ambos modos.
- Contiene:
  - Input de texto con ícono de búsqueda y `Label` accesible ("Buscar por placa"), placeholder tipo "Escribe la placa…". Se puede escribir libremente, incluyendo minúsculas, espacios y guiones.
  - Select de estado (Todos / Activos / Inactivos).
  - Select de tipo de vehículo (Todos los tipos + opciones del catálogo).
- Botón "Limpiar filtros" visible solo si hay algún filtro activo; restablece los tres.
- Layout responsive: apilado en móvil, en fila en escritorio; los selects usan los componentes shadcn existentes en `components/ui/`.

### 2. Lógica de filtrado
- Se deriva una lista filtrada con `useMemo` a partir de `vehicles`, `search`, `status`, `typeId`.
- Búsqueda vacía (o solo espacios/guiones tras normalizar) no filtra.
- La lista filtrada alimenta los dos renders de modo tabla y el modo tarjetas.
- Se importa `normalizePlate` desde `@repo/shared` (revisar que el alias de vite a `src` lo resuelva sin traer el bundle completo).

### 3. Estados vacíos
- Sin vehículos en la organización: se mantiene "Todavía no hay vehículos." y no se muestra la barra de filtros.
- Con vehículos pero filtros sin resultados: mensaje "Ningún vehículo coincide con los filtros." con acción para limpiar filtros.
- Mostrar el conteo de resultados cuando hay filtros activos (ej. "3 de 12 vehículos"), con `aria-live="polite"`.

### 4. Accesibilidad
- Label asociado al input, selects con nombre accesible, botón limpiar alcanzable por teclado.
- Los controles no deben provocar re-render costoso de la animación de filas (el `MotionTableBody` hace stagger solo al montar; al filtrar no debe re-disparar de forma molesta). Verificar el comportamiento y, si hace falta, ajustar la `key` o la animación.

## Fuera de alcance
- Búsqueda en el servidor, paginación o cambios al `GET /api/vehicles`.
- Buscar por nombre u otros campos; búsqueda difusa/tolerante a errores.
- Filtros por estado de documentos, conductores asignados o rutas.
- Persistencia de filtros en URL o localStorage.
- Ordenamiento de columnas.
- Los mismos filtros en otras vistas (conductores, empresas, etc.).

## Criterios de aceptación
1. Escribir `abc` en el buscador muestra solo vehículos cuya placa contiene `ABC`, en modo tabla y en modo tarjetas.
2. Escribir `abc-1`, `ABC 1` o `abc1` encuentra el vehículo con placa `ABC123` (o `ABC-123`).
3. Filtrar por Activos oculta los inactivos; Inactivos oculta los activos; Todos los muestra.
4. Filtrar por un tipo muestra solo vehículos con ese `vehicleTypeId`.
5. Los tres criterios combinados aplican en AND.
6. Alternar entre Tabla y Tarjetas conserva texto y filtros.
7. "Limpiar filtros" aparece solo con filtros activos y los restablece.
8. Sin coincidencias se muestra el mensaje de vacío con opción de limpiar; con la flota vacía se muestra el mensaje original y no la barra.
9. `StatStrip` no cambia al filtrar.
10. El input permite escribir sin perder foco entre pulsaciones.
11. Móvil: la barra de filtros no desborda y el modo tabla (cards de registro) respeta el filtro.

## Archivos impactados (referencia para implementación)
- `apps/web/src/routes/vehicles.tsx` (estado de filtros, `useMemo` de lista filtrada, render de la barra y estados vacíos)
- `apps/web/src/features/scheduling/components/` (posible componente nuevo `VehicleFilters.tsx` para la barra, siguiendo el patrón de extraer UI que no debe re-renderizar la tabla)
- `apps/web/src/lib/` (opcional: helper puro de filtrado de vehículos para poder probarlo)

## Pruebas esperadas
- Unit del helper de filtrado (si se extrae): placa parcial, con guiones/espacios/minúsculas, estado, tipo, combinación, búsqueda vacía.
- `pnpm check-types` y `pnpm --filter web lint`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): escritorio y móvil, ambos modos.
