# Requisitos EARS por tarea — Tarjetas de vehículos para flotas grandes

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Cada tarea del plan tiene aquí sus requisitos verificables en notación EARS. Una tarea se da por hecha cuando todos sus requisitos se cumplen.

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Lógica

### T1.1. Helper de ordenamiento

- **T1.1-R1** (Ubicuo) El sistema deberá exponer `sortVehicles` como función pura, sin dependencias de React ni del API, que no mute el arreglo recibido.
- **T1.1-R2** (Evento) Cuando el criterio sea Placa A–Z o Placa Z–A, el sistema deberá ordenar por placa comparada con `normalizePlate` en sentido ascendente o descendente.
- **T1.1-R3** (Evento) Cuando el criterio sea Tipo, el sistema deberá ordenar por nombre de tipo (vehículos sin tipo al final).
- **T1.1-R4** (Evento) Cuando el criterio sea Estado, el sistema deberá colocar los vehículos activos antes que los inactivos.
- **T1.1-R5** (Evento) Cuando el criterio sea Documentos, el sistema deberá ordenar del estado más crítico al menos crítico según `summarizeVehicleDocuments` (vencidos, por vencer, vigentes, sin documentos).
- **T1.1-R6** (Ubicuo) El sistema deberá desempatar siempre por placa normalizada ascendente, de modo que el orden sea estable y determinista.
- **T1.1-R7** (Opcional) Donde `apps/web` tenga un runner de pruebas, el sistema deberá incluir tests unitarios de cada criterio y de la estabilidad.

### T1.2. Helper de conteo por tipo

- **T1.2-R1** (Ubicuo) El sistema deberá exponer `countVehiclesByType` como función pura que devuelva la cantidad de vehículos por `vehicleTypeId`.
- **T1.2-R2** (Ubicuo) El sistema deberá agrupar los vehículos con `vehicleTypeId` nulo bajo una entrada "sin tipo".
- **T1.2-R3** (Ubicuo) El sistema no deberá incluir tipos con cero vehículos.
- **T1.2-R4** (Ubicuo) La suma de los conteos deberá ser igual al total de vehículos recibidos.

### T1.3. Helper de paginación

- **T1.3-R1** (Ubicuo) El sistema deberá exponer `paginate` como función pura que devuelva los elementos de la página, `pageIndex`, `pageCount`, `from`, `to` y `total`.
- **T1.3-R2** (No deseado) Si `pageIndex` queda fuera de rango, entonces el sistema deberá ajustarlo a la última página válida (o a la primera si no hay elementos).
- **T1.3-R3** (Estado) Mientras la lista esté vacía, el sistema deberá devolver `pageCount` 1, `from` 0 y `to` 0.
- **T1.3-R4** (Ubicuo) `from` y `to` deberán ser 1-indexados e inclusivos (ej. página 2 de tamaño 48 sobre 130 elementos: 49–96).
- **T1.3-R5** (Ubicuo) El sistema no deberá renderizar ni devolver más elementos que `pageSize` por página.

---

## Fase 2 — Componentes

### T2.1. Componente `VehicleCard`

- **T2.1-R1** (Ubicuo) El sistema deberá mostrar a la izquierda de la tarjeta un tile redondeado con el ícono `Truck` de lucide, con `aria-hidden`.
- **T2.1-R2** (Estado) Mientras el vehículo esté activo, el tile deberá usar el estilo de acento; mientras esté inactivo, un estilo neutro.
- **T2.1-R3** (Ubicuo) El sistema deberá mostrar la placa en fuente mono y truncada, y debajo el tipo y el nombre en una sola línea truncada con `title` con el texto completo.
- **T2.1-R4** (Ubicuo) El sistema deberá mostrar el estado (Activo/Inactivo) de forma compacta.
- **T2.1-R5** (Donde) Donde el usuario tenga el permiso `vehicle:toggleActive`, el sistema deberá permitir conmutar el estado desde la tarjeta, igual que en la tabla.
- **T2.1-R6** (Ubicuo) El sistema deberá mostrar el semáforo de documentos con `summarizeVehicleDocuments` y `VEHICLE_DOCUMENT_STATUS_CLASS`; Cuando el usuario lo pulse, el sistema deberá abrir el detalle del vehículo.
- **T2.1-R7** (Ubicuo) El sistema deberá mostrar acciones solo con ícono y etiqueta `sr-only`: detalle/documentos, disponibilidad y conductores asignados.
- **T2.1-R8** (Donde) Donde el usuario tenga los permisos `vehicle:update` o `vehicle:delete`, el sistema deberá mostrar respectivamente editar y eliminar.
- **T2.1-R9** (Ubicuo) El sistema no deberá mostrar la lista de rutas fijas en la tarjeta.
- **T2.1-R10** (Ubicuo) Todas las tarjetas deberán tener la misma altura y el contenido largo no deberá desbordarla.
- **T2.1-R11** (Ubicuo) El componente deberá estar memoizado, recibir datos y callbacks por props estables y exportarse desde `features/scheduling/index.ts`.
- **T2.1-R12** (Ubicuo) La tarjeta deberá tener nombre accesible igual a la placa.

