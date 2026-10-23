# Configuración de ejes (tipo de vehículo simple en parámetros)

## Historial

- **v1 (2026-10-23, implementada y superada):** sacó el tipo de vehículo a la tabla `tipo_vehiculo`, con `capacidad_maxima` y unidad, más la tabla hija `configuracion_ejes`. Migración `20261023100000_tipo_vehiculo_table`.
- **v2 (esta versión):** el usuario corrige el diseño. Si la configuración de ejes ya tiene peso máximo, la capacidad máxima del tipo sobra. El tipo de vehículo vuelve a Parámetros solo con nombre y descripción. La pantalla propia es **Configuración de ejes** y todo se maneja en kg.

## Contexto (estado tras v1)

- `tipo_vehiculo` (tabla propia) tiene `capacidad_maxima`, `capacidad_unidad_id`, `codigo_runt`, y de él cuelga `configuracion_ejes` (1:N).
- `vehicles`, `waste_requests`, `tariffs` y `tarifa_vehiculo` tienen `vehicle_type_id` uuid con FK → `tipo_vehiculo`. `vehicles.axle_configuration_id` es FK → `configuracion_ejes`.
- Cálculo de viajes de la solicitud: `ceil(cantidad / tipo.capacidad_maxima)` con conversión a la unidad de capacidad del tipo.
- Capacidad por vehículo (`VEHICLE_CAPACITY_PORT`, usado en disponibilidad, ticket y plate lookup): `tipo.capacidad_maxima` + unidad.
- Pantalla `/vehicle-types`, permiso `vehicleType`, módulo `parameters/vehicle-types`.

## Objetivo

1. El tipo de vehículo vuelve a ser un parámetro `TIPO_VEHICULO` sin atributos: solo código, nombre y descripción, gestionado desde la pantalla genérica de Parámetros.
2. `configuracion_ejes` pasa a ser la entidad con pantalla propia. Cada configuración se asocia a un tipo de vehículo y define designación, número de ejes, peso máximo (kg) y tolerancia positiva (%).
3. La capacidad de carga sale siempre del **peso máximo (kg)** de la configuración de ejes. Desaparecen la capacidad máxima y la unidad de capacidad.

## Decisiones

1. **Tipo de vehículo en parámetros, mismos UUID.** Una migración correctiva recrea el `parameter_types` `TIPO_VEHICULO` (sistema, sin `parameter_type_attributes`) y copia las filas de `tipo_vehiculo` a `parameters` conservando `id`, `organization_id`, `code`, `name`, `description`, `active`, `deleted_at` y timestamps, con `attributes = {}`.
2. **FK a parámetros.** `vehicle_type_id` en `vehicles`, `waste_requests`, `tariffs`, `tarifa_vehiculo` y `configuracion_ejes` pasa a apuntar a `parameters(id)` con `ON DELETE RESTRICT`. Después se elimina la tabla `tipo_vehiculo`.
3. **`configuracion_ejes`** gana `organization_id` y `active`. Columnas finales: `id`, `organization_id`, `vehicle_type_id` (FK → `parameters`), `designacion`, `numero_ejes`, `peso_maximo_kg`, `tolerancia_positiva_pct`, `active`, `deleted_at`, `created_at`, `updated_at`. Unicidad `(vehicle_type_id, designacion)` entre no eliminados. `peso_maximo_kg` y `tolerancia_positiva_pct` siguen siendo nullable en BD por los datos migrados, pero son obligatorios en los schemas de crear/editar.
4. **Código RUNT al vehículo.** Se agrega `vehicles.codigo_runt` (texto, opcional). La migración copia el `codigo_runt` del tipo a todos los vehículos de ese tipo. El tipo deja de tenerlo.
5. **Solicitud elige configuración de ejes.** Se agrega `waste_requests.axle_configuration_id` (FK → `configuracion_ejes`, `ON DELETE RESTRICT`). Cuando `requiresTransport` es verdadero, la solicitud exige `vehicleTypeId` y `axleConfigurationId`, y la configuración debe pertenecer a ese tipo (400 si no). Aplica igual al wizard interno, a la edición y al portal del cliente.
6. **Cálculo de viajes en kg.** Si no hay viajes manuales, `tripsCount = ceil(cantidadTotalKg / pesoMaximoKg)` de la configuración elegida. Las cantidades se convierten a la unidad `KG` con el conversor existente. La tolerancia **no** entra en el cálculo. Si la configuración no tiene `pesoMaximoKg`, se responde 400 ("La configuración de ejes no tiene peso máximo configurado.").
7. **Capacidad por vehículo en kg.** El adaptador de `VEHICLE_CAPACITY_PORT` devuelve `pesoMaximoKg` de la configuración de ejes del vehículo, con unidad `kg` (y `unitId` del parámetro `KG` de la organización si existe). Sin configuración o sin peso → `null`, como hoy cuando falta la capacidad.
8. **Solicitudes existentes.** Las que tienen `vehicle_type_id` reciben en la migración la configuración de su tipo cuando el tipo tiene exactamente una. Si no, quedan en `null` y se pide al editarlas. `trips_count` ya calculado no se recalcula.
9. **Módulo y pantalla.** `parameters/vehicle-types` se reemplaza por `parameters/axle-configurations`, con CRUD, toggle activo y listado filtrable por tipo. La ruta `/vehicle-types` se reemplaza por `/axle-configurations` ("Configuración de ejes"), con su formulario `components/forms/AxleConfigurationForm.tsx`. El formulario tiene un select de tipo de vehículo (parámetros `TIPO_VEHICULO` activos), designación, número de ejes, peso máximo (kg) y tolerancia (%). Auditoría `@Audited('AxleConfiguration')`. Borrar o desactivar una configuración usada por vehículos → 409 al borrar; desactivar solo la oculta de los selects.
10. **Permiso.** `vehicleType` se reemplaza por `axleConfiguration: ['create', 'update', 'delete', 'toggleActive']`. `admin` lo tiene completo; `member` y `comercial` no lo tienen, igual que con `wasteType`.
11. **Contratos compartidos.**
    - `VehicleType` y sus schemas desaparecen.
    - `AxleConfiguration` gana `organizationId`, `active` y `vehicleType {id, code, name}`, y tiene schemas propios de crear/editar.
    - `WasteRequestCatalogs.vehicleType` vuelve a ser `Parameter[]` por `WASTE_REQUEST_CATALOG_CODES.vehicleType = 'TIPO_VEHICULO'`.
    - El catálogo gana `axleConfiguration: AxleConfiguration[]` (activas).
    - Los schemas de solicitud agregan `axleConfigurationId`.
