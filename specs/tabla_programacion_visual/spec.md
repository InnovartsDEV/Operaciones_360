# Orden visual de la tabla de programación semanal

## Historia de usuario

En `/route-schedule`, la tabla de servicios no se lee bien en una pantalla de escritorio de 1280 px:

- **Residuo**: cada tipo se muestra como un chip en su propia línea (hasta 3 + contador). Una fila con varios tipos queda el doble o triple de alta que las demás; los nombres largos se cortan ("ABSORBENTE DE CONTEN DECAPA…"). Un cliente con tarifa "aplica a todos" (ej. CIRO GOMEZ SAMUEL ARTURO, 733 tipos) ocupa 4 líneas.
- **Conductor** queda cortado ("Eduardo rodrig…") y **Estado** queda fuera de la pantalla; el desplazamiento horizontal no permite alcanzarlo.
- **Vehículo** y **Dirección** ocupan columnas propias con datos cortos o repetidos.

El cambio es **solo visual**: no cambia datos, filtros, paginación, acciones, permisos ni API.

## Contexto técnico (estado actual)

- `apps/web/src/routes/route-schedule.tsx`: columnas `actions`, `type` (Tipo), `date` (Fecha), `vehicle` (Vehículo, `meta.mobile: 'subtitle'`), `service` (Servicio, `meta.mobile: 'title'`), `address` (Dirección), `wasteTypes` (Residuo, `WasteTypeChips` con `max={3}` y `max-w-56`), `driver` (Conductor, `max-w-44`), `status` (Estado con badges de estado, atraso, reprogramado y prioridad).
- `apps/web/src/features/scheduling/components/WasteTypeChips.tsx`: chips en `flex-wrap` (cada chip largo baja de línea) + `WasteTypeOverflowBadge` "+N" con tooltip.
- La tabla tiene una vista móvil por tarjetas que usa `meta.mobile` (`title`/`subtitle`).

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Residuo en la tabla | Una sola línea: **1 chip** (el primer tipo) + contador "+N" con la lista completa en tooltip. Todas las filas con la misma altura. |
| Color del chip | Se conserva el verde actual. |
| Columnas | Agrupar: **Vehículo** pasa como segunda línea de **Fecha**; **Dirección** pasa como segunda línea de **Servicio**. |

## Decisiones adicionales (a validar si no convienen)

### Columnas resultantes (escritorio)
`⋮` · **Tipo** · **Fecha** · **Servicio** · **Residuo** · **Conductor** · **Estado**

- **Fecha**: línea 1 día ("Lun 19 Oct"); línea 2 en gris pequeño: hora y placa separadas por "·" ("08:00 · DEMO123", o "sin hora · DEMO123"). La placa conserva la fuente mono.
- **Servicio**: línea 1 cliente/título (negrita, recortado con texto completo en tooltip como hoy); línea 2 en gris pequeño: dirección y, separado por "·", el nombre de ruta o el número de servicio ("CR 40 55 36 · QA Reprogramacion"). Si no hay dirección, solo el nombre de ruta/número. Recortada con tooltip.
- **Residuo**: `WasteTypeChips` con `max={1}`, sin salto de línea (`flex-nowrap`), chip recortado a un ancho fijo y el "+N" siempre visible al lado. Sin tipos: "—".
- **Conductor**: nombre recortado con tooltip, ancho suficiente para ~18 caracteres.
- **Estado**: sin cambios de contenido; los badges extra (atraso, reprogramado, prioridad) pueden bajar de línea dentro de la celda.
- Con 6 columnas, a 1280 px con el sidebar abierto debe verse **Estado completo sin desplazamiento horizontal**.
- **Desplazamiento horizontal (ajuste en implementación)**: el contenedor de `components/ui/table` usa `overflow-x-clip` a propósito para que el encabezado fijo funcione en todas las tablas (commit 1debc54); cambiarlo a scroll rompería el encabezado fijo. En vez de eso, la tabla cabe en su contenedor: Servicio `max-w-56`, Residuo `max-w-44`, Conductor `max-w-32`, todo recortado con tooltip. No se toca el componente global.
- **Badge "Reprogramado" (ajuste en implementación)**: en la tabla se muestra compacto (icono + "Reprogramado") con "Reprogramado desde {fecha}" en `title`/`aria-label`; en el resto de pantallas no cambia.
- **Tooltip del "+N"**: lista hasta 10 nombres y "y N más", para que un cliente con cientos de tipos no genere un tooltip gigante (aplica en todos los usos del contador).

### Vista móvil
- Se mantiene la tarjeta: título = Servicio (cliente); subtítulo = placa del vehículo (como hoy). La dirección aparece como línea secundaria de la tarjeta, igual que hoy.

### Alcance del límite de residuos
- `max={1}` aplica **solo a la tabla de programación**. El formulario de ruta fija, la tarjeta de ruta fija y "Editar servicio" siguen con 3 chips + "+N". El detalle del servicio sigue mostrando todos.

## Fuera de alcance
- Cambiar datos, orden, filtros, paginación, acciones del menú `⋮`, permisos o endpoints.
- Cambiar el color de los chips.
- Ordenamiento por columnas.

## Criterios de aceptación
1. Todas las filas de la tabla tienen la misma altura (2 líneas de texto), sin importar cuántos residuos tenga el servicio.
2. La celda Residuo muestra un chip y "+N" en una sola línea; al pasar el mouse por "+N" se ve la lista completa.
3. La placa del vehículo se ve bajo la fecha y la dirección bajo el cliente.
4. A 1280 px de ancho con el sidebar abierto, Conductor y Estado se ven sin desplazamiento horizontal.
5. En pantallas angostas se puede desplazar horizontalmente hasta Estado.
6. La vista móvil sigue mostrando cliente, placa y dirección.
7. Formulario de ruta fija, tarjeta de ruta fija y "Editar servicio" no cambian (siguen con 3 chips).

## Archivos impactados
- `apps/web/src/routes/route-schedule.tsx` (definición de columnas)
- `apps/web/src/features/scheduling/components/WasteTypeChips.tsx` (variante en una sola línea)
- Contenedor de la tabla si el desplazamiento horizontal está bloqueado (`components/ui/table` o el wrapper de la tabla en la ruta), solo estilos.

## Pruebas
- `pnpm check-types`, `pnpm --filter web lint`.
- Revisión manual del usuario a 1280 px, en pantalla angosta y en móvil.