### T2.2. Paginación de tarjetas

- **T2.2-R1** (Ubicuo) El sistema deberá mostrar controles anterior/siguiente y números de página con elipsis, con el mismo estilo que `data-table.tsx`.
- **T2.2-R2** (Ubicuo) El sistema deberá ofrecer un select de tamaño de página con 24, 48 y 96, con 48 por defecto.
- **T2.2-R3** (Evento) Cuando el usuario cambie de página o de tamaño de página, el sistema deberá notificar el cambio por callback y el tamaño nuevo deberá reiniciar la página a la primera.
- **T2.2-R4** (Ubicuo) El sistema deberá mostrar "Mostrando X–Y de Z vehículos" con separador de miles es-CO y `aria-live="polite"`.
- **T2.2-R5** (Estado) Mientras haya filtros activos, el conteo deberá indicar el total filtrado y el total de la flota.
- **T2.2-R6** (Estado) Mientras solo exista una página, el sistema deberá ocultar los botones de navegación y mantener el conteo.
- **T2.2-R7** (Ubicuo) Los controles deberán ser operables con teclado y tener nombre accesible.
- **T2.2-R8** (Ubicuo) La barra deberá apilarse en móvil sin desbordar horizontalmente.

### T2.3. Control de ordenamiento

- **T2.3-R1** (Ubicuo) El sistema deberá mostrar un select "Ordenar por" con Placa (A–Z), Placa (Z–A), Tipo, Estado y Documentos.
- **T2.3-R2** (Ubicuo) El valor por defecto deberá ser Placa (A–Z).
- **T2.3-R3** (Ubicuo) El select deberá tener nombre accesible y usar los componentes shadcn de `components/ui/`.
- **T2.3-R4** (Estado) Mientras la vista activa sea Tarjetas, el sistema deberá mostrar el control; mientras sea Tabla, no deberá mostrarlo.

### T2.4. Resumen por tipo

- **T2.4-R1** (Ubicuo) El sistema deberá mostrar un chip por cada tipo con vehículos, con el nombre del tipo y su cantidad, más un chip "Sin tipo" si aplica.
- **T2.4-R2** (Ubicuo) Los conteos deberán calcularse sobre la flota completa, no sobre la lista filtrada.
- **T2.4-R3** (Evento) Cuando el usuario pulse un chip, el sistema deberá aplicar ese tipo al filtro de tipo; Cuando pulse el chip activo, deberá quitar el filtro.
- **T2.4-R4** (Estado) Mientras un tipo esté seleccionado en el filtro, su chip deberá verse resaltado y marcado con `aria-pressed`.
- **T2.4-R5** (Ubicuo) La fila deberá hacer scroll horizontal cuando no quepa, sin desbordar la página.
- **T2.4-R6** (Ubicuo) El cálculo de conteos no deberá repetirse al cambiar de página ni de orden.
- **T2.4-R7** (Ubicuo) El componente deberá exportarse desde `features/scheduling/index.ts`.

---

## Fase 3 — Integración

### T3.1. Estado y derivación en `routes/vehicles.tsx`