12. **Vehículo.** El formulario sigue exigiendo tipo y configuración de ejes de ese tipo (como en v1), ahora con el tipo leído de parámetros, y agrega el campo opcional **Código RUNT**.
13. **Parámetros** no tiene lógica especial para `TIPO_VEHICULO`: es un parámetro más, sin atributos.
14. **Seed:**
    - Crea el tipo de parámetro `TIPO_VEHICULO` sin atributos.
    - Siembra los parámetros Camión sencillo, Doble troque y Tractocamión.
    - Siembra sus configuraciones: C2 17.000 kg, C3 28.000 kg, 3S2 48.000 kg y 3S3 52.000 kg, todas con tolerancia del 3%.

## Funciones afectadas

- **Solicitudes:** catálogo, `waste-requests.service` (`resolveVehicleTypeCapacity` → peso de la configuración), entidad, repositorio, schemas, wizard (`WasteDetailStep`, `useWasteRequestWizard`, `waste-request-validation`), `WasteRequestEditForm`, detalle `waste-requests.tsx`, portal (`portal/$id.tsx` y wizard del portal) y la plantilla de cotización si muestra el tipo.
- **Tarifas:** `TarifaVehiculo` y `Tariff` vuelven a validar el tipo contra parámetros `TIPO_VEHICULO`.
- **Scheduling:**
  - `vehicle-type-capacity.adapter` pasa a leer el peso de la configuración de ejes.
  - El repositorio de vehículos lee configuraciones con FK a parámetros, y vehículos persiste `codigoRunt`.
  - Pesaje (`findParameterNames`) deja de consultar `tipoVehiculo`.
  - Programación semanal (`route-schedule.tsx`, `ScheduleServiceDetailDialog`): la capacidad sale del vehículo en kg.
- **Web:**
  - `vehicle-types.tsx`, `VehicleTypeForm.tsx` y `lib/vehicle-types.ts` se reemplazan por los equivalentes de configuración de ejes.
  - `VehicleForm`, `vehicles.tsx`, `TarifaVehiculoForm`, `WeighingEntryForm`, `WeighingTab` y `nav-links`/`audit-log`/`i18n-errors` también cambian.
- **AI tools:** `vehicle-tools` (`listar_tipos_vehiculo` → listar configuraciones de ejes, `codigoRunt`), `tariff-tools` y `waste-request-tools` (exigen configuración cuando hay transporte).

## Fuera de alcance

- Validar en pesaje el peso bruto contra peso máximo + tolerancia (spec futura).

## Criterios de aceptación

- `tipo_vehiculo` ya no existe. Los tipos son parámetros `TIPO_VEHICULO` con los mismos UUID y sin atributos.
- `/axle-configurations` permite crear, editar, activar/desactivar y eliminar configuraciones asociadas a un tipo, según permisos.
- El vehículo exige tipo y configuración de ejes de su tipo, y guarda código RUNT.
- Una solicitud con transporte exige tipo y configuración, y calcula `ceil(kg / pesoMaximoKg)`.
- Disponibilidad, ticket y plate lookup muestran la capacidad en kg desde el peso máximo de la configuración del vehículo.
- No queda ningún uso de `capacidad_maxima`, `capacidadUnidad` ni `tipoVehiculo` en el código.
