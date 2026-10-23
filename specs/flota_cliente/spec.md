# Flota propia del cliente

## Historia de usuario

Algunos clientes no piden la recogida de Bioger: llevan sus residuos a planta en vehículos propios y con sus propios conductores. Hoy el sistema no sabe qué vehículo ni qué conductor va a llegar. Se necesita que el cliente registre su flota (vehículos y conductores) y la use al programar sus entregas en planta: en una solicitud sin recogida, en una entrega adicional o en una ruta fija propia. Así la báscula sabe quién entra, con qué vehículo y qué servicio atiende.

## Contexto técnico (estado actual)

- **Solicitud sin recogida**: `WasteRequest.requiresTransport = false` (en el asistente, la casilla de recogida desmarcada). Hoy lo único que se guarda de los vehículos del cliente es `WasteRequest.contractVehicles` (JSON libre de placas para el contrato de disposición final, `QuoteContractFields.tsx`, `apps/web/src/lib/quote-contract.ts`). No hay vehículos ni conductores reales del cliente.
- **Programación de una solicitud sin recogida**: `confirmScheduling` no distingue `requiresTransport`; programa la solicitud con un vehículo de Bioger, valida capacidad (`listVehicleAvailability` lista todos los vehículos de la organización) y notifica al conductor, igual que una recogida.
- **Vehículos**: `Vehicle` (placa única por organización, nombre, `vehicleTypeId`, `codigoRunt`, `axleConfigurationId`, `requiresExitWeighing`, `tareWeight`, documentos). `createVehicleSchema` exige `axleConfigurationId` (spec `tipo_vehiculo_tabla_propia`).
- **Conductores**: `Drivers` (nombre, `email` obligatorio, teléfono, tipo y número de documento, `userId` opcional para el portal de conductores, `companyId` opcional). El documento es único por organización (`drivers_organization_id_type_document_number_document_key`). Varios puntos asumen `email` no nulo: `driverRecipient` (`notifications/domain/recipients.ts`), `notifyUrgentServiceToCrew` (`scheduled-services.service.ts`) y `driver-portal-provisioning.service.ts`.
- **Programación**: `ScheduledService` (vehículo, conductor, cliente, fecha, hora, `sourceType` `AD_HOC`/`FIXED_ROUTE`, residuos en `ScheduledServiceWasteType`). `externalRequestId` es único: **un servicio por solicitud**. Las rutas fijas (`FixedRoute`, con `vehicleId` y `driverId` obligatorios, + `FixedRouteStop` por cliente) generan servicios por día de la semana.
- **Báscula**: un viaje (`DisposalTrip`) se abre solo cuando hay servicios del vehículo en `PENDIENTE_INGRESO`. Hoy ese estado lo pone el conductor con `DriverPortalService.recordCollection`, que exige servicio en `RECOLECTANDO`, del día, número de manifiesto, al menos una foto y residuos con unidad de medida; luego llama `ensureOpenTripSafely`. La consulta de placa (`PlateLookupService`) muestra servicios pendientes y próximos del vehículo.
- **Contrato**: la solicitud ya guarda `contractStartDate`, `contractEndDate` y `contractDurationMonths`.
- **Portal del cliente**: `/portal` (Servicios → Mis servicios, Mis solicitudes), autenticado con `@Roles(['client'])` y limitado a los `ClientPortalAccount` del usuario.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Modelo | Se **reusan** `Vehicle` y `Drivers`, marcados como flota de un cliente (`clientId`). Báscula, consulta de placa, tara y tiquete funcionan igual |
| Quién los registra | El cliente desde el portal (sección **"Mi flota"**) y el equipo interno desde el detalle del cliente |
| Usos | (1) Solicitud sin recogida, (2) entrega adicional, (3) ruta fija del cliente |
| Conductores del cliente | Solo identificación (nombre, documento, teléfono). **Sin** acceso al portal de conductores ni correos de asignación |
| Tipo y ejes del vehículo del cliente | **Opcionales**: tipo de vehículo, configuración de ejes y código RUNT. Siguen obligatorios para la flota de Bioger. La capacidad no se valida en entregas del cliente |
| Documento del conductor | **Único por propietario**: el índice pasa a (organización, cliente, tipo, número). La misma persona puede ser conductor de varios clientes y de Bioger |
| Varios vehículos en una solicitud | **Un vehículo principal**: la solicitud genera un solo servicio (no se toca `externalRequestId`). Los demás vehículos elegidos solo van al contrato; sus llegadas se programan como entregas adicionales |
| Manifiesto | Lo digita la **báscula, opcional**, al registrar la llegada. Las cantidades y la unidad de medida las declara el cliente al programar |

