# Solicitudes estándar · diseño

Estado: **aprobado** por el dueño el 2026-12-03. S1 a S6 hechos (2026-12-03).

Objetivo: que la solicitud sirva a cualquier empresa, ordenando **lo que ya existe**. Del modelo *Purchase Order Management* (POM) se toma solo la forma de separar los datos. No se agregan procesos nuevos.

## 1. Alcance

| Entra | No entra |
|---|---|
| Repartir las 68 columnas de `orders` en tablas por tema | Cotizaciones con versiones |
| Cambiar listas y JSON por tablas con llave | Cargos adicionales (peajes, standby) |
| Que la solicitud no exija el módulo `WASTE` | N.º de orden del cliente, moneda y tipo de solicitud |
| Tarifas por producto sin tratamiento obligatorio | Contrato marco para varias solicitudes |
| Lugar de entrega (ver §4) | Cambios a órdenes aprobadas, bloqueos genéricos, inventario |

Los estados no cambian aquí: van en [flujos-de-estado.md](flujos-de-estado.md). El alquiler de maquinaria va aparte.

## 2. Reparto de las columnas de `orders`

Base de pruebas, 2026-12-03: 119 solicitudes, todas de BIOGER.

| Tabla | Columnas que recibe | Cantidad |
|---|---|---|
| `orders` (se queda) | Empresa, folio, canal, estado y su motivo, cliente, datos del solicitante, responsable, observaciones, forma de pago, requiere transporte, kg pedidos y cumplidos, avisos de avance, pendiente de programación, fechas de registro | 31 |
| `order_stops` (nueva) | `pickup_address`, `pickup_department`, `pickup_city`, `pickup_lat`, `pickup_lng`, `pickup_location_id`, `pickup_start_date`, `pickup_weekdays`, `pickup_frequency_id` | 9 |
| `order_transports` (nueva) | `vehicle_type_id`, `axle_configuration_id`, `manual_trips`, `trips_count`, `transport_tariff_id`, `vehicle_tariff_value`, `list_vehicle_tariff_value`, `transport_value` | 8 |
| `order_quotes` (nueva) | `quoted_value`, `quote_vat_rate`, `quote_vat_value`, `quote_observations`, `quote_responded_at` | 5 |
| `order_contracts` (nueva) | `legal_representative` (3 columnas), `contract_start_date`, `contract_end_date`, `contract_duration_months`, `contract_vehicles` | 7 |
| `order_credit_checks` (nueva) | `cartera_has_overdue`, `cartera_check_failed`, `cartera_checked_at`, `cartera_overdue_approved`, `credit_study_authorized` | 5 |
| `order_client_deliveries` (nueva) | `delivery_date`, `delivery_principal_vehicle_id`, `delivery_vehicle_ids` | 3 |
| **Total** | | **68** |

**Regla:** si la empresa no usa un paso, no existe la fila. Es el mismo patrón de `order_wastes`.

No cambian: `order_lines`, `order_line_wastes`, `order_wastes`, `order_waste_generators`, `order_documents`, `order_drafts`, `order_status_changes`.

## 3. Tablas nuevas

Todas con `created_at` y `updated_at` en `timestamptz(3)`. Llave a `orders` con `ON DELETE CASCADE`, como las demás tablas hijas. Toda llave foránea lleva índice.

### `order_stops` (varias por solicitud)

| Columna | Tipo | Regla |
|---|---|---|
| `id` | uuid | `uuidv7()` |
| `order_id` | uuid | Llave a `orders` |
| `position` | int | Única por solicitud, desde 1 |
| `kind` | `TripStopKind` | `PICKUP` o `DELIVERY` |
| `location_id` | uuid, opcional | Llave a `locations`, `SET NULL` |
| `address`, `department`, `city` | text, opcionales | Copia de lo que se pidió |
| `lat`, `lng` | double precision | Las dos o ninguna; si llega una sola, se guardan vacías |
| `start_date` | date, opcional | |
| `weekdays` | text[] | Igual que hoy |
| `frequency_id` | uuid, opcional | Llave a `parameters`. Hoy sin datos |

El trigger `orders_pickup_location`, que enlaza la dirección con `locations`, pasa a esta tabla. Como necesita el cliente de la solicitud, también reacciona si ese cliente cambia. Solo actúa en paradas `PICKUP`: la entrega puede ser en un lugar que no es del cliente y se define en S6.

### Tablas de una fila por solicitud (llave primaria `order_id`)

