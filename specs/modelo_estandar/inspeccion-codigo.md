# Inspección: qué es estándar y qué no

Medido el 2026-12-07 sobre `feat/modelo-estandar` (commit `3461e31`), en la base de pruebas y en el código de `apps/api`, `apps/web` y `packages/shared`. Se excluyen pruebas (`*.spec.ts`) y archivos generados.

**Estándar** = sirve a cualquier empresa sin tocar código: sin residuos en lo genérico, sin Bioger, módulos por empresa respetados, nombres genéricos en inglés, datos aislados por empresa.

## 1. Resumen por capa

| Capa | Estado | En una línea |
|---|---|---|
| Base de datos (tablas y columnas) | ✅ Estándar | Inglés, plural, `timestamptz`, empresa con llave foránea; residuos aislados en 9 tablas 1:1 |
| Módulos por empresa | ✅ Estándar | Se exigen en toda la API y la web filtra permisos y menú |
| Dependencias entre carpetas | ✅ Estándar | Programación no importa Bioger; la base común no importa negocio |
| Aislamiento por empresa | ✅ Probado (C0) | `casos/41`: 178 rutas con ids de BIOGER desde otra empresa, 0 fugas |
| Enums | 🟡 Parcial | Nombres de tipo viejos y valores en español (E2 pedía inglés) |
| Capa Prisma | 🟡 Parcial | Modelos renombrados; 71 campos y muchas relaciones con nombre viejo |
| Configuración por empresa | ✅ Hecho (C1, C2) | Módulos, marca, flota, tiquete, registro del portal, Siesa y plantillas por empresa |
| Textos de pantalla y correos | 🟡 Parcial | `businessTerms` en 23 archivos; ~436 textos de residuos fijos |
| Organización del código | ❌ No estándar | Carpetas por cliente (`bioger-360`, `route-scheduling`), no por producto |
| Vocabulario del código | ❌ No estándar | ~13.300 usos de nombres viejos contra ~1.000 nuevos |
| API pública (rutas y permisos) | ❌ No estándar | Rutas y recursos con nombres viejos (decisión: se conservan por ahora) |
| Bioger fijo en el código | ✅ Quitado (C1) | Queda solo el alias `owner=bioger` → `own` para apps instaladas |
| POM y YMS como productos | 🟡 Servicios creados (C4) | `ORDERS`, `QUOTES`, `CREDIT_CHECK`, `RECEIVING` se prenden uno a uno; el código sigue en las carpetas viejas hasta C5 |

## 2. Lo que ya es estándar

### Base de datos
- 94 modelos. Todas las tablas propias en inglés, `snake_case` y plural. Solo están en singular las 8 tablas de better-auth (`account`, `member`, `organization`, `session`…), que son de la librería y quedan así a propósito.
- 0 columnas `timestamp` sin zona: todas son `timestamptz`.
- 52 tablas con `organization_id` uuid y llave foránea, ninguna sin ella. Las tablas hijas (`order_lines`, `order_stops`, `trip_crew_members`…) heredan la empresa del padre, como pide `convenciones-bd.md` §1.
- Residuos aislados en 9 tablas 1:1: `item_type_waste_profiles`, `client_waste_profiles`, `waste_treatments`, `waste_treatment_rules`, `order_wastes`, `order_line_wastes`, `order_waste_generators`, `weighing_entry_wastes`, `tariff_waste_dimensions`.
- Núcleo genérico: `orders`, `order_stops`, `trips`, `trip_stops`, `route_templates`, `weighings`, `locations`, `item_types`, `carriers`, `parties`, `tariffs`, `client_tariffs`, `receiving_windows`, `schedule_proposals`.
- Excepción: `user_preferences.sidebarLayout` está en camelCase.

### Módulos por empresa
- `Auth.ts` traduce cada permiso a su módulo (`arePermissionsInEnabledModules`) y lo exige para toda la API, en el mismo lugar donde se revisan los permisos.
- `@RequiresModule` en 16 controladores (báscula, tratamientos, generadores, propuestas de entrega, portal…).
- La web filtra permisos por módulos (`filterGrantedByModules`) y esconde menú y campos con `wasteEnabled`/`weighingEnabled`.
- Solicitudes funcionan sin `WASTE` desde S6 (`casos/38`, `casos/40`).

### Dependencias
- `route-scheduling` → `bioger-360`: 0 imports. Se hablan por 15 puertos (`route-scheduling/domain/ports/`), y la implementación vive en `bioger-360/scheduling-integration`.
- La base común (`parameters`, `areas`, `members`, `roles`, `audit`, `common`, `lib`, `mail`, `forms`) no importa ni `bioger-360` ni `route-scheduling`.

### Otros
- Consecutivos genéricos por empresa (`sequence_counter`), Siesa opcional por empresa (`organization_integrations`), marca por empresa, flota con maquinaria (`internal_code`, horas o km), hora de Bogotá en pantallas.

