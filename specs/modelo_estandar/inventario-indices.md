# Inventario de índices parciales y CHECK (F1.4)

Reglas de la base que Prisma no deduce de las relaciones y que se pueden perder al renombrar, partir o juntar tablas.
Medido el 2026-11-29 sobre la base de pruebas (129 migraciones aplicadas), contrastado con las migraciones y con `schema.prisma`.
Los nombres de destino siguen [mapa-tablas.md](mapa-tablas.md), y las columnas pasan a inglés en el mismo paso (M4).

## Resumen

| Qué | Cuántos | Dónde se declara |
|---|---|---|
| Índices únicos parciales | 21 | `schema.prisma`, con `previewFeatures = ["partialIndexes"]`. Prisma los recrea si están en el schema |
| Índices de búsqueda por expresión (GIN) | 2 | Solo en la migración `20260929130000_parameter_search_indexes` |
| CHECK | 3 | Solo en migraciones. Prisma no los conoce |
| CHECK perdido | 1 | Se creó en una migración y otra lo borró sin querer (H10) |
| Objetos de apoyo | `f_unaccent`, extensiones `pg_trgm` y `unaccent` | Migración `20260929130000_parameter_search_indexes` |

El plan decía 29. La diferencia sale de contar sentencias de las migraciones: 4 índices se borraron y se volvieron a crear (`vehicle_assigned`, `drivers`, `delivery_proposals_pending_request_key`, `tratamientos`), 1 era de `tipo_vehiculo`, tabla que ya no existe, y el CHECK de documentos se perdió.

**Por qué importan:** el código no nombra ningún índice. Captura el error genérico de duplicado (`P2002`) y lo convierte en una regla del negocio. Si un índice se pierde, la base deja de impedir el duplicado y la API no avisa: por ejemplo, dos viajes abiertos del mismo vehículo en báscula o dos propuestas pendientes para el mismo servicio. Por eso cada migración de dominio tiene que recrearlos, y el control G7 los cuenta antes y después.

## 1. Índices únicos parciales

Todos excluyen los registros borrados (`deleted_at IS NULL`) salvo los que dicen otra cosa.

| Tabla hoy | Índice | Columnas | Regla del negocio | Destino | Dominio | Cómo queda |
|---|---|---|---|---|---|---|
| `clients` | `clients_organization_id_document_number_key` | org + `document_number` | Un NIT por empresa | `clients` | D2 | Igual |
| `clients` | `clients_organization_id_email_key` | org + `email` | Un correo de portal por empresa | `clients` | D2 | Igual |
| `tipo_residuo` | `tipo_residuo_organization_id_code_key` | org + `code` | Código de residuo único | `item_types` | D2 | Igual, con el nombre de la tabla nueva |
| `tratamientos` | `tratamientos_organization_id_code_key` | org + `code` | Código de tratamiento único | `waste_treatments` | D2 | Igual |
| `forms` | `forms_organization_id_code_key` | org + `code` | Código de formulario único | `forms` | — | No cambia |
| `transportation_companies` | `transportation_companies_org_id_type_doc_number_doc_key` | org + `type_document` + `number_document` | Una transportadora por documento | `carriers` | D3 | Columnas `document_type`, `document_number` |
| `drivers` | `drivers_organization_id_type_document_number_document_key` | org + tipo + número, **solo si `client_id IS NULL`** | Un conductor propio por documento | `drivers` | D3 | Igual, columnas renombradas |
| `drivers` | `drivers_organization_id_client_id_document_key` | org + `client_id` + tipo + número | Un conductor por documento dentro de la flota de cada cliente | `drivers` | D3 | Igual, columnas renombradas |
| `vehicles` | `vehicles_organization_id_plate_key` | org + `plate` | Una placa por empresa | `vehicles` | D3 | No cambia |
| `vehicle_assigned` | `vehicle_assigned_driver_id_vehicle_id_key` | `driver_id` + `vehicle_id` | Una asignación vigente por pareja | `vehicle_assignments` | D3 | Igual |
| `configuracion_ejes` | `configuracion_ejes_vehicle_type_id_designacion_key` | `vehicle_type_id` + `designacion` | Una designación por tipo de vehículo | `axle_configurations` | D3 | Columna `designation` |
| `waste_request_delivery_proposals` | `delivery_proposals_pending_request_key` | `waste_request_id`, si está `PENDIENTE`, es `ENTREGA_SOLICITUD` y no reemplaza servicio ni ventana | Una sola propuesta pendiente de entrega por solicitud | `schedule_proposals` | D5 | `order_id`; los valores pasan a `PENDING` y `ORDER_DELIVERY` (E2), y las columnas a `replaces_trip_stop_id` y `replaces_receiving_window_id` |
| `waste_request_delivery_proposals` | `delivery_proposals_pending_service_key` | `replaces_scheduled_service_id`, si está `PENDIENTE` | Una propuesta pendiente por servicio | `schedule_proposals` | D5 | `replaces_trip_stop_id`, `PENDING` |
| `waste_request_delivery_proposals` | `delivery_proposals_pending_route_key` | `replaces_fixed_route_id`, si está `PENDIENTE` | Una propuesta pendiente por ruta | `schedule_proposals` | D5 | `replaces_route_template_id`, `PENDING` |
| `waste_request_delivery_proposals` | `delivery_proposals_pending_window_key` | `replaces_delivery_window_id`, si está `PENDIENTE` | Una propuesta pendiente por ventana | `schedule_proposals` | D5 | `replaces_receiving_window_id`, `PENDING` |
| `disposal_trips` | `disposal_trips_open_vehicle_key` | org + `vehicle_id`, si el estado es `PENDIENTE_INGRESO` o `EN_PLANTA` | Un vehículo no puede tener dos viajes abiertos en báscula | `weighings` | D5 | Ver nota D5-a |
| `tariffs` | `tariffs_organization_id_name_key` | org + `name` | Nombre de tarifa único | `tariffs` | D6 | Ver nota D6-a |
| `tarifa_residuo` | `tarifa_residuo_organization_id_name_key` | org + `name` | Nombre de tarifa de residuo único | `tariffs` | D6 | Ver nota D6-a |
| `tarifa_residuo` | `tarifa_residuo_organization_id_waste_type_id_tratamiento_id_key` | org + residuo + tratamiento + unidad | Una tarifa por combinación | `tariffs` + `tariff_waste_dimensions` | D6 | Ver nota D6-b |
| `tarifa_vehiculo` | `tarifa_vehiculo_organization_id_name_key` | org + `name` | Nombre de tarifa de vehículo único | `tariffs` | D6 | Ver nota D6-a |
| `tarifa_vehiculo` | `tarifa_vehiculo_organization_id_vehicle_type_id_key` | org + `vehicle_type_id` | Una tarifa por tipo de vehículo | `tariffs` | D6 | Parcial con `basis = 'VEHICLE_TYPE'` |