## Decisiones adicionales (a validar si no convienen)

- **Datos**: `Vehicle.clientId` y `Drivers.clientId` (opcionales, `null` = flota de Bioger). `Drivers.email` pasa a opcional en la base de datos; sigue siendo obligatorio en el formulario interno de conductores de Bioger. Los avisos por correo a conductores (asignación, urgentes, aprovisionamiento del portal) se omiten si el conductor no tiene email.
- **Placa única**: la placa sigue siendo única por organización. Si el cliente intenta registrar una placa que ya existe (de Bioger o de otro cliente), se rechaza con "Esta placa ya está registrada. Comunícate con Bioger.". Limitación conocida: un transportador tercero compartido por varios clientes queda registrado en uno solo.
- **Vehículo del cliente**: placa, nombre, "¿Requiere pesaje de salida?" y tara, con las mismas reglas del spec `pesaje_salida_tara_vehiculo`; tipo, configuración de ejes y RUNT opcionales (si se elige tipo, la configuración de ejes debe ser de ese tipo). Por defecto se crea **con** pesaje de salida. No se le piden documentos (SOAT, etc.) en este spec.
- **Conductor del cliente**: nombre, tipo y número de documento, teléfono.
- **Activar / desactivar**: el cliente puede desactivar vehículos y conductores; no se borran si tienen servicios.
- **Listas internas**: Vehículos y Conductores de Bioger muestran por defecto **solo la flota de Bioger**, con un filtro "Propietario: Bioger / Clientes". Los de clientes llevan la insignia "Flota de <cliente>". La programación interna de Bioger (rutas fijas, servicios, disponibilidad de vehículos) no ofrece vehículos ni conductores de clientes, salvo en servicios de ese mismo cliente.
- **(1) Solicitud sin recogida**:
  - **Creación** (asistente, portal e interno): con la recogida desmarcada aparece el paso **"Entrega en planta"**: vehículos de la flota del cliente (al menos uno, obligatorio porque el contrato los necesita; puede crear uno ahí mismo), uno marcado como **principal**, y fecha estimada opcional.
  - **Contrato**: el contrato de disposición final toma las placas de los vehículos elegidos y reemplaza la lista libre `contractVehicles`.
  - **Aceptación en el portal**: al aceptar la cotización, el cliente confirma **fecha y hora de entrega, vehículo principal y conductor** (puede crear uno ahí mismo). La fecha debe ser igual o posterior a hoy y estar dentro de la vigencia del contrato.
  - **Programación automática**: con cliente verificado, al aceptar se crea el `ScheduledService` con esos datos y la solicitud queda `PROGRAMADA` sin `pendienteDeProgramacion`; el comercial no interviene. Con cliente nuevo queda `BLOQUEADA` como hoy, y al pasar a `PROGRAMADA` por revalidación se programa sola con los datos guardados.
  - La programación de una entrega del cliente no valida capacidad, no ofrece vehículos de Bioger y no envía avisos al conductor.
  - El comercial puede reprogramar (fecha, hora, vehículo o conductor del mismo cliente) desde el detalle de la solicitud.
