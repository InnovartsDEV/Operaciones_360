# Reorden visual de la vista de pesaje

## Historia de usuario

La pestaña de pesaje (`WeighingTab`, mostrada en `/scales?tab=weighing`) está mal organizada visualmente: el buscador vive solo dentro de un contenedor con borde, los estados son una fila de botones tipo chip, la fecha queda en otra fila, y hay una franja de KPI que no aporta información útil al operador. Se necesita una barra de filtros limpia con buscador, estado (lista desplegable) y fecha, uno al lado del otro, y quitar los KPI.

## Contexto técnico (estado actual)

- `apps/web/src/components/WeighingTab.tsx` renderiza, de arriba abajo:
  1. Un `div` con borde (`rounded-lg border bg-card p-3`) que contiene `Label` "Buscar registro", el `Input` con ícono `Search` y un párrafo de ayuda (`weighing-search-help`).
  2. Una fila `flex-wrap` con el grupo "Estado" (4 `Button` chips desde `STATUS_CHIPS`, con `aria-pressed`), el `DatePicker` "Fecha" (`w-56`, placeholder "Hoy y viajes abiertos") y el botón "Volver a hoy" (solo si hay fecha).
  3. `StatStrip` con 4 KPI calculados en `stats` (`useMemo`): Pendientes de ingreso, En planta, Finalizados, Peso neto finalizado.
  4. Alertas, skeleton, estado vacío, tabla/tarjetas y diálogos.
- `filters` es `WeighingTripFilters` (`{ status: DisposalTripStatus | null, date }`, definido en `lib/weighing.ts`) y alimenta `weighingTripsQueryOptions(filters)` (consulta al servidor). `search` es estado aparte y filtra en cliente con `matchesTripSearch`.
- Patrón visual de referencia ya aprobado: `features/scheduling/components/VehicleFilters.tsx` (buscador + `Select` de estado, `flex-col` en móvil y `sm:flex-row sm:items-end` en escritorio, `Label` sobre cada control, shadcn `Select`).
- `Select` shadcn (`components/ui/select.tsx`) no admite valor vacío en `SelectItem`: "Todos" necesita un valor centinela.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| KPI | Se quitan los 4 (`StatStrip` completo) de la vista de pesaje, junto con el cálculo `stats` y los imports que queden sin uso |
| Estados | Pasan de chips a una lista desplegable (`Select` shadcn) con las mismas 4 opciones: Todos, Pendiente ingreso, En planta, Finalizado. Por defecto: Todos |
| Orden de la barra | Buscador → Estado → Fecha, uno al lado del otro en una sola fila (escritorio) |
| Contenedor del buscador | Se elimina el `div` con borde y fondo de tarjeta; los tres controles van sin caja, como en `VehicleFilters` |
| Texto de ayuda del buscador | Se elimina |
| Botón "Volver a hoy" | Se mantiene, al final de la fila, visible solo si hay fecha seleccionada |
| Semántica de filtros | Sin cambios: estado y fecha siguen consultando al servidor vía `filters`; búsqueda sigue en cliente con `matchesTripSearch` |

## Decisiones adicionales (a validar si no convienen)

- **Etiquetas**: cada control lleva su `Label` encima ("Buscar registro", "Estado", "Fecha"), igual que `VehicleFilters`.
- **Anchos (escritorio)**: buscador flexible con ancho tope (~`sm:w-72` a `sm:w-80`), estado `sm:w-48`, fecha `sm:w-56`. En móvil los tres ocupan el ancho completo, apilados.
- **Centinela de "Todos"**: constante local (p. ej. `ALL_STATUSES = 'all'`) que se mapea a `status: null` al cambiar el filtro.
- **Placeholder del buscador**: se conserva "Placa, conductor, cliente o n.º de manifiesto"; la información que daba el párrafo de ayuda ya no se muestra.
- **Estado vacío**: el mensaje existente se conserva sin cambios.
- **Extracción de componente**: la barra se implementa dentro de `WeighingTab.tsx` salvo que crezca; si se extrae, va en `apps/web/src/components/` (esta vista no usa `features/`).

## Alcance funcional

### 1. Barra de filtros
- Una sola fila: `Buscar registro` · `Estado` · `Fecha` · (`Volver a hoy` si aplica).
- Buscador: `Label` accesible, ícono `Search` a la izquierda, `Input type="search"`, mismos atributos actuales (`autoComplete="off"`, `spellCheck={false}`, `maxLength={100}`), sin `aria-describedby` a un texto que ya no existe.
- Estado: `Select` con `Label`, `SelectTrigger` con `id` asociado, valor "Todos" por defecto, opciones tomadas de `STATUS_CHIPS` (renombrar la constante si deja de ser "chips").
- Fecha: `DatePicker` existente con `Label`, mismo placeholder y comportamiento.
- Responsive: apilado en móvil, en fila en escritorio (`flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end`).

### 2. Eliminación de KPI
- Se quita `<StatStrip stats={stats} />`, el `useMemo` de `stats` y el import de `StatStrip` y de `formatWeightKg` solo si queda sin otros usos (hoy se usa también en tabla y detalle, por lo que se conserva).
- El componente `StatStrip` no se borra del repo (lo usan otras vistas).

### 3. Lógica
- `setFilters` para estado: `value === ALL_STATUSES ? null : (value as DisposalTripStatus)`.
- El `value` del `Select` se deriva de `filters.status ?? ALL_STATUSES`.
- El texto del estado vacío sigue dependiendo de `search.trim() || filters.status`.

### 4. Accesibilidad
- `Label` asociado a cada control por `htmlFor`/`id`.
- `Select` operable con teclado y con nombre accesible (vía `Label`).
- Se elimina `aria-pressed` junto con los chips; no queda `role="group"` huérfano ni `aria-labelledby` a un `span` borrado.

## Fuera de alcance
- Cambios al API o a `weighingTripsQueryOptions` / `matchesTripSearch`.
- Rediseño de la tabla, tarjetas móviles, diálogos de ingreso/salida/detalle.
- Nuevos filtros (báscula, sitio, cliente) o contador de resultados.
- Persistencia de filtros en URL o storage.
- Cambios en otras pestañas de `/scales`.

## Criterios de aceptación
1. La vista de pesaje no muestra ninguna franja de KPI.
2. El buscador no está dentro de un contenedor con borde ni muestra párrafo de ayuda.
3. En escritorio, buscador, estado y fecha aparecen en una sola fila, en ese orden, alineados por la base.
4. Estado es un `Select` con Todos, Pendiente ingreso, En planta, Finalizado; por defecto Todos.
5. Elegir un estado recarga la lista con ese estado; elegir Todos quita el filtro de estado.
6. La fecha y "Volver a hoy" funcionan igual que antes.
7. Escribir en el buscador filtra la tabla sin perder foco entre pulsaciones.
8. En móvil los tres controles se apilan sin desbordar horizontalmente.
9. `Label`s asociados a los tres controles; todos operables con teclado.
10. El estado vacío por búsqueda/estado muestra el mismo mensaje que antes.

## Archivos impactados (referencia para implementación)
- `apps/web/src/components/WeighingTab.tsx` (barra de filtros, eliminación de `stats`/`StatStrip`, `STATUS_CHIPS`, imports sin uso)

## Pruebas esperadas
- `pnpm check-types` y `pnpm --filter web lint`.
- Verificación manual de UI por parte del usuario (no se automatiza navegador): escritorio y móvil.