## 2. Índices de búsqueda

| Tabla | Índice | Qué hace | Destino |
|---|---|---|---|
| `parameters` | `parameters_name_trgm_idx` | Búsqueda por nombre sin tildes ni mayúsculas (`f_unaccent(name)`, GIN trigramas) | `parameters`, no cambia |
| `parameters` | `parameters_code_trgm_idx` | Igual, por código | `parameters`, no cambia |

Dependen de `f_unaccent` y de las extensiones `pg_trgm` y `unaccent`. Si en algún dominio se agrega búsqueda sobre `item_types` o `locations`, se reutiliza la misma función.

## 3. CHECK

| Tabla hoy | CHECK | Regla | Destino | Dominio | Cómo queda |
|---|---|---|---|---|---|
| `client_delivery_windows` | `client_delivery_windows_dates_check` | `end_date >= start_date` | `receiving_windows` | D5 | Igual, con el nombre nuevo |
| `client_delivery_windows` | `client_delivery_windows_times_check` | `end_time > start_time` | `receiving_windows` | D5 | Igual |
| `cliente_tarifa_version` | `cliente_tarifa_version_tarifa_check` | Si es de residuo, solo `tarifa_residuo_id`; si es de vehículo, solo `tarifa_vehiculo_id` | `client_tariff_versions` | D6 | Ver nota D6-c |
| `waste_request_documents` | `waste_request_documents_parent_check` (**perdido**) | Exactamente uno de `waste_request_id` o `draft_id` | `order_documents` | D4 | Se vuelve a crear (H10) |

## 4. Notas por dominio

**D5-a · Viaje abierto en báscula.** Hoy la regla vive en `disposal_trips`, que tiene `vehicle_id` y `status`. En el modelo nuevo el vehículo está en `trips` y el estado del pesaje en `weighings`. Para conservar la regla con un índice, `weighings` guarda `organization_id`, `vehicle_id` y `status` (columnas duplicadas a propósito) y el índice queda `(organization_id, vehicle_id) WHERE status IN ('PENDING_ENTRY', 'IN_PLANT')`. La alternativa, un trigger que mire `trips`, es más frágil. Se recomienda la columna duplicada.