- **(2) Entrega adicional**:
  - En "Mis servicios", botón **"Programar entrega"**. Pide fecha, hora, vehículo, conductor y residuos con cantidad estimada y unidad de medida.
  - Solo pueden usarla clientes con una solicitud sin recogida aceptada (`PROGRAMADA` o `CERRADA`) cuyo contrato esté vigente en la fecha pedida (`contractStartDate` ≤ fecha ≤ `contractEndDate`), y solo con los residuos y tratamientos de esa solicitud, porque esa es la tarifa vigente.
  - Crea un `ScheduledService` `AD_HOC` del cliente, con origen "Entrega adicional" y `referenceWasteRequestId` (sin `externalRequestId`).
  - Se notifica al equipo comercial (correo) para que lo vea; no requiere aprobación.
- **(3) Ruta fija del cliente**:
  - En "Mis servicios", **"Programar entregas recurrentes"**: días de la semana, hora, vigencia (desde/hasta, dentro de la del contrato), vehículo, conductor y residuos con cantidad y unidad, con las mismas condiciones de la entrega adicional.
  - Crea una `FixedRoute` del cliente con una sola parada (el propio cliente) y genera servicios como cualquier ruta fija, con `referenceWasteRequestId`.
  - El cliente puede pausarla o terminarla.
- **Llegada a planta (báscula)**: en la consulta de placa, si el vehículo es de un cliente y tiene servicios **de hoy o atrasados** sin llegar (no futuros), aparece **"Registrar llegada"** con un campo opcional de número de manifiesto.
  - Camino propio de báscula (no `recordCollection`): no exige `RECOLECTANDO`, fotos ni conductor del portal. Pasa esos servicios a `PENDIENTE_INGRESO`, registra la recolección con las cantidades y unidades declaradas por el cliente y el manifiesto si se digitó, y abre el viaje con `ensureOpenTrip`. Desde ahí el flujo es el de siempre: pesaje lleno, descarga, salida o tara.
  - Si el cliente llega con un vehículo de su flota sin servicio en esa ventana, la báscula informa que no hay entrega programada; el comercial debe programarla o reprogramarla.
- **Atrasos**: una entrega del cliente no realizada en su fecha se marca atrasada como cualquier servicio, pero con el texto **"Entrega pendiente"** en lugar de "recolección atrasada" (insignia, línea de tiempo del portal).
- **Sin aviso "Recolección realizada"** para entregas de flota del cliente (no hubo recogida). El cliente ve el avance en "Mis servicios" y el tiquete al finalizar.
- **Cierre automático**: las solicitudes sin recogida se cierran al finalizar el pesaje de su servicio, igual que las demás (spec `cierre_automatico_solicitud`). Las entregas adicionales y de ruta fija no cambian el estado de la solicitud de referencia.

## Alcance funcional

### 1. Datos
- Migración: `vehicles.client_id`, `drivers.client_id` (con índice), `drivers.email` opcional, índice único de documento del conductor reemplazado por (organización, cliente, tipo, número) con `client_id` nulo tratado como un propietario más (Bioger). `scheduled_services.reference_waste_request_id` opcional. En `waste_requests`: vehículos de la entrega (lista con principal), fecha estimada y conductor elegido.
- `@repo/shared`: esquemas de vehículo del cliente (tipo, ejes y RUNT opcionales) y conductor del cliente; entrega en planta de la solicitud y de la aceptación; entrega adicional y recurrente (residuos con cantidad y unidad); registro de llegada (manifiesto opcional).
- Ajuste de los avisos que asumen `driver.email` no nulo.

### 2. Mi flota (portal + interno)
- API del portal: CRUD de vehículos y conductores del cliente con `@Roles(['client'])`, limitado a sus `ClientPortalAccount`.
- Portal: "Mi flota" dentro del grupo Servicios del menú, con dos tablas (Vehículos, Conductores) en el formato de "Mis solicitudes" y formularios en diálogo.
- Interno: pestaña "Flota" en el detalle del cliente y filtro de propietario en Vehículos y Conductores; la programación interna excluye la flota de clientes.

