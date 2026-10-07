# Vista de tarjetas de vehículos para flotas grandes

## Historia de usuario

En `/vehicles`, el modo Tarjetas dibuja una `Card` ancha por vehículo (`w-72`, con lista de rutas y tres botones con texto) en un `flex-wrap`. Con cientos o miles de vehículos la vista es inmanejable: el DOM crece sin límite, cada tarjeta ocupa mucho espacio y no se alcanza a dimensionar la flota. Se necesita una grilla densa y paginada donde cada tarjeta lleve el ícono `Truck` de lucide, y herramientas para ubicarse en una flota grande (conteo, ordenamiento, resumen por tipo).

## Contexto técnico (estado actual)

- `apps/web/src/routes/vehicles.tsx` carga todos los vehículos con un solo `GET /api/vehicles` y filtra en cliente (`filterVehicles`, `VehicleFilters`, spec `filtros_vehiculos`). El modo tarjetas está en `TabsContent value="cards"` (líneas ~342-418) y renderiza todos los `filteredVehicles` sin límite.
- Cada tarjeta actual muestra placa, nombre, tipo, badge de estado, lista de rutas fijas (`routesByVehicle`), y botones con texto: conductores (`assignmentsByVehicle`), Disponibilidad, Documentos con badge (`summarizeVehicleDocuments`, `VEHICLE_DOCUMENT_STATUS_CLASS`).
- La vista Tabla tiene acciones completas (`renderVehicleActions`: detalle, disponibilidad, conductores, editar, eliminar) y estado conmutable (`renderVehicleStatus`, perm `vehicle:toggleActive`). La tarjeta actual no edita ni elimina.
- Paginación existente a reutilizar como patrón visual: `apps/web/src/components/data-table.tsx` (`pageItems`, `pageSizeOptions`, `defaultPageSize`).
- `StatStrip` muestra totales de toda la flota. `vehicleTypeName` resuelve el tipo desde el catálogo `vehicleType`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Volumen | Paginación en cliente sobre `filteredVehicles`. No cambia el API |
| Densidad | Tarjeta compacta, sin lista de rutas |
| Ícono | `Truck` de lucide dentro de un tile redondeado a la izquierda; el color depende del estado (activo = acento, inactivo = neutro) |
| Extras | Ordenamiento, resumen por tipo, conteo visible "Mostrando X–Y de Z" |

## Alcance funcional

### 1. Grilla y tarjeta compacta
- Reemplaza el `flex-wrap` por `grid` responsive de columnas uniformes (aprox. 1 col móvil, 2 `sm`, 3 `md`, 4 `xl`, 5-6 pantallas anchas), con `gap` pequeño.
- Contenido de cada tarjeta:
  - Tile a la izquierda con `Truck` (tamaño fijo, `aria-hidden`).
  - Placa (mono, truncada) como título; debajo, tipo de vehículo y nombre en una línea truncada con `title` para ver completo.
  - Indicador de estado (punto + texto corto o `Badge` pequeño); conmutable con `vehicle:toggleActive` igual que en tabla.
  - Semáforo de documentos (`summarizeVehicleDocuments` + `VEHICLE_DOCUMENT_STATUS_CLASS`), clic abre `VehicleDetailDialog`.
  - Fila de acciones con botones de solo ícono (`size="icon-sm"`, `sr-only` con etiqueta): detalle/documentos, disponibilidad, conductores, y editar/eliminar según permiso. Reutiliza `renderVehicleActions` para no duplicar lógica.
- Se elimina la lista de rutas y el texto de los botones. Altura de tarjeta uniforme.
- Las tarjetas no usan animación de entrada por elemento (evita costo con muchas); solo `pageFade` o ninguna al cambiar de página.

### 2. Paginación
- Tamaño de página seleccionable: 24 / 48 / 96. Por defecto 48.
- Controles al pie (y conteo, ver 4) con el mismo estilo de `data-table.tsx` (anterior/siguiente, números con elipsis).
- La página se reinicia a la primera al cambiar filtros, orden o tamaño de página, y se ajusta si la página actual queda fuera de rango.
- Estado local (no URL ni storage), igual que los filtros. Se conserva al alternar Tabla/Tarjetas.
- Solo el modo Tarjetas se pagina. La tabla mantiene su comportamiento actual (fuera de alcance).

