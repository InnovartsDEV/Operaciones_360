# Varios transportes en la misma solicitud y cotización (en ruta e individual)

## Historia de usuario

- Como **cliente** (portal) o **comercial** (wizard interno), quiero pedir en la misma solicitud varios transportes, cada uno con su tipo de vehículo, para cubrir sedes y volúmenes distintos.
- Como cliente o comercial, quiero pedir un transporte **en ruta**: un mismo vehículo que recoge en **varios puntos** del cliente en un solo recorrido.
- Como cliente o comercial, quiero pedir un transporte **individual**: un vehículo dedicado a **un solo punto**.
- Como cliente o comercial, quiero decir en cada punto qué residuos y cuántos se recogen ahí.
- Como comercial, quiero ajustar y negociar cada transporte en la cotización, y que el cliente vea cada uno en el PDF, el correo y el portal.

## Conceptos confirmados (2026-12-11)

| Concepto | Significado |
|---|---|
| Línea de transporte | Un vehículo (tipo + configuración de ejes) con una modalidad y una tarifa. Una solicitud puede tener varias |
| Transporte **individual** (`INDIVIDUAL`) | Una línea con **un solo punto** de recogida. Se cobra por viaje: `viajes × tarifa` |
| Transporte **en ruta** (`RUTA`) | Una línea con **dos o más puntos** del mismo cliente, recorridos en orden. Se cobra **por parada** |
| Punto | Dirección escrita en la solicitud (dirección, departamento, ciudad, mapa). No se guarda en el cliente |
| Residuos | Cada ítem de residuo pertenece a un punto, con su cantidad. El mismo tipo de residuo en dos puntos son dos ítems |
| Quién arma las líneas | Cliente (wizard del portal) y comercial (wizard interno). El comercial ajusta y negocia en la cotización |
| Tarifas | `TarifaVehiculo` gana la modalidad: `INDIVIDUAL` = valor por viaje (como hoy), `RUTA` = valor por parada |
| Línea principal | La primera individual; si no hay, la primera en ruta. Alimenta la cabecera y la programación en la fase 1 |
| Entrega | Dos fases. Esta spec implementa la fase 1; la fase 2 se especifica aparte |

## Decisiones adicionales (a validar si no convienen)

- **Paradas en ruta:** `paradas = puntos × viajes`. Los viajes de la línea son `ceil(kg de todos sus puntos / pesoMaximoKg)` o viajes manuales, y en cada viaje se visitan todos los puntos. Valor de la línea = `paradas × tarifa por parada`.
- **Individual:** viajes = `ceil(kg de su punto / pesoMaximoKg)` o viajes manuales. Valor = `viajes × tarifa por viaje`. Igual que hoy, pero por línea.
- **Varias individuales del mismo tipo:** se permiten (por ejemplo, dos sedes con turbo dedicado). No hay restricción de pareja tipo + modalidad.
- **Frecuencia y fecha de inicio** (`pickupFrequencyId`, `pickupStartDate`, `pickupWeekdays`): siguen en la cabecera y aplican a todas las líneas.
- **Una sola línea individual = formato actual:** si el wizard termina con una sola línea `INDIVIDUAL`, se envía y guarda como hoy (campos de cabecera, sin líneas). Solo se crean filas de líneas cuando hay más de una línea o hay una línea en ruta.
- **Cabecera con líneas:** `requiresTransport = true`; `vehicleTypeId`, `axleConfigurationId`, `tarifaVehiculoId`, `listVehicleTariffValue`, `vehicleTariffValue`, `manualTrips`, `tripsCount` = los de la línea principal; `pickupAddress`, `pickupDepartment`, `pickupCity`, `pickupLat`, `pickupLng` = su primer punto; `transportValue` = **suma de todas las líneas**, para que `tariffValue = subtotal residuos + transportValue` siga cuadrando.
- **Edición en cotización:** solo en `PENDIENTE_COTIZACION`, con `wasteRequest:update`, vía `PUT /api/waste-requests/:id/transport-lines`, que reemplaza líneas, puntos y asignación de ítems y recalcula cabecera y totales. El comercial puede convertir una solicitud sin líneas en una con líneas desde ahí.
- **Negociación:** el valor negociado de cada línea va en el endpoint de líneas. Con líneas, `vehicleTariffValue` del cuerpo de la cotización se ignora.
- **Refresco de tarifas:** con líneas, cada línea se refresca con la tarifa vigente de su modalidad y tipo de vehículo.
- **Documentos:** PDF del TE, correo y portal muestran una fila por línea: "Transporte individual – Turbo – 2 viajes" o "Transporte en ruta – Turbo – 3 puntos × 1 viaje = 3 paradas". Sin líneas, la fila actual "Transporte".
- **Programación (fase 1):** solo la línea principal se programa automáticamente (es lo que tiene la cabecera). Las demás se programan a mano hasta la fase 2. El detalle muestra "Esta solicitud tiene N transportes; solo el principal se programa automáticamente".