**D6-a · Nombre de tarifa al juntar 3 tablas.** Hoy el nombre es único dentro de cada tabla: una tarifa de residuo y una de vehículo pueden llamarse igual. Si el índice nuevo fuera solo `(organization_id, name)`, una creación que hoy funciona empezaría a fallar. Para no cambiar el comportamiento, el índice queda `(organization_id, basis, name) WHERE deleted_at IS NULL`. Medido hoy: no hay nombres repetidos entre las tres tablas, y `tariffs` está vacía.

**D6-b · Tarifa por residuo, tratamiento y unidad.** El tratamiento pasa a `tariff_waste_dimensions` y un índice no puede abarcar dos tablas. Hay dos opciones: dejar `treatment_id` también en `tariffs` (rompe la regla de que el núcleo no nombra residuos), o validar la regla en el servicio dentro de una transacción con bloqueo. Hay que decidirlo en D6. Propuesta: `tariff_waste_dimensions` guarda copia de `organization_id`, `item_type_id`, `unit_id` y `deleted_at`, y el índice va sobre esa tabla. La extensión cuida su propia regla y el núcleo queda limpio.

**D6-c · Versiones de tarifa del cliente.** Al juntar `tarifa_residuo` y `tarifa_vehiculo` en `tariffs`, las dos llaves de `cliente_tarifa_version` se vuelven una sola (`tariff_id`, obligatoria). El CHECK deja de hacer falta y se reemplaza por `NOT NULL`. La columna `tipo` sobra, porque `tariffs.basis` ya dice de qué tipo es.

**D2 · H8.** ✅ `clients_document_key` (único en `document`, en toda la base) se reemplazó en F2.4 por `clients_organization_id_document_key` (único por empresa).

**D3.** ✅ `transportation_companies_org_id_type_doc_number_doc_key` → `carriers_organization_id_document_key` y `vehicle_assigned_driver_id_vehicle_id_key` → `vehicle_assignments_driver_id_vehicle_id_key` (mismas columnas). Nuevos: `vehicles_organization_id_internal_code_key` (único parcial, no borrados con código), CHECK `vehicles_identifier_check` y CHECK `resource_documents_owner_check`. G7 queda en 32 filas.

**D4 · H10.** ✅ CHECK `order_documents_parent_check` (pedido o borrador, exactamente uno), sobre `order_documents`. Los índices de las tablas de pedidos solo cambian de nombre con su tabla. G7 queda en 33 filas.

**D5.1.** Solo nombres: `delivery_proposals_pending_{request,route,service,window}_key` pasan a `schedule_proposals_pending_{order,route,service,window}_key` (la condición de `_order_key` y `_window_key` usa `replaces_receiving_window_id`), y los CHECK `client_delivery_windows_{dates,times}_check` pasan a `receiving_windows_{dates,times}_check`. G7 sigue en 33 filas.

**D5.2.** ✅ Nuevos: índice único parcial `trips_single_day_key` (`vehicle_id`, `start_date`) donde `end_date IS NULL` (un viaje de un día por vehículo y fecha; lo usa el `ON CONFLICT` del trigger que asigna viajes), CHECK `trips_dates_check` (`end_date` no antes de `start_date`) y CHECK `trip_stops_trip_check` (toda parada tiene viaje; es CHECK y no `NOT NULL` para que Prisma deje crear paradas sin `tripId`, que pone el trigger). `schedule_proposals_pending_service_key` pasa a `schedule_proposals_pending_stop_key` sobre `replaces_trip_stop_id`. G7 queda en 36 filas.

**D5.3.** ✅ Nuevo CHECK `weighings_trip_check` (todo pesaje tiene viaje; CHECK y no `NOT NULL` por la misma razón que en paradas). `disposal_trips_open_vehicle_key` pasa a `weighings_open_vehicle_key` (un solo pesaje abierto por vehículo). G7 queda en 37 filas (`out/indices-d5.txt`).

**D5.4a a D5.4c.** Solo nombres de índices y llaves; G7 sigue en 37.

**D5.5a.** ✅ Nuevos CHECK `vehicle_departures_trip_check` y `route_template_runs_trip_check` (toda salida e inicio de ruta tiene viaje). `route_departures_fixed_route_id_service_date_key` pasa a `route_template_runs_route_template_id_service_date_key`. G7 queda en 39 filas (`out/indices-d5.txt`).

**D5.5b a D5.4d-2.** Sin cambios en G7 (39).