## 3. Lo que está a medias

### Aislamiento por empresa (probado en C0, 2026-12-07)
- `casos/41-aislamiento-empresas.mjs` lee las rutas de los controladores, así que una ruta nueva entra sola a la prueba.
- Un administrador normal (no superadmin) de la empresa "Aislamiento C0", con todos los módulos prendidos, llamó cada ruta de personal con ids reales de BIOGER: **178 rutas, 0 fugas, 0 respuestas 2xx con id ajeno**. 159 de las 178 son concluyentes (rechazo 403/404, o 400 por la regla de empresa).
- Las otras 19 (subidas de archivos, pesajes de entrada y salida, cotización, programación) se cortan en la validación antes de buscar. Revisadas en código: todas empiezan buscando con la empresa activa (`findOne`, `assertCanManage`, `requireUsable`, `findTrip`, `findOwned`, `clientIdentity`).
- 48 listados de la otra empresa: ninguno trae ids de BIOGER.
- Dentro de BIOGER: el cliente del portal no ve solicitudes, documentos ni servicios de otro cliente (404), ni entra a otra empresa por la URL (403); el conductor no ve servicios de otro conductor (404).
- 4 rutas responden 200 vacío con un id ajeno porque consultan con la empresa activa y no usan el id para buscar (`generators/document-types` ×2, `weighing-info`, `fixed-routes/client-reference`). Quedan en una lista revisada dentro del caso.
- `POST /weighing/scales/:id/read` ignora el id: lee el equipo configurado para todo el servidor. No hay fuga, pero el id sobra.
- La corrida con cambios (`MUTATIONS=1`) no dejó rastro en BIOGER: 0 auditorías del otro administrador, 0 datos cambiados.
- Sin datos en BIOGER para probar: campos y respuestas de formularios (3 rutas).
- Hallazgo de base: 10 columnas guardan quién hizo algo en `text` y sin llave foránea: `audit_logs.actor_user_id`, `client_tariff_generations.actor_user_id`, `form_submissions.submitted_by_id`, `receiving_windows.closed_by_user_id`, `schedule_proposals.proposed_by_user_id`, `trip_stop_results.recorded_by_member_id`, `vehicle_technical_sheets.updated_by_user_id`, `weighings.entry_by_member_id`, `exit_by_member_id`, `unloaded_by_member_id`.

### Enums
- 12 tipos conservan nombres de tablas viejas: `WasteRequestStatus`, `WasteRequestChannel`, `WasteRequestPaymentTerms`, `ScheduledServiceStatus`, `ScheduledServiceSource`, `ScheduledServicePriority`, `ScheduledServiceExecutionResult`, `DisposalTripStatus`, `DisposalUnloadSource`, `DeliveryWindowStatus`, `DeliveryProposalStatus`, `DeliveryProposalKind`.
- 13 tienen valores en español (`PENDIENTE`, `PROGRAMADO`, `EN_PLANTA`, `ACTIVA`, `CONTADO`…). E2 decidió inglés en la base con traducción en la API. Después el dueño decidió no renombrar los estados de solicitudes. **Falta decidir el resto.**
- Los enums nuevos ya están en inglés: `TripStopKind`, `LocationKind`, `PartyRole`, `TariffBasis`, `ResourceKind`, `UsageUnit`.

### Capa Prisma
- Los modelos tienen nombre nuevo (`Order`, `TripStop`, `RouteTemplate`, `Weighing`, `Carrier`, `ItemType`…), pero por diseño de la migración (cambiar solo `@map`) quedan **71 campos** cuyo nombre en Prisma no coincide con la columna:

| Grupo | Ejemplos (Prisma → columna) | Cantidad |
|---|---|---|
| Producto como residuo | `wasteTypeId` → `item_type_id` (líneas, paradas, ventanas, pesajes, rutas, reglas) | 10 |
| Pedido como solicitud | `wasteRequestId`/`externalRequestId` → `order_id`, `referenceWasteRequestId` → `reference_order_id` | 9 |
| Parada como servicio | `scheduledServiceId` → `trip_stop_id`, `scheduledServiceResultId` → `trip_stop_result_id` | 8 |
| Plantilla de ruta como ruta fija | `fixedRouteId`/`fixedRouteStopId` → `route_template_*` | 8 |
| Español | `tarifaResiduoId`, `tarifaVehiculoId`, `tratamientoId`, `generadorId`, `designacion`, `numeroEjes`, `pesoMaximoKg`, `toleranciaPositivaPct` | 9 |
| Cartera de Siesa | `carteraHasOverdue`, `carteraCheckFailed`, `carteraCheckedAt`, `carteraOverdueApproved` → `has_overdue`… | 4 |
| Prefijos repetidos | `quotedValue` → `value`, `contractStartDate` → `start_date`… | 9 |
| Errores | `deparment` (2), `idAssignedMember`, `tolerance` → `tolerance_pct`, `deliveredKg` → `fulfilled_kg`, `RouteTemplateStop.order` → `position` | 7 |
| Otros | `windowId`, `tripId` (en propuestas y pesajes, que no son viajes), `transportationCompanyId` → `carrier_id` | 7 |