### 3. Ordenamiento
- Select "Ordenar por": Placa (A–Z), Placa (Z–A), Tipo, Estado (activos primero), Documentos (los más críticos primero: vencidos, por vencer, ok, sin documentos).
- Por defecto: Placa A–Z. Orden estable; desempate por placa normalizada.
- El orden se aplica a `filteredVehicles` antes de paginar. Se ubica junto a la barra de filtros, visible en modo Tarjetas.

### 4. Conteo visible
- Texto "Mostrando 1–48 de 3.250 vehículos" junto a la paginación, `aria-live="polite"`, con separador de miles local (es-CO).
- Con filtros activos se indica el total filtrado y el total de la flota ("de 120 filtrados · 3.250 en total").

### 5. Resumen por tipo
- Fila de chips sobre la grilla: un chip por tipo del catálogo con su cantidad de vehículos (más "Sin tipo" si aplica).
- Los conteos se calculan sobre la flota completa (`vehicles`), no sobre la filtrada, para dimensionar la empresa.
- Clic en un chip aplica ese tipo al filtro de tipo existente (clic otra vez lo quita). El chip activo se resalta.
- En flotas con muchos tipos la fila hace scroll horizontal; no desborda la página.
- Tipos con 0 vehículos no se muestran.

### 6. Estados vacíos y carga
- Se mantienen los mensajes existentes (flota vacía, sin coincidencias con opción de limpiar filtros).
- Skeleton de carga en modo tarjetas con la misma grilla (no filas de tabla).

### 7. Accesibilidad y rendimiento
- Las tarjetas son agrupaciones con nombre accesible (placa); todos los botones de ícono con `sr-only`.
- Foco y orden de tabulación coherentes por tarjeta; la paginación y el select de orden alcanzables por teclado.
- Respetar `prefers-reduced-motion`.
- Con 3.000 vehículos, ordenar/filtrar con `useMemo` y render máximo de 96 tarjetas; el cambio de página no debe recalcular el resumen por tipo.
- Componente de tarjeta extraído (`VehicleCard`) y memoizado para no re-renderizar toda la grilla al abrir diálogos.

## Fuera de alcance
- Paginación, filtros u orden en servidor / cambios a `GET /api/vehicles`.
- Virtualización de la lista.
- Paginar o reordenar la vista Tabla.
- Mostrar rutas fijas en la tarjeta (siguen visibles en la vista de rutas y en el diálogo de detalle si ya existen).
- Persistir página, orden o tamaño en URL/localStorage.
- Cambios al semáforo de documentos o a los diálogos existentes.

## Criterios de aceptación
1. Cada tarjeta muestra un tile con el ícono `Truck`, con estilo distinto para activo e inactivo.
2. La grilla muestra varias columnas según el ancho, sin desbordar en móvil.
3. Con 3.000 vehículos solo se renderizan hasta 96 tarjetas y la página responde fluida al escribir en el buscador.
4. Cambiar tamaño de página (24/48/96) actualiza la grilla y vuelve a la página 1.
5. Cambiar filtros u orden vuelve a la página 1; si se queda sin resultados se ve el mensaje de vacío.
6. El conteo "Mostrando X–Y de Z" es correcto en primera, intermedia y última página, con y sin filtros.
7. El orden por placa, tipo, estado y documentos produce el orden esperado y es estable.
8. Los chips de resumen por tipo suman el total de la flota y su clic filtra por ese tipo.
9. Acciones de la tarjeta (detalle, disponibilidad, conductores, editar, eliminar, activar/desactivar) respetan permisos igual que en tabla.
10. Alternar Tabla/Tarjetas conserva filtros, orden, tamaño de página y página.
11. `StatStrip` no cambia con filtros, orden ni paginación.
12. Teclado y lector de pantalla pueden operar todas las acciones de la tarjeta.

## Archivos impactados (referencia para implementación)
- `apps/web/src/routes/vehicles.tsx` (estado de página/orden, grilla, chips, paginación, conteo)
- `apps/web/src/features/scheduling/components/VehicleCard.tsx` (nuevo, memoizado) y exportarlo en `features/scheduling/index.ts`
- `apps/web/src/lib/` (helpers puros: ordenar vehículos, contar por tipo, paginar)
- `apps/web/src/components/` (posible `CardPagination` o extraer la paginación de `data-table.tsx` para compartirla)

## Pruebas esperadas
- Unit de helpers: orden (cada criterio, estabilidad), conteo por tipo (incluye sin tipo), paginación (rangos, página fuera de rango).
- `pnpm check-types` y `pnpm --filter web lint`.
- Verificación manual de UI por parte del usuario con una flota grande (escritorio y móvil), sin automatizar navegador.