**D6.1.** Se borra `tariffs_organization_id_name_key` junto con la tabla vieja `tariffs` (vacía). G7 queda en 38 filas (`out/indices-d6.txt`). La tabla única `tariffs` de D6.2 traerá sus propias reglas.

**D6.2a.** ✅ Nuevos: CHECK `tariffs_basis_check` (cada `basis` exige sus columnas), índices únicos parciales `tariffs_org_basis_name_key` (nombre único por empresa y `basis`, sin borradas) y `tariffs_org_vehicle_type_key` (una tarifa por tipo de vehículo, sin borradas). G7 queda en 41 filas (`out/indices-d6.txt`).

**D6.2b.** Se borran con sus tablas `tarifa_residuo_organization_id_name_key`, `tarifa_residuo_organization_id_waste_type_id_tratamiento_id_key`, `tarifa_vehiculo_organization_id_name_key` y `tarifa_vehiculo_organization_id_vehicle_type_id_key`. Sus reglas siguen en `tariffs_org_basis_name_key`, `tariffs_org_vehicle_type_key` y, para ítem + tratamiento + unidad, en el trigger diferido `tariffs_assert_unique_item_unit` (G7 no lista triggers). G7 queda en 37 filas (`out/indices-d6.txt`).

**D6.3a.** El único nuevo, `client_tariffs_client_id_tariff_id_key`, es completo (no parcial), así que G7 sigue en 37 filas (`out/indices-d63a.txt` igual a `out/indices-d6.txt`). La regla "cliente y tarifa de la misma empresa" es el trigger `client_tariffs_assert_org`.
**D6.3b.** Se borran con sus tablas `cliente_tarifa_residuo_client_id_tarifa_residuo_id_key` y `cliente_tarifa_vehiculo_client_id_tarifa_vehiculo_id_key` (completos, no estaban en G7); su regla sigue en `client_tariffs_client_id_tariff_id_key`. Nuevo trigger `client_tariffs_assert_basis` en el historial. G7 sigue en 37 filas (`out/indices-d63b.txt`).

**D6.4.** Se borra con su tabla el CHECK `cliente_tarifa_version_tarifa_check`: con una sola columna `tariff_id` obligatoria ya no hace falta. Nuevo trigger `client_tariff_versions_assert_assignment`. G7 queda en 36 filas (`out/indices-d64.txt`, la nueva referencia).

## 5. Hallazgos

**H10 · CHECK perdido en documentos de solicitud.** La migración `20260806120000_cu01_waste_request_fixes` creó `waste_request_documents_parent_check` (exactamente un padre: solicitud o borrador). La migración `20260922190243_convert_ids_to_uuidv7_and_restrict_cascades` borró y volvió a crear las columnas `waste_request_id` y `draft_id`, y con ellas se fue el CHECK, sin aviso. Hoy los 169 documentos lo cumplen, así que no hay datos dañados. Se vuelve a crear en D4 sobre `order_documents`; no se arregla antes, para no cambiar la base fuera de un dominio.

**Lección para las migraciones de este plan:** toda migración que borre y vuelva a crear una columna pierde los índices y CHECK que la usan. Por eso las de renombre se escriben con `RENAME`, nunca con `DROP` + `ADD`, y el control G7 compara la lista de índices y CHECK antes y después de cada dominio.

## 6. Control G7

Consulta para comparar antes y después de cada dominio (se agrega a `scripts/modelo-estandar/indices-check.sql`):

```sql
SELECT 'index' AS kind, t.relname AS table_name, i.relname AS name, pg_get_indexdef(ix.indexrelid) AS definition
FROM pg_index ix
JOIN pg_class i ON i.oid = ix.indexrelid
JOIN pg_class t ON t.oid = ix.indrelid
WHERE t.relnamespace = 'public'::regnamespace
  AND (ix.indpred IS NOT NULL OR ix.indexprs IS NOT NULL)
UNION ALL
SELECT 'check', conrelid::regclass::text, conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE contype = 'c' AND connamespace = 'public'::regnamespace
ORDER BY 1, 2, 3;
```

Línea base del 2026-11-29: 23 índices y 3 CHECK. Al cerrar D2 (2026-11-29): 23 índices y 6 CHECK (`out/indices-d2.txt`). Cambian de nombre con su tabla `item_types_organization_id_code_key` y `waste_treatments_organization_id_code_key`, y se agregan `locations_client_site_check`, `location_time_windows_weekday_check` y `location_time_windows_times_check`. Al cerrar cada dominio el número puede cambiar solo por lo que dicen las notas de arriba, y cada diferencia se explica en `plan.md`.
