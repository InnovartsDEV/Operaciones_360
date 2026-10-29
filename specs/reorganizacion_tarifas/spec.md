# Reorganización de tarifas

Depende de: [`residuos_tabla_propia`](../residuos_tabla_propia/spec.md) (debe estar implementada antes).

## Contexto

Hoy existe una sola tabla `tariffs` con `vehicle_type_id`, `waste_type_id` y `tratamiento_id`, los tres opcionales. Eso genera ambigüedad:

- Una tarifa puede ser de residuo, de vehículo, de ambos o de nada. Una tarifa sin residuo funciona como comodín de "todos los residuos" (`ClientWasteTypesAdapter`).
- No se sabe en qué unidad se cobra el residuo.
- El valor de la solicitud se calcula como `viajes × Σ tarifa por ítem`, que mezcla transporte y disposición en un mismo número.
- `client_tariffs` asocia cliente ↔ tarifa con valor negociado y vigencia, pero sobre esa tarifa ambigua.

## Objetivo

Separar las tarifas en dos tipos explícitos, cada uno con su propia asociación a cliente y valor negociable, para que sea claro qué se cobra y por qué.

## Modelo

### `tarifa_residuo`: cobro por disposición/tratamiento

| Campo | Notas |
|---|---|
| `id`, `organization_id`, `name` | `name` único por organización entre no eliminados |
| `waste_type_id` | **obligatorio**, FK → `tipo_residuo` |
| `tratamiento_id` | **obligatorio**, FK → `tratamientos` |
| `measurement_unit_id` | **obligatorio**, FK → `parameters` (`UNIDAD_MEDIDA`): unidad en la que se cobra |
| `value` | valor por unidad |
| `annual_increase_percent`, `status` (`ACTIVA`/`INACTIVA`/`VENCIDA`), `expires_at`, `value_updated_at` | igual que hoy |
| `deleted_at`, `created_at`, `updated_at` | |

- El par residuo + tratamiento debe existir en `tratamiento_tipo_residuo`. La celda de disposición se muestra derivada de ese par (solo lectura, como pide `Tarifas_celdas_de_disposicion.spec.md`).
- Unicidad `(organization_id, waste_type_id, tratamiento_id, measurement_unit_id)` entre no eliminados.

### `tarifa_vehiculo`: cobro por transporte

| Campo | Notas |
|---|---|
| `id`, `organization_id`, `name` | `name` único por organización entre no eliminados |
| `vehicle_type_id` | **obligatorio**, FK → `parameters` (`TIPO_VEHICULO`) |
| `value` | valor por viaje |
| `annual_increase_percent`, `status`, `expires_at`, `value_updated_at` | igual que hoy |
| `deleted_at`, `created_at`, `updated_at` | |

- Unicidad `(organization_id, vehicle_type_id)` entre no eliminados.

### `cliente_tarifa_residuo` y `cliente_tarifa_vehiculo`: asociación con valor negociado

Misma forma que hoy `client_tariffs`: `client_id`, `tarifa_*_id`, `negotiated_value` (nullable), `valid_from`, `valid_until`, timestamps. Unicidad `(client_id, tarifa_*_id)`. **No hay tabla de histórico**: el valor negociado se edita en sitio, como hoy.

## Reglas de negocio

1. **Valor efectivo** de una tarifa para un cliente: `negotiated_value` si la asociación está vigente (`valid_from ≤ hoy ≤ valid_until`, nulos abiertos) y no es nulo; si no, `value` de la tarifa. La tarifa debe estar `ACTIVA`, no vencida y no eliminada.
2. **Tarifas seleccionables por ítem de solicitud** (residuo + tratamiento): si el cliente tiene asociaciones vigentes en `cliente_tarifa_residuo` para ese par, se devuelven esas. Si no, se devuelven las tarifas de catálogo del par. Esto conserva el comportamiento actual de fallback a catálogo, que necesitan los clientes nuevos y el formulario público.
3. **Tarifa de vehículo seleccionable**: misma regla sobre `cliente_tarifa_vehiculo`, filtrada por el `vehicleTypeId` de la solicitud.
4. **Residuos permitidos de un cliente** (rutas fijas, servicios, pesaje, portal del conductor): son los residuos de sus `cliente_tarifa_residuo` vigentes con tarifa activa. Desaparece el comodín "tarifa sin residuo = todos".
5. **Cálculo de la solicitud**:
   - Por ítem: `cantidad convertida a la unidad de la tarifa (factor_conversion) × valor efectivo tarifa_residuo` = `line_value`.
   - Transporte (si `requiresTransport`): `viajes × valor efectivo tarifa_vehiculo` = `transport_value`. Los viajes se calculan como hoy (manuales o `ceil(cantidad total / capacidad_maxima)`).
   - `tariff_value` de la solicitud = `Σ line_value + transport_value`.
   - Si falta alguna tarifa, esa parte suma 0 y la solicitud se puede seguir cotizando manualmente (`quotedValue`), como hoy.
