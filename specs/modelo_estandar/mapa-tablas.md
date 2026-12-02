# Mapa de tablas · de hoy al modelo estándar

Para cada una de las 85 tablas actuales: a qué tabla va, en qué capa queda y qué tipo de cambio necesita.
Aplica las decisiones E1 a E4 de [convenciones-bd.md](convenciones-bd.md): tablas en plural, enums en inglés con traducción en la API, `timestamptz`, `organization_id` uuid con llave foránea.
Los nombres de tabla de este documento reemplazan a los del [plan](plan.md) y del modelo ER v4, que estaban en singular.

Estado al 2026-11-27, medido sobre la base de pruebas.

## Cómo leerlo

**Capas**

| Capa | Qué es | Quién la usa |
|---|---|---|
| **Plataforma** | Usuarios, sesiones, roles, auditoría, formularios | Todas las empresas, siempre |
| **Núcleo TMS** | Clientes, lugares, recursos, pedidos, viajes, tarifas. Ningún nombre de residuos | Toda empresa con el módulo `TMS_CORE` |
| **Extensión residuos** | Perfiles RESPEL, tratamientos, generadores, trazabilidad. Tablas 1:1 o 1:N colgadas del núcleo | Solo la empresa con el módulo `WASTE` (Bioger) |

**Tipos de cambio**, de menor a mayor riesgo

| Tipo | Qué pasa | Riesgo |
|---|---|---|
| Igual | No cambia | — |
| Renombrar | `ALTER TABLE … RENAME`. Mismas filas, mismos ids, las llaves foráneas se mueven solas | Bajo |
| Partir | La tabla se queda en el núcleo y sus columnas de residuos pasan a una tabla de extensión 1:1 | Medio |
| Juntar | Varias tablas se copian en una nueva, conservando los ids | Alto |
| Nueva | Tabla que no existe hoy | Bajo (nace vacía o con datos derivados) |
| Borrar | Se elimina en la contracción, cuando nada la usa | Bajo |

## 1. Plataforma

| Hoy | Queda | Cambio | Nota |
|---|---|---|---|
| `users`, `session`, `account`, `verification`, `two_factor` | igual | Igual | Nombres fijos de better-auth |
| `organization`, `member`, `invitation`, `organization_role` | igual | Igual | Nombres fijos de better-auth |
| `user_preferences` | igual | Igual | Faltan 4 columnas en snake_case |
| `role_permission_overrides` | igual | Igual | |
| `audit_logs`, `email_logs` | igual | Igual | |
| `system_settings` | igual | Igual | ✅ Las columnas `siesa_last_sync_*` se borraron el 2026-12-02 (contracción de D1) |
| `forms`, `form_versions`, `form_fields`, `form_submissions` | igual | Igual | |
| `client_portal_accounts`, `client_portal_notifications` | igual | Igual | Módulo `CUSTOMER_PORTAL` |

## 2. Empresa y configuración (D1)

| Hoy | Queda | Capa | Cambio | Nota |
|---|---|---|---|---|
| `organization_module` | `organization_modules` | Plataforma | Renombrar | Creada en D1 en singular; E1 la pasa a plural |
| `organization_integration` | `organization_integrations` | Plataforma | Renombrar | Igual |
| `sequence_counter` | `sequence_counters` | Plataforma | Renombrar | Igual |
| `folio_counters`, `scheduled_service_counters`, `disposal_trip_ticket_counters`, `delivery_proposal_counters`, `scheduled_service_discharge_counters` | — | — | Borrar | ✅ Borradas el 2026-12-02 (contracción de D1); ya las reemplazaba `sequence_counters` (F1.3) |
| `parameter_types`, `parameter_type_attributes`, `parameters` | igual | Núcleo | Igual | Catálogos que define cada empresa |
| `areas` | igual | Núcleo | Igual | |
| `zones` | igual | Núcleo | Igual | |

## 3. Maestros (D2)

| Hoy | Queda | Capa | Cambio | Nota |
|---|---|---|---|---|
| `clients` | `clients` | Núcleo | Partir | Las columnas de residuos (`is_hospital`, `is_ship`, `domiciliary`, `environmental_authority_num`, `is_route_sheet`, `validation_type`) pasan a `client_waste_profiles`. `tolerance` se queda como `tolerance_pct`. Corrige H8: `document` único **por empresa** |
| — | `client_waste_profiles` | Residuos | Nueva (1:1) | Sale de `clients` |
| `tipo_residuo` | `item_types` | Núcleo | Renombrar + partir | Lo que se mueve: un residuo, un producto, un pallet |
| — | `item_type_waste_profiles` | Residuos | Nueva (1:1) | `codigo_respel`, `peligroso`, `ordinario` salen de `tipo_residuo` |
| `disposal_sites` | `locations` | Núcleo | Renombrar | `kind = FACILITY`. Las sedes del cliente y las direcciones de recolección se agregan como `CLIENT_SITE` (D5.5b: 36 sedes, con `city` y `department`, amarradas a pedidos y paradas de ruta fija por la base) |
| — | `location_time_windows` | Núcleo | Nueva | Sale de `disposal_sites.schedule` (texto) |
| `generadores` | `parties` | Núcleo | Renombrar | `role = GENERATOR`. Sirve también para remitente, destinatario y contacto |
| `cliente_generador` | `client_parties` | Núcleo | Renombrar | Hoy un generador puede ser de varios clientes (15 filas), así que va en tabla intermedia y no como `parties.client_id` |
| `tratamientos` | `waste_treatments` | Residuos | Renombrar | |
| `tratamiento_tipo_residuo` | `waste_treatment_rules` | Residuos | Renombrar | Residuo + tratamiento + celda |

