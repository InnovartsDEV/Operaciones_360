# Consulta por placa en báscula

## Historia de usuario

Objetivo: reducir los errores del operador al registrar un vehículo.

Cuando el operador consulte una placa, el sistema deberá recuperar, cuando exista información asociada:

- Cliente y NIT.
- Tipo de vehículo.
- Servicio o solicitud programada.
- Generador, cuando aplique.
- Tipo de residuo y tratamiento permitido.
- Tara y datos del último pesaje.
- Historial de pesajes relacionado con la placa.

Si existen varias solicitudes o servicios asociados, el operador deberá seleccionar el registro correcto, sin que el sistema asigne automáticamente información que corresponda a otro servicio.

> Alcance simplificado (revisión 2026-10-19): la consulta **no crea ni cambia viajes ni servicios**. La selección del servicio es solo de consulta. Se descartan el "Ingreso en planta" (nuevo origen `PLANTA`), elegir qué servicios entran al pesaje (`serviceIds`) y el endpoint de creación de servicios en planta de la versión anterior.

## Contexto técnico (estado actual)

**Ya existe:**
- Báscula: `/weighing` → `apps/web/src/components/WeighingTab.tsx` (tabla de viajes con búsqueda por placa, conductor, cliente, manifiesto) y `components/forms/WeighingEntryForm.tsx` (pesaje lleno). Endpoints en `disposal-trips/infrastructure/http/weighing.controller.ts`: `GET trips`, `GET trips/export`, `GET trips/:id/detail`, `GET trips/:id/ticket`, `GET client-waste-types`, `POST scales/:id/read`, `POST trips/:id/entry`, `POST trips/:id/exit`. Permisos `weighing:read|registerEntry|registerExit`.
- Un viaje (`DisposalTrip`) se crea cuando el conductor registra la recolección (`ensureOpenTrip`): un viaje abierto por vehículo, que agrupa **todos** los servicios `PENDIENTE_INGRESO` del vehículo ese día. `registerEntry` exige cubrir todos esos servicios. Esto **no cambia**.
- `GET trips/:id/detail` (`buildDetail`) ya entrega por servicio: número, etiqueta, estado, hora, conductor, cliente con documento (NIT), manifiesto, descargas con tratamientos sugeridos y `allowedWasteTypes` (residuos habilitados del cliente por tarifa, spec `validacion_residuo_cliente`).
- `DisposalTrip` ya trae pesos (`entryWeight` lleno, `exitWeight` = tara, `netWeight`), ticket, fechas, y sus `entries` (cliente, generador, residuo, tratamiento, celda, manifiesto).
- Vehículos: `Vehicle` (`plate`, `vehicleTypeId` → `Parameter` con `capacidad_maxima`, `requiresWeighing`, `isActive`) y `VehicleRepository.findByPlate`. Placas normalizadas con `normalizePlate`, únicas por organización.

**No existe:**
- Consulta por placa: el operador filtra la tabla, que solo trae viajes de hoy o abiertos, sin vehículo, tara ni historial.
- Último pesaje finalizado e historial por vehículo (no hay consulta de viajes por vehículo sin filtro de fecha).
- El generador de la solicitud no llega al módulo de báscula; hoy el formulario precarga el generador con el nombre del cliente.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Alcance | La consulta no crea ni cambia viajes ni servicios |
| Varios servicios | El operador **selecciona** el servicio correcto en la consulta y el panel muestra solo los datos de ese servicio; el pesaje sigue cubriendo todos los pendientes del vehículo (la selección no cambia el registro) |
| Sin servicio pendiente | Se muestra "Sin servicios pendientes"; no hay flujo de ingreso en planta |
| Vehículos consultables | Solo flota registrada; una placa no registrada se informa como tal |
| Interfaz | Campo "Consultar placa" sobre la tabla; el resultado se abre en un **modal**. La búsqueda actual de la tabla no cambia |

## Decisiones adicionales (a validar si no convienen)

### Consulta
- `GET /api/weighing/plate-lookup?plate=…` (permiso `weighing:read`), placa normalizada con `normalizePlate`. Respuesta:
  - `vehicle`: id, placa, nombre, tipo de vehículo (nombre) y capacidad con su unidad, `requiresWeighing`, `isActive`, conductor(es) asignado(s).
  - `openTrip`: viaje abierto (id, número de viaje, estado, ticket, conductor del viaje) o `null`.
  - `pendingServices`: servicios `PENDIENTE_INGRESO` del viaje abierto, con los mismos datos que el detalle de viaje (número, etiqueta/folio, hora, conductor, cliente con NIT, manifiesto, residuos declarados con tratamientos sugeridos, residuos habilitados del cliente) más `origin`: `RUTA_FIJA`, `PUNTUAL` o `SOLICITUD`. Lista vacía si no hay viaje abierto.
  - `upcomingServices`: servicios del vehículo hoy aún no recolectados (`PROGRAMADO`…`RECOLECTANDO`), solo informativos: número, etiqueta, hora, estado y cliente.
  - `lastWeighing`: último viaje `FINALIZADO` del vehículo (por fecha de servicio y salida): tara (`exitWeight`), peso lleno (`entryWeight`), neto, fecha de salida y número de ticket; `null` si el vehículo nunca se ha pesado.
  - `history`: últimos 10 viajes **finalizados** del vehículo (cualquier fecha): fecha, número de viaje, ticket, pesos, y por entrada cliente, generador y residuo. El viaje abierto no aparece en el historial.