### 3. Solicitud sin recogida
- Paso "Entrega en planta" en el asistente (portal e interno), con vehículo principal y creación rápida.
- Contrato de disposición final con las placas elegidas en lugar de `contractVehicles`.
- Confirmación de fecha, hora, vehículo y conductor al aceptar en el portal, y programación automática (también tras revalidación de un cliente nuevo). Reprogramación desde el detalle interno.

### 4. Entrega adicional y ruta fija del cliente
- API y pantallas en "Mis servicios" para programar entregas adicionales y recurrentes, con validación de contrato vigente y residuos permitidos, y correo al equipo comercial.

### 5. Báscula
- "Registrar llegada" en la consulta de placa para vehículos de clientes con servicios de hoy o atrasados, manifiesto opcional, apertura del viaje y registro de la recolección con las cantidades declaradas.
- Texto "Entrega pendiente" en los atrasos de entregas del cliente.

## Fuera de alcance
- Portal de conductores para conductores de clientes.
- Documentos y semáforo de vencimiento de vehículos de clientes.
- Placas compartidas entre varios clientes.
- Varios servicios por solicitud (un servicio por vehículo).
- Tarifas nuevas o cobro distinto para entregas adicionales.
- Aprobación previa de entregas por parte de Bioger.
- Control de capacidad de vehículos del cliente, de planta o de horarios de recepción.

## Criterios de aceptación
1. Un cliente registra en el portal un vehículo (sin tipo ni ejes) y un conductor de su flota; el equipo interno los ve en el detalle del cliente.
2. Un conductor con el mismo documento puede existir en la flota de dos clientes distintos.
3. Al crear una solicitud sin recogida, el cliente elige sus vehículos y el principal; el contrato de disposición final muestra esas placas.
4. Al aceptar la cotización, el cliente confirma fecha, hora, vehículo y conductor; con cliente verificado la solicitud queda programada sin intervención del comercial y sin aviso al conductor.
5. Un cliente con contrato vigente programa una entrega adicional y una ruta fija desde "Mis servicios"; los servicios aparecen en su tabla y en la programación interna.
6. En báscula, al consultar la placa del vehículo del cliente el día de la entrega (o con la entrega atrasada), se registra la llegada con o sin manifiesto y el pesaje sigue el flujo normal hasta el tiquete.
7. La solicitud sin recogida se cierra sola al finalizar el pesaje.
8. Un cliente no ve ni puede usar vehículos o conductores de otro cliente ni de Bioger (API 404).
9. Las listas internas de Vehículos y Conductores y la programación interna de Bioger no muestran flota de clientes por defecto.

## Archivos impactados (referencia)
- `apps/api/prisma/schema.prisma` + migración
- `packages/shared` (`schemas/vehicle.ts`, conductor, solicitud, programación del cliente, llegada a báscula)
- `apps/api/src/modules/route-scheduling/` (vehículos, conductores, servicios, rutas fijas, disponibilidad, notificaciones, báscula/consulta de placa, viajes de disposición)
- `apps/api/src/modules/bioger-360/client-portal/` (flota, aceptación y programación del portal), `waste-requests/` (paso de entrega, aceptación, programación automática, revalidación, contrato), `clients/`
- `apps/web/src/routes/portal/*` (Mi flota, Mis servicios, aceptación), `components/waste-request-wizard/`, `components/QuoteContractFields.tsx`, `lib/quote-contract.ts`, `routes/clients.tsx`, `routes/vehicles.tsx`, `routes/drivers*`, `components/PlateLookupPanel.tsx`, `features/scheduling/components/OverdueBadge.tsx`

## Pruebas esperadas
- Sin pruebas unitarias nuevas: actualizar solo las existentes que se rompan y verificar con `pnpm check-types`, `pnpm --filter api test` y el lint de los archivos tocados.
- Verificación manual del usuario: criterios 1–9.