6. **Snapshots**: el ítem guarda `tarifa_residuo_id`, `tariff_value` (valor unitario efectivo) y `line_value`. La solicitud guarda `tarifa_vehiculo_id`, `vehicle_tariff_value` (valor por viaje efectivo) y `transport_value`. Los cambios posteriores de tarifa no alteran solicitudes existentes.
7. **Incremento anual**: sigue siendo un dato informativo, sin aplicación automática (igual que hoy).
8. **Permisos**: se mantiene el recurso `tariff` (`create`, `update`, `delete`, `toggleActive`, `assign`) para ambos tipos.

## Migración de datos existentes

- `tariffs` con `waste_type_id` y `tratamiento_id` → `tarifa_residuo` con **el mismo id**. La unidad es la `default_measurement_unit_id` del residuo; si el residuo no tiene unidad por defecto, la tarifa no se migra y se reporta.
- `tariffs` con `vehicle_type_id` y sin residuo/tratamiento → `tarifa_vehiculo` con el mismo id.
- `tariffs` con vehículo y también residuo/tratamiento → solo `tarifa_residuo`, y se reporta que se perdió el vehículo.
- Resto (sin residuo o sin tratamiento, comodines) → no se migra, se reporta.
- `client_tariffs` sigue a su tarifa migrada, hacia `cliente_tarifa_residuo` o `cliente_tarifa_vehiculo`.
- `waste_request_items.tariff_id` → `tarifa_residuo_id` si la tarifa migró; si no, `null`. Los `tariff_value` históricos se conservan intactos y `line_value` queda `null` en ítems viejos.
- El reporte de no migradas queda en la tabla `tarifa_migracion_pendiente` (id original, nombre, motivo) para revisión manual.
- Las tablas `tariffs` y `client_tariffs` se eliminan en una migración posterior, **solo después** de que el usuario valide el reporte.

## Frontend

- `/tariffs` con dos pestañas: **Residuo** y **Vehículo**, cada una con su tabla y su formulario (`TarifaResiduoForm.tsx`, `TarifaVehiculoForm.tsx`).
  - Residuo: selects de residuo → tratamiento (filtrado por residuo) → unidad (prellena la unidad por defecto del residuo), y la celda derivada en solo lectura.
  - Vehículo: select de tipo de vehículo.
- `ClientTariffsForm` (desde Clientes): dos secciones, tarifas de residuo y de vehículo, cada una con asignar/quitar y editar valor negociado y vigencia.
- Wizard y edición de solicitud: tarifa de residuo por ítem (filtrada por residuo + tratamiento) y tarifa de vehículo a nivel de transporte. El resumen muestra subtotal por ítem, transporte y total.
- Cotización y portal: desglose disposición vs transporte.

## Fuera de alcance

- Histórico de valores negociados.
- Aplicación automática del incremento anual.

## Criterios de aceptación

- Ninguna tarifa nueva puede quedar sin residuo + tratamiento + unidad (residuo) o sin tipo de vehículo (vehículo).
- Un cliente solo puede pedir y recibir servicios de los residuos de sus tarifas de residuo vigentes.
- El valor de una solicitud nueva es `Σ(cantidad × tarifa residuo) + viajes × tarifa vehículo`, usando el valor negociado cuando aplica.
- Las solicitudes existentes conservan sus valores.
- `pnpm check-types`, `pnpm lint` y la suite de `apps/api` pasan.