| Tabla | Columnas | Detalle |
|---|---|---|
| `order_transports` | Las 8 de §2, mismos tipos | Conserva el control de que la tarifa sea por tipo de vehículo |
| `order_quotes` | `value`, `vat_rate`, `vat_value`, `observations`, `responded_at` | Una por solicitud, como hoy |
| `order_contracts` | `legal_representative`, `legal_representative_document`, `legal_representative_document_place`, `start_date`, `end_date`, `duration_months` | Puede existir sin cotización: hay 1 caso. También con representante y sin fechas: hay 8 |
| `order_credit_checks` | `has_overdue`, `check_failed`, `checked_at`, `overdue_approved`, `study_authorized` | Solo cartera |
| `order_client_deliveries` | `delivery_date` | Cuando el cliente lleva la carga |

### Listas que pasan a filas

| Tabla | Reemplaza | Columnas |
|---|---|---|
| `order_client_delivery_vehicles` | `delivery_vehicle_ids` y `delivery_principal_vehicle_id` | `order_id`, `vehicle_id` (llave a `vehicles`), `position`, `is_principal` (máximo uno por solicitud). Un principal fuera de los elegidos queda sin posición |
| `order_contract_vehicles` | JSON `contract_vehicles` | `id`, `order_id`, `position`, `plate`, `vehicle_type`, `driver`, `driver_document`, `arl` |

Los vehículos del contrato quedan como texto: son copia de lo firmado y pueden no existir en la flota. Los ids de `delivery_vehicle_ids` existen todos en `vehicles` (0 huérfanos).

## 4. Lo único que agrega datos: la entrega

Hoy el destino de BIOGER sale de la celda (`order_line_wastes.disposal_site_id`). Una empresa de carga no tiene celda, así que sin una parada `DELIVERY` no hay dónde guardar el destino.

- **BIOGER:** solo paradas `PICKUP`. Su destino sigue siendo la celda.
- **Sin `WASTE` y con transporte:** al menos una `PICKUP` y una `DELIVERY`.

## 5. Desatar de residuos

1. El recurso `wasteRequest` pasa de `WASTE` a `TMS_CORE`, y los controladores de solicitudes dejan de exigir `WASTE`.
2. Tratamiento, celda, generadores, NUAP y servicio público se piden solo con `WASTE`.
3. La tarifa por producto exige tratamiento solo con `WASTE`.
4. "Residuo" se muestra como "producto" en rutas, programación y tarifas cuando no hay `WASTE`.

Propuestas de entrega, generadores, informes y tratamientos siguen en `WASTE`.

**Límite conocido:** la cotización y el contrato usan plantillas de BIOGER, y el flujo de estados sigue siendo el actual. Una empresa de carga podrá crear solicitudes, pero para recorrer el flujo completo hacen falta plantillas propias o pasos opcionales. Es una decisión posterior.

## 6. Orden de trabajo

Cada paso es una migración y un commit, con revisión antes del siguiente.

| Paso | Contenido | Filas esperadas en la base de pruebas |
|---|---|---|
| S1 ✅ | `order_stops` | 114 recogidas |
| S2 ✅ | `order_transports` | Las que tengan algún dato de transporte |
| S3 ✅ | `order_quotes`, `order_contracts`, `order_contract_vehicles` | 41 cotizaciones; contratos: los que tengan algún dato |
| S4 ✅ | `order_credit_checks` | Las que tengan algún dato de cartera |
| S5 ✅ | `order_client_deliveries` y sus vehículos | 5 |
| S6 ✅ | Desatar de residuos (§5) y entrega (§4) | Sin mover datos |

En S1 a S5:
- La API y las pantallas no cambian. El repositorio arma la misma respuesta desde las tablas nuevas.
- Los datos se copian y se cuadran en la misma migración. Si no cuadran, se detiene y no borra nada.
- Las columnas viejas se borran al final de esa migración.
- Se comparan fotos de la API antes y después, y corre la suite completa en una base limpia.

## 7. Riesgos

| Riesgo | Cómo se controla |
|---|---|
| `orders` se consulta directamente desde varios módulos (portal, programación, Siesa, propuestas) | TypeScript marca las columnas que faltan; el SQL escrito a mano se revisa aparte |
| La lista y el detalle leen más tablas | Se mide el tiempo antes y después de S1 |
| Borrar columnas no se deshace solo | Respaldo antes de cada paso |

## 8. Decisiones

| # | Pregunta | Aprobado |
|---|---|---|
| S-A | ¿Se aprueba el reparto de §2? | Sí |
| S-B | ¿Entra la parada de entrega (§4)? | Sí: sin ella la carga no tiene destino |
| S-C | ¿`pickup_frequency_id`, sin datos en la base de pruebas, se conserva? | Sí: el formulario y la programación aún la usan |