- También hay relaciones con nombre viejo: `Organization.wasteRequests`, `disposalTrips`, `disposalTripEntries`, `scheduledServiceWasteTypes`; `Vehicle.disposalTrips`; `ItemType.wasteRequestItems`; `Party.clientes`; `Organization.tratamientos`.

### Configuración por empresa

| Ya por empresa | Todavía global o fijo |
|---|---|
| Módulos, marca, configuración de flota, activación de Siesa, ajustes de báscula, plantillas de avisos | 13 variables `SIESA_*` (credenciales compartidas, P5) |
| | `CLIENT_PORTAL_ORG_SLUG`: el autorregistro solo crea clientes en una empresa |
| | Códigos `COTIZACION_PAB`, `CONTRATO_CICLO_COMPLETO`, `CONTRATO_DISPOSICION_FINAL` y su contenido (`quote-template-payloads.ts`) |
| | Tiquete de báscula: `ticket-layout.config.ts` con razón social, parque y dirección de BIOGER |
| | Capacidad siempre en kg; viaje = vehículo + un día (no hay viajes de varios días) |

### Textos de pantalla y correos
- `businessTerms` (`lib/business-terms.ts`) adapta textos a la empresa en 23 archivos (solicitudes, tarifas, rutas, programación).
- Quedan ~436 textos con residuo, recolección, disposición, planta, celda, generador o tratamiento. Una parte está bien porque son pantallas del módulo de residuos (tratamientos, generadores, celdas). Los que una empresa sin `WASTE` sí ve:

| Área genérica | Archivos con más textos |
|---|---|
| Tarifas | `TarifaResiduoForm.tsx` (27), `tariffs.tsx` (22), `ClientTariffsForm.tsx` |
| Báscula y pesaje | `WeighingEntryForm.tsx` (21), `WeighingTab.tsx`, `PlateLookupPanel.tsx` (15) |
| Portal del cliente | `portal/servicios.$serviceId.tsx` (18), `portal-timeline.ts`, `portal-status.ts`, `PortalSidebar.tsx` |
| Portal del conductor | `CollectionRecordDialog.tsx`, `DriverDisposalBanner.tsx`, `WasteTypeCombobox.tsx`, `lib/driver-portal.ts` |
| Asistente y auditoría | `assistant.tsx` (27), `lib/audit-log.ts` (25) |
| Correos | `nodemailer-mail.adapter.ts` ("Registramos la recolección…", "Residuos:"), `mail-subject.ts` ("Recolección realizada") |

## 4. Lo que no es estándar

### Organización del código (API)

| Carpeta | Líneas | Qué mezcla |
|---|---|---|
| `bioger-360/` | 21.545 | Pedidos (`waste-requests`, 10.330), portal del cliente, clientes, tarifas, tratamientos, Siesa, propuestas de entrega (patio) |
| `route-scheduling/` | 21.917 | Rutas, programación, flota, portal del conductor (TMS) + báscula y pesajes (`disposal-trips`, 5.204) y `weighing-settings` (patio) |
| `parameters/` | 3.241 | Parámetros + `waste-types` (que son productos), `disposal-sites` (que son lugares), `scales` (patio), `axle-configurations` (flota) |

Archivos gigantes:

| Archivo | Líneas | Problema |
|---|---|---|
| `waste-requests.service.ts` | 3.915 | Pedido, cartera, cotización, contrato, programación, revalidación y 13 decisiones de "¿tiene `WASTE`?" en un solo servicio |
| `driver-portal.service.ts` | 1.750 | Portal del conductor con recolección de residuos incluida |
| `disposal-trips.service.ts` | 1.652 | Báscula con reglas de residuos dentro |
| `nodemailer-mail.adapter.ts` | 1.139 | Todos los correos, con textos de residuos fijos |

### Vocabulario

