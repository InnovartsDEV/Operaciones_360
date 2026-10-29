# Requisitos EARS por tarea — Buscador y filtros en vehículos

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

### T1.1. Helper puro de filtrado de vehículos

- **T1.1-R1** (Ubicuo) El sistema deberá exponer `filterVehicles(vehicles, { search, status, typeId })` como función pura, sin dependencias de React ni del API.
- **T1.1-R2** (Evento) Cuando `search` contenga texto, el sistema deberá conservar solo los vehículos cuya placa, normalizada con `normalizePlate`, contenga el `search` normalizado con `normalizePlate`.
- **T1.1-R3** (Evento) Cuando `search` sea vacío o quede vacío tras normalizar (solo espacios o guiones), el sistema no deberá filtrar por placa.
- **T1.1-R4** (Evento) Cuando `status` sea `active`, el sistema deberá conservar solo los vehículos con `isActive = true`; cuando sea `inactive`, solo los de `isActive = false`; cuando sea `all`, ambos.
- **T1.1-R5** (Evento) Cuando `typeId` tenga un valor, el sistema deberá conservar solo los vehículos con ese `vehicleTypeId`; cuando sea `all`, no deberá filtrar por tipo.
- **T1.1-R6** (Ubicuo) El sistema deberá combinar los tres criterios con AND.
- **T1.1-R7** (Ubicuo) El sistema deberá conservar el orden original de la lista y no mutar el arreglo recibido.
- **T1.1-R8** (Ubicuo) `@repo/shared` deberá resolverse por el alias de Vite a `src` sin incorporar el bundle completo de Zod al importar `normalizePlate`.
- **T1.1-R9** (Opcional) Donde `apps/web` tenga un runner de pruebas, el sistema deberá incluir tests unitarios del helper para placa parcial, guiones/espacios/minúsculas, estado, tipo, combinación y búsqueda vacía.

---

## Fase 2 — UI

### T2.1. Componente `VehicleFilters`

- **T2.1-R1** (Ubicuo) El sistema deberá renderizar un input de texto con ícono de búsqueda y `Label` asociado ("Buscar por placa") y placeholder "Escribe la placa…".
- **T2.1-R2** (Evento) Cuando el usuario escriba en el input, el sistema deberá aceptar cualquier carácter (minúsculas, espacios, guiones) y mantener el foco entre pulsaciones.
- **T2.1-R3** (Ubicuo) El sistema deberá renderizar un select de estado con las opciones Todos, Activos e Inactivos, y nombre accesible.
- **T2.1-R4** (Ubicuo) El sistema deberá renderizar un select de tipo con la opción "Todos los tipos" y una opción por cada tipo del catálogo de tipos de vehículo, y nombre accesible.
- **T2.1-R5** (Estado) Mientras al menos un filtro esté activo (texto no vacío, estado distinto de Todos o tipo distinto de Todos), el sistema deberá mostrar el botón "Limpiar filtros" y el conteo de resultados ("N de M vehículos").
- **T2.1-R6** (Estado) Mientras no haya filtros activos, el sistema no deberá mostrar el botón "Limpiar filtros" ni el conteo.
- **T2.1-R7** (Evento) Cuando el usuario pulse "Limpiar filtros", el sistema deberá restablecer texto, estado y tipo a sus valores por defecto.
- **T2.1-R8** (Ubicuo) El conteo de resultados deberá anunciarse con `aria-live="polite"`.
- **T2.1-R9** (Ubicuo) El componente deberá ser controlado por props (valores y callbacks) y usar los componentes shadcn existentes en `components/ui/`.
- **T2.1-R10** (Ubicuo) La barra deberá apilarse en móvil y disponerse en fila en escritorio sin desbordar horizontalmente.
- **T2.1-R11** (Ubicuo) El componente deberá exportarse desde `features/scheduling/index.ts`.

### T2.2. Integración en `routes/vehicles.tsx`

- **T2.2-R1** (Ubicuo) El sistema deberá mantener el estado de búsqueda, estado y tipo como estado local de la ruta, con valores por defecto vacío / Todos / Todos.
- **T2.2-R2** (Ubicuo) El sistema deberá derivar la lista filtrada con `useMemo` a partir de `vehicles` y los tres criterios.
- **T2.2-R3** (Estado) Mientras existan vehículos en la organización, el sistema deberá mostrar la barra de filtros entre el `StatStrip` y el contenido, en modo tabla y en modo tarjetas.
- **T2.2-R4** (Estado) Mientras no existan vehículos, el sistema no deberá mostrar la barra de filtros y deberá mostrar "Todavía no hay vehículos.".
- **T2.2-R5** (Ubicuo) El sistema deberá alimentar con la lista filtrada la lista de registros móvil, la tabla de escritorio y las tarjetas.
- **T2.2-R6** (Evento) Cuando el usuario alterne entre Tabla y Tarjetas, el sistema deberá conservar el texto y los filtros.
- **T2.2-R7** (Ubicuo) El `StatStrip` deberá seguir calculándose sobre la lista completa de vehículos.
- **T2.2-R8** (Ubicuo) El sistema deberá respetar el patrón de extracción de UI para que escribir en el input no re-renderice innecesariamente la tabla ni el sidebar.

### T2.3. Estado vacío por filtros

- **T2.3-R1** (No deseado) Si existen vehículos pero la lista filtrada está vacía, entonces el sistema deberá mostrar "Ningún vehículo coincide con los filtros." en lugar de la tabla o las tarjetas.
- **T2.3-R2** (Evento) Cuando se muestre ese mensaje, el sistema deberá ofrecer una acción "Limpiar filtros" que restablezca los tres filtros.
- **T2.3-R3** (Ubicuo) El mensaje de "Todavía no hay vehículos." deberá permanecer exclusivo del caso de flota vacía.

### T2.4. Animación de filas al filtrar

- **T2.4-R1** (Evento) Cuando cambie la lista filtrada por una acción del usuario, el sistema no deberá re-disparar de forma molesta el stagger de `MotionTableBody`.
- **T2.4-R2** (Ubicuo) El sistema deberá mantener intacta la animación de montaje inicial de la tabla.
- **T2.4-R3** (Estado) Mientras el usuario tenga `prefers-reduced-motion`, el sistema deberá respetar esa preferencia como en el resto de la app.

---

## Fase 3 — Verificación

### T3.1. Chequeos automáticos

- **T3.1-R1** (Evento) Cuando se ejecute `pnpm check-types`, el sistema deberá terminar sin errores.
- **T3.1-R2** (Evento) Cuando se ejecute `pnpm --filter web lint`, el sistema deberá terminar sin errores nuevos.
- **T3.1-R3** (Ubicuo) El código nuevo no deberá incluir comentarios.

### T3.2. Revisión manual del usuario

- **T3.2-R1** (Evento) Cuando el usuario escriba `abc`, `abc-1`, `ABC 1` o `abc1`, el sistema deberá mostrar solo vehículos cuya placa coincida, en modo tabla y en modo tarjetas.
- **T3.2-R2** (Evento) Cuando el usuario combine texto, estado y tipo, el sistema deberá mostrar solo los vehículos que cumplan los tres.
- **T3.2-R3** (Evento) Cuando el usuario use "Limpiar filtros", el sistema deberá volver a mostrar toda la flota.
- **T3.2-R4** (Ubicuo) En móvil, la barra no deberá desbordar y la lista de registros deberá respetar el filtro.
- **T3.2-R5** (Ubicuo) El `StatStrip` no deberá cambiar al filtrar.