## 4. Recursos (D3)

| Hoy | Queda | Capa | Cambio | Nota |
|---|---|---|---|---|
| `transportation_companies` | `carriers` | Núcleo | Renombrar | Más `is_own_fleet` |
| `transportation_company_phones`, `transportation_company_emails` | `carrier_phones`, `carrier_emails` | Núcleo | Renombrar | |
| `drivers` | `drivers` | Núcleo | Igual (el modelo `Drivers` pasa a `Driver`) | |
| `driver_crew_members` | `crew_members` | Núcleo | Renombrar | Es el listado de auxiliares, no la tripulación de un viaje |
| `vehicles` | `vehicles` | Núcleo | Igual + columnas | Más `capacity_kg` y `capacity_m3` numéricas. `documents` (JSON) pasa a `resource_documents` |
| — | `resource_documents` | Núcleo | Nueva | Documentos de vehículo, conductor o transportadora, con un CHECK que exige exactamente un dueño |
| `vehicle_technical_sheets` | igual | Núcleo | Igual | |
| `vehicle_assigned` | `vehicle_assignments` | Núcleo | Renombrar | |
| `configuracion_ejes` | `axle_configurations` | Núcleo | Renombrar | ✅ 2026-12-02: no se había hecho en D3 |
| `scales` | `scales` | Núcleo | Igual + columna | Más `location_id` |

## 5. Demanda (D4)

| Hoy | Queda | Capa | Cambio | Nota |
|---|---|---|---|---|
| `waste_requests` | `orders` | Núcleo | Renombrar + partir | `nuap_code`, `is_public_utility` y `contract_type` pasan a `order_wastes`. Los estados se conservan por ahora (P3) |
| — | `order_wastes` | Residuos | Nueva (1:1) | |
| `waste_request_items` | `order_lines` | Núcleo | Renombrar + partir | Tratamiento y celda pasan a `order_line_wastes` |
| — | `order_line_wastes` | Residuos | Nueva (1:1) | |
| `waste_request_documents` | `order_documents` | Núcleo | Renombrar | |
| `waste_request_generador` | `order_waste_generators` | Residuos | Renombrar | |
| `waste_request_drafts` | `order_drafts` | Núcleo | Renombrar | |
| `waste_request_notification_settings` | `order_notification_settings` | Núcleo | Renombrar | |
| — | `order_status_changes` | Núcleo | Nueva | Historial de estados. Arranca con el último cambio conocido de cada solicitud |

## 6. Planeación y ejecución (D5)

| Hoy | Queda | Capa | Cambio | Nota |
|---|---|---|---|---|
| `fixed_routes` | `route_templates` | Núcleo | Renombrar | |
| `fixed_route_stops` | `route_template_stops` | Núcleo | Renombrar | |
| `fixed_route_stop_waste_types` | `route_template_stop_lines` | Núcleo | Renombrar | |
| `fixed_route_crew_members` | `route_template_crew_members` | Núcleo | Renombrar | |
| `route_exclusions` | `route_exceptions` | Núcleo | Renombrar | |
| — | `trips` | Núcleo | Nueva | Jornada de un vehículo en una fecha. Una por vehículo + fecha que hoy aparece en servicios, báscula o salidas |
| `scheduled_services` | `trip_stops` | Núcleo | Renombrar + columnas | Paradas `PICKUP` o `DELIVERY`, **con el mismo id** (enlaces del portal, fotos) |
| `disposal_trips` | `weighings` | Núcleo | Renombrar | Mismos ids (los QR de tiquetes viejos siguen abriendo), colgados del viaje. **Cambio del 2026-11-30 (decisión del dueño):** no se crean paradas `UNLOAD` desde la báscula, ver `plan.md` D5.3 |
| `scheduled_service_waste_types`, `scheduled_service_discharges`, `disposal_trip_entries` | `trip_stop_lines` (+ `stop_collections`, `weighing_entries`) | Núcleo | Juntar, por fases | D5.4a: lo programado es `trip_stop_lines`. D5.4b: lo recolectado pasa a `stop_collections` y apunta a su línea (`trip_stop_line_id`, opcional: lo no programado queda sin línea, decisión del dueño). D5.4c: lo pesado pasa a `weighing_entries` y se amarra igual |
| — | `weighing_entry_wastes` (antes `trip_stop_line_wastes`) | Residuos | Nueva (1:1 con la entrada de báscula) | Generador, tratamiento, celda, manifiesto y tipo de origen. Cuelga de la entrada y no de la línea porque lo pesado sin programar no tiene línea (decisión del dueño, D5.4d) |
| `scheduled_service_results` | `trip_stop_results` | Núcleo | Renombrar | Se conserva como tabla: es renombrar, no juntar |
| `scheduled_service_result_photos` | `stop_evidences` | Núcleo | Renombrar | Fotos; queda espacio para firma y documentos |
| `scheduled_service_crew_members` | `trip_crew_members` | Núcleo | Renombrar | |
| `vehicle_departures`, `route_departures` | `vehicle_departures` + `route_template_runs` | Núcleo | Colgar del viaje (sin juntar) | 13 + 1 filas. D5.5a: no se juntan (un vehículo puede iniciar varias rutas fijas el mismo día, decisión del dueño); las dos llevan `trip_id` |
| — | `trip_positions` | Núcleo | Nueva, vacía | Creada en D5.5a. Para GPS o la app del conductor cuando exista |
| `client_delivery_windows` | `receiving_windows` | Núcleo | Renombrar | |
| `client_delivery_window_wastes` | `receiving_window_lines` | Núcleo | Renombrar | |
| `waste_request_delivery_proposals` | `schedule_proposals` | Núcleo | Renombrar | |
| `waste_request_delivery_proposal_trips` | `schedule_proposal_items` | Núcleo | Renombrar | |
| `waste_request_delivery_proposal_trip_wastes` | `schedule_proposal_item_lines` | Núcleo | Renombrar | |