- **T3.1-R1** (Ubicuo) El sistema deberá mantener orden, página y tamaño de página como estado local de la ruta, con valores por defecto Placa A–Z, página 1 y 48.
- **T3.1-R2** (Ubicuo) El sistema deberá derivar la lista a mostrar con `useMemo` en el orden: filtrar, ordenar, paginar.
- **T3.1-R3** (Evento) Cuando cambien los filtros, el orden o el tamaño de página, el sistema deberá volver a la primera página.
- **T3.1-R4** (Evento) Cuando el usuario alterne entre Tabla y Tarjetas, el sistema deberá conservar filtros, orden, página y tamaño de página.
- **T3.1-R5** (Ubicuo) El `StatStrip` deberá seguir calculándose sobre la lista completa y no variar con filtros, orden ni paginación.
- **T3.1-R6** (Ubicuo) La vista Tabla no deberá paginarse ni reordenarse.
- **T3.1-R7** (Ubicuo) Los handlers pasados a `VehicleCard` deberán ser estables (`useCallback`) para que la memoización surta efecto.

### T3.2. Modo tarjetas

- **T3.2-R1** (Ubicuo) El sistema deberá renderizar las tarjetas en una grilla responsive de columnas uniformes (1 en móvil, más columnas a mayor ancho), reemplazando el `flex-wrap` actual.
- **T3.2-R2** (Ubicuo) El sistema deberá renderizar como máximo el tamaño de página seleccionado de tarjetas.
- **T3.2-R3** (Ubicuo) El sistema deberá mostrar sobre la grilla el resumen por tipo y el control de orden, y bajo ella la paginación con el conteo.
- **T3.2-R4** (Ubicuo) El sistema no deberá aplicar animación de entrada por tarjeta; el cambio de página deberá usar a lo sumo un fade del contenedor.
- **T3.2-R5** (Estado) Mientras el usuario tenga `prefers-reduced-motion`, el sistema deberá omitir las animaciones.
- **T3.2-R6** (Ubicuo) Las acciones de la tarjeta deberán abrir los mismos diálogos que la tabla (detalle, disponibilidad, conductores, formulario, eliminación).

### T3.3. Carga y estados vacíos

- **T3.3-R1** (Estado) Mientras la lista se esté cargando y la vista sea Tarjetas, el sistema deberá mostrar un skeleton con la forma de la grilla.
- **T3.3-R2** (No deseado) Si no existen vehículos, entonces el sistema deberá mostrar "Todavía no hay vehículos." sin filtros, chips ni paginación.
- **T3.3-R3** (No deseado) Si existen vehículos pero ninguno coincide con los filtros, entonces el sistema deberá mostrar "Ningún vehículo coincide con los filtros." con la acción "Limpiar filtros" y sin paginación.

---

## Fase 4 — Verificación

### T4.1. Chequeos automáticos

- **T4.1-R1** (Evento) Cuando se ejecute `pnpm check-types`, el sistema deberá terminar sin errores.
- **T4.1-R2** (Evento) Cuando se ejecute `pnpm --filter web lint`, el sistema deberá terminar sin errores nuevos.
- **T4.1-R3** (Ubicuo) El código nuevo no deberá incluir comentarios.

### T4.2. Revisión manual del usuario

- **T4.2-R1** (Ubicuo) Con una flota de miles de vehículos, el modo Tarjetas deberá mostrar a lo sumo 96 tarjetas y responder con fluidez al escribir y al cambiar de página.
- **T4.2-R2** (Ubicuo) Cada tarjeta deberá mostrar el ícono `Truck` y verse distinta para activo e inactivo.
- **T4.2-R3** (Evento) Cuando el usuario cambie tamaño de página, filtro u orden, el sistema deberá volver a la página 1 con el conteo correcto.
- **T4.2-R4** (Evento) Cuando el usuario pulse un chip de tipo, el sistema deberá filtrar la grilla por ese tipo y los conteos de los chips no deberán cambiar.
- **T4.2-R5** (Ubicuo) En móvil, la grilla, los chips y la paginación no deberán desbordar horizontalmente.
- **T4.2-R6** (Ubicuo) Las acciones de la tarjeta deberán respetar los permisos del rol, igual que en la tabla.