- "Hoy" = fecha de Bogotá, igual que el resto del módulo.
- Placa no registrada → 404 "La placa {placa} no está registrada en la flota." Vehículo inactivo → se muestra la información con aviso y se ocultan las acciones.
- Generador: se muestra el registrado en pesajes anteriores (`history`) y, para pendientes, el cliente como generador por defecto (igual que la precarga del formulario). El generador de la solicitud queda fuera de alcance.
- Nada de un servicio se mezcla con otro: el detalle muestra solo los datos del servicio marcado; la tara y el último pesaje se muestran aparte y nunca se asignan a un servicio.

### UI
- `WeighingTab`: campo "Consultar placa" arriba de la tabla (mayúsculas, sin espacios al enviar). Al consultar se abre un modal (hoja inferior en móvil) con:
  - Vehículo: placa, nombre, tipo y capacidad con su unidad (si el tipo de vehículo no tiene unidad configurada se indica "sin unidad configurada"), estado (inactivo con aviso). Conductores rotulados: "Conductor del viaje" (el del viaje abierto) y "Asignado al vehículo".
  - Tara y último pesaje (peso lleno, neto, fecha, ticket).
  - Servicios pendientes: lista seleccionable (una fila por servicio con número, origen y cliente). Con **un** pendiente viene marcado; con **varios** ninguno viene marcado. Al marcar uno, el panel muestra el **detalle de ese servicio**: cliente y NIT, conductor del servicio, generador (rotulado como valor por defecto: el cliente), residuos declarados, tratamientos permitidos, residuos habilitados (código y nombre, hasta 12 y "y N más") y manifiesto. Sin selección no se muestra ningún detalle. Nota fija: "El pesaje cubre todos los servicios pendientes del vehículo".
  - Próximos servicios (informativos).
  - Historial (colapsable) con enlace "Ver en la tabla" que filtra por esa placa.
- Acciones del modal (al pie): "Registrar pesaje lleno" (viaje en `PENDIENTE_INGRESO`; deshabilitada hasta marcar un servicio) y "Registrar pesaje vacío" (viaje `EN_PLANTA`; no requiere selección), con los mismos permisos y diálogos que la acción por fila de la tabla. El diálogo de pesaje lleno no cambia: lista todos los servicios del viaje porque `registerEntry` exige cubrirlos. Sin viaje abierto no hay acciones. Al usar una acción o "Ver en la tabla" el modal se cierra.
- Un error de consulta (placa no registrada) vive dentro del modal, así que no queda en pantalla al cerrarlo.
- Sin pendientes ni viaje abierto: "Sin servicios pendientes para esta placa hoy".

## Alcance funcional

### 1. Contrato
- `@repo/shared`: tipo `PlateLookupResult` (y sus partes) y esquema de la consulta (`plate`).

### 2. API
- Repositorio de viajes: último viaje finalizado e historial (10) por vehículo, sin filtro de fecha.
- `DisposalTripsService.lookupPlate` reutilizando el armado de detalle de servicios del viaje abierto.
- Endpoint `GET weighing/plate-lookup`.

### 3. UI
- `PlateLookupPanel` en `WeighingTab` (campo + modal de resultado) y acciones que abren los diálogos existentes.

## Fuera de alcance
- Ingreso en planta / servicios sin solicitud creados desde la báscula (origen `PLANTA`).
- Elegir qué servicios entran al pesaje (la selección es solo de consulta); cambios a `registerEntry` o `registerExit`.
- Vehículos no registrados en la flota (terceros/clientes).
- Lectura automática de placa (cámara/OCR).
- Generador de la solicitud de residuos en la consulta.
- Cambiar el pesaje vacío, el tiquete PDF o el Excel.

## Criterios de aceptación
1. Al consultar una placa registrada se abre un modal donde el operador ve nombre, tipo y capacidad del vehículo, la tara y los datos del último pesaje, y el historial de la placa.
2. Con varios servicios pendientes ninguno viene marcado y no se muestra detalle; al marcar uno, el operador ve su número, origen, cliente con NIT, generador, residuos y tratamientos permitidos, y manifiesto, sin datos de otros servicios.
2b. Con un solo pendiente, viene marcado y su detalle se muestra.
3. Los próximos servicios del vehículo aparecen como informativos, sin acciones.
4. Una placa no registrada muestra "La placa … no está registrada en la flota."
5. Un vehículo inactivo muestra la información con aviso y sin acciones.
6. Sin viaje abierto se muestra "Sin servicios pendientes para esta placa hoy" y no hay acciones de pesaje.
7. Un vehículo que nunca se ha pesado muestra tara y último pesaje como "Sin pesajes registrados".
8. "Registrar pesaje lleno" (solo con un servicio marcado) y "Registrar pesaje vacío" abren los mismos diálogos que la tabla y respetan los mismos permisos.
9. El enlace del historial filtra la tabla por esa placa y cierra el modal.
11. El historial solo incluye viajes finalizados; un vehículo con solo un viaje abierto muestra "Sin pesajes registrados".
12. Los conductores del modal están rotulados (del viaje, del servicio, asignado al vehículo) y coinciden con los del diálogo de detalle.
13. Cerrar el modal descarta el error de una consulta fallida.
10. La consulta no crea ni modifica viajes ni servicios.

## Archivos impactados (referencia)
- `packages/shared/src/entities/disposal-trip.ts`, esquemas de pesaje
- `apps/api/src/modules/route-scheduling/disposal-trips/` (service, repositorio y puerto, controller, DTO)
- `apps/web/src/components/WeighingTab.tsx`, nuevo `PlateLookupPanel.tsx`

## Pruebas
- Verificación final: `pnpm check-types`, lint web/api, `pnpm --filter api test` (suite existente, sin pruebas unitarias nuevas).
- Revisión manual del usuario.