| Nombre viejo | API | Web | Shared | Nombre estándar |
|---|---|---|---|---|
| `wasteRequest` | 1.701 | 1.496 | 191 | `order` |
| `wasteType` | 1.165 | 1.000 | 141 | `itemType` (producto) |
| `scheduledService` | 749 | 168 | 124 | `tripStop` |
| `tarifa*` | 728 | 418 | 81 | `tariff` |
| `fixedRoute` | 506 | 224 | 59 | `routeTemplate` |
| `cartera` | 410 | 249 | 25 | `creditCheck` |
| `disposalTrip` | 360 | 66 | 36 | `weighing` |
| `disposalSite` | 342 | 272 | 44 | `location` (`FACILITY`) |
| `deliveryWindow` | 224 | 80 | 68 | `receivingWindow` |
| `deliveryProposal` | 182 | 165 | 60 | `scheduleProposal` |
| `tratamiento` | 173 | 127 | 11 | `wasteTreatment` (de residuos, está bien que exista) |
| `transportationCompany` | 92 | 70 | 53 | `carrier` |
| `generador` | 59 | 52 | 5 | `party` (`GENERATOR`) |
| `configuracionEjes`/`numeroEjes`… | 55 | 32 | 13 | `axleConfiguration`, `axleCount`… |

Vocabulario nuevo en uso: API ~1.070 (`order` 442, `weighing` 301), web ~660 (casi todo `weighing`; `tripStop`, `routeTemplate`, `carrier`, `itemType`: **0**), shared ~90.
Los tipos compartidos siguen con nombre viejo: `WasteRequest`, `ScheduledService`, `DisposalTrip`, `FixedRoute`, `TransportationCompany`…

### Puertos del TMS con nombre de residuos
`CLIENT_WASTE_TYPES_PORT`, `SERVICE_WASTE_DETAIL_PORT`, `WASTE_TREATMENT_CATALOG_PORT` y `CLIENT_FINAL_DESTINATION_PORT` (devuelve celdas de disposición). La separación funciona, pero el núcleo de transporte "sabe" de residuos. En un TMS genérico serían puertos de productos y destinos.

### API pública
- Rutas: `waste-requests`, `scheduled-services`, `fixed-routes`, `route-schedule`, `disposal-sites`, `waste-types`, `tarifas-residuo`, `tarifas-vehiculo`, `transportation-companies`, `delivery-proposals`, `clients/:id/tarifas-residuo`. Están en uso por la web y el portal; la decisión vigente es no cambiar la API.
- Recursos de permisos: `wasteRequest`, `scheduledService`, `fixedRoute`, `wasteType`, `disposalSite`, `transportationCompany`, `deliveryProposal`. Cambiarlos toca los roles guardados en la base (`organization_role`, `role_permission_overrides`).

### Bioger fijo en el código

| Dónde | Qué |
|---|---|
| Vehículos, conductores, IA (API, 5 lugares) y web (4) | Filtro de dueño de flota `owner === 'bioger'` (= flota propia) |
| `waste-requests.service.ts:2695` | "Solo se pueden programar vehículos activos de Bioger." |
| `ticket-layout.config.ts` | Razón social, parque y dirección de BIOGER en el tiquete PDF |
| Portal del cliente (13 textos) | "Bioger revisará…", "Bioger no aprobó…", "Esperando aprobación de Bioger" |
| `WasteDetailStep.tsx` | "Parque Ambiental Bioger", "Requiere que BIOGER transporte el residuo" |
| `i18n-errors.ts` | "Comunícate con Bioger" |
| `route-schedule.service.ts` | Variable `biogerClientIds` (solo nombre) |

### POM y YMS
- No hay módulos de pedidos ni de patio: solicitudes está en `TMS_CORE` desde S6.
- El patio está repartido en `bioger-360/delivery-proposals`, `route-scheduling/disposal-trips`, `route-scheduling/weighing-settings` y `parameters/scales`. Solo `WEIGHING` lo agrupa en parte.
- En la web solo `features/scheduling` sigue el patrón por funcionalidad. Las otras 56 rutas son planas, y el asistente de solicitudes se llama `waste-request-wizard`.

## 5. Qué tan lejos está cada cosa

| Tema | Esfuerzo | Riesgo para BIOGER | Notas |
|---|---|---|---|
| Prueba de aislamiento (C0) | ✅ Hecha | Ninguno | `casos/41`; correrla en cada fase |
| Quitar Bioger fijo (C1) | ✅ Hecho | Bajo | TRASPASO item 50 |
| Configuración por empresa (C2) | ✅ Hecho | Bajo | TRASPASO item 52 |
| Textos genéricos | Medio | Bajo | Extender `businessTerms` a portal, conductor, báscula, correos |
| Campos Prisma con nombre viejo | Medio | Medio | Renombre mecánico en Prisma y en su uso; la API no cambia |
| Enums | Medio | Medio | Requiere decisión (E2 contra "no renombrar estados") |
| Mover carpetas (C5, C6) | Alto | Bajo si es solo traslado | Partir `waste-requests.service.ts` es lo más delicado |
| Vocabulario en todo el código | Muy alto | Medio | ~13.300 usos; conviene hacerlo junto con el traslado, carpeta por carpeta |
| Rutas y permisos de la API | Alto | Alto | Toca roles guardados y clientes de la API; con alias |