## 7. Tarifas y cobros (D6)

| Hoy | Queda | Capa | Cambio | Nota |
|---|---|---|---|---|
| `tarifa_residuo`, `tarifa_vehiculo` (la `tariffs` vieja y vacía se borró en D6.1) | `tariffs` | Núcleo | Juntar (✅ D6.2a y D6.2b: tabla única con `basis`, mismos ids) | `basis` dice cómo se cobra (por ítem, por tipo de vehículo, por viaje…) |
| — | `tariff_waste_dimensions` | Residuos | Nueva (1:1) | El tratamiento de `tarifa_residuo` |
| `cliente_tarifa_residuo`, `cliente_tarifa_vehiculo` (la `client_tariffs` vieja y vacía se borró en D6.1) | `client_tariffs` | Núcleo | Juntar (✅ D6.3a y D6.3b: tabla única, mismos ids; el historial apunta a ella) | Residuo o vehículo lo dice la `basis` de la tarifa |
| `cliente_tarifa_version` | `client_tariff_versions` | Núcleo | Renombrar (✅ D6.4: mismos ids, una sola `tariff_id` y una sola `client_tariff_id`) | El tratamiento queda como foto congelada |
| `cliente_tarifa_generacion` | `client_tariff_generations` | Núcleo | Renombrar (✅ D6.4: mismos ids) | Registro de cada cotización aceptada |
| `tarifa_migracion_pendiente` | — | — | Borrar | ✅ Borrada en D6.1 (vacía, nadie la leía) |
| `liquidations`, `liquidation_lines` (rama `feat/liquidacion-clientes`) | `settlements`, `charges` | Núcleo | Renombrar | Después de mezclar esa rama (F6.0) |
| — | `costs` | Núcleo | Nueva, vacía | Costos del viaje, para liquidar transportadores |

## 8. Resumen

| Cambio | Tablas de hoy |
|---|---|
| Igual, o igual con columnas nuevas | 29 |
| Renombrar | 34 |
| Partir (núcleo + extensión) | 4: `clients`, `tipo_residuo`, `waste_requests`, `waste_request_items` |
| Juntar | 12, en 5 destinos: `trip_stops` + `weighings`, `trip_stop_lines`, `vehicle_departures`, `tariffs`, `client_tariffs` |
| Borrar | 6: los 5 contadores viejos y `tarifa_migracion_pendiente` |
| **Total de hoy** | **85** |
| Nuevas | 13 (`weighings` incluida), de ellas 6 de la extensión de residuos |

**Lo que no rompe a Bioger:** cada fila conserva su id (G1), la API responde igual (G2) y las pruebas de dominio no se tocan (G3). Lo más delicado está en D5, que junta báscula, servicios y entradas. Por eso va de último, antes de cobros.

**Lo que gana otra empresa:** con `TMS_CORE` y sin `WASTE`, trabaja con clientes, lugares, ítems, vehículos, pedidos, viajes y tarifas. Nunca ve ni llena una tabla de residuos.

## 9. Decisiones (aprobadas por el dueño el 2026-11-29)

| # | Tema | Decisión |
|---|---|---|
| M1 | `driver_crew_members` | Pasa a `crew_members`, un listado de auxiliares de la empresa. No se junta con la tripulación de los viajes como decía el modelo ER: es un maestro, no un registro de viaje |
| M2 | `scheduled_service_results` | Se conserva como `trip_stop_results` (renombrar). No se vuelve columnas de `trip_stops` |
| M3 | Generadores de varios clientes | Tabla intermedia `client_parties` |
| M4 | Columnas de las tablas renombradas | Pasan a inglés y snake_case en el mismo paso (por ejemplo `codigo_respel` → `respel_code`), dentro de cada dominio. Responde P4 |