## Restricción: el impacto se mantiene acotado

- Una solicitud **sin líneas** (todas las actuales y toda nueva con un solo transporte individual) se comporta exactamente como hoy. No hay migración de datos de solicitudes.
- Los campos de transporte y recogida de la cabecera no se eliminan ni cambian de significado para sus lectores (programación, báscula, avance, cierre automático, asistente IA, exportación CSV, liquidación).
- Los endpoints existentes solo ganan campos opcionales (`transportLines`) y un endpoint nuevo.
- Toda búsqueda de tarifas de vehículo que no pida modalidad sigue viendo solo `INDIVIDUAL`.
- Los borradores (`WasteRequestDraft`) no guardan el formulario (solo documentos), así que no cambian.

## Alcance funcional — Fase 1

### 1. Modelo
- Enum `ModalidadTransporte` (`RUTA`, `INDIVIDUAL`).
- `TarifaVehiculo.modalidad` (default `INDIVIDUAL`). Unicidad `(organizationId, vehicleTypeId, modalidad)` para filas no eliminadas.
- `WasteRequestTransport` (`waste_request_transport`): `wasteRequestId`, `position`, `modalidad`, `vehicleTypeId`, `axleConfigurationId`, `tarifaVehiculoId`, `listVehicleTariffValue`, `vehicleTariffValue`, `manualTrips`, `tripsCount`, `stopsCount`, `transportValue`, `isPrincipal`.
- `WasteRequestTransportPoint` (`waste_request_transport_point`): `transportId`, `position`, `address`, `department`, `city`, `lat`, `lng`.
- `WasteRequestItem.transportPointId` (nullable, `SetNull`).
- `ClienteTarifaVersion.modalidad` (nullable, copia).

### 2. Tarifas
- Pantalla y API de tarifas de vehículo con modalidad (crear/editar, columna, filtro). En `RUTA` el valor se rotula "Valor por parada".
- Duplicado por tipo de vehículo + modalidad.
- `findSelectable` acepta `modalidad` opcional; sin ella, `INDIVIDUAL`. El precheck devuelve también las tarifas `RUTA` seleccionables para el cliente.

### 3. Creación y edición de la solicitud
- `createWasteRequestSchema`, `createInternalWasteRequestSchema` y `updateWasteRequestSchema` aceptan `transportLines` opcional: líneas con modalidad, tipo, configuración de ejes, tarifa, viajes manuales opcionales y puntos; cada punto con dirección y sus ítems.
- Con `transportLines`, el servidor valida (individual = 1 punto, ruta ≥ 2, todo ítem en un punto, todo punto con al menos un ítem, tarifa de la modalidad y tipo correctos, configuración de ejes activa del tipo) y deriva la cabecera. Las reglas actuales de cabecera (`pickupAddress`, `vehicleTypeId`) se cumplen con los valores derivados.
- Sin `transportLines`, igual que hoy.

### 4. Cotización y aceptación
- `PUT :id/transport-lines` (cotización), auditado.
- `findOne` devuelve `transportLines` con puntos e ítems por punto (vacío si no hay).
- `resolveQuotePricing`/`projectQuote`, `refresh-tariffs` y `validateTariffGeneration` por línea cuando hay líneas.
- `acceptQuote` hace upsert de un `ClienteTarifaVehiculo` por línea, y `ClientTariffGenerationService` crea una `ClienteTarifaVersion` por línea con su modalidad.

### 5. Vistas
- Wizard interno y del portal (`WasteDetailStep`): sección "Transportes" con lista de líneas, puntos por línea y residuos por punto. Con una sola línea individual se ve y se comporta como hoy.
- Pantalla de cotización (`WasteRequestQuoteForm`): edición de líneas, puntos, asignación de ítems y valor negociado por línea.
- Desglose (`buildQuoteBreakdown`), payload del TE, correo y portal con filas por línea.
- Detalle interno y portal: lista de transportes con sus puntos, y aviso de programación.

## Fase 2 — Operación por línea y punto (solo referencia, spec aparte)

- Programación por línea: individual → `scheduleAdHoc`; ruta → servicio con paradas ordenadas por punto.
- Báscula y avance (kg entregados) por punto y por línea.
- Estado de programación por línea en detalle y portal.
- Los campos de cabecera se mantienen.

## Fuera de alcance

- Guardar los puntos como sedes del cliente.
- Cambios en programación, báscula, avance, cierre automático, asistente IA, exportación CSV y liquidación (siguen leyendo la cabecera).
- Optimización del orden de los puntos de la ruta.
- Migrar solicitudes existentes a líneas.
