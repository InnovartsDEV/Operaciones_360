# Plan: migración al modelo de datos estándar

Rama: `feat/modelo-estandar` · Base de pruebas: `postgres-estandar` (copia de QA) · Fecha: 2026-11-24
Modelo ER de referencia: https://claude.ai/artifact/XwtBQc27JYtMKz7FtFwJqd (v3)

## 1. Objetivo

Dejar la base de datos de Operations360 con un núcleo de transporte genérico, más una extensión de residuos.
Así puede entrar a trabajar una empresa que no maneja residuos sin tocar ninguna tabla de residuos.
Bioger 360 debe seguir funcionando exactamente igual.

**No es objetivo de este plan:**

- Funciones nuevas: optimización de rutas, GPS continuo, costos, liquidación de transportadores.
  El modelo les deja el espacio, pero no se construyen aquí.
- Cambiar el frontend o el contrato de la API.
- Tocar producción. Todo se ensaya en la base de pruebas. El paso a producción tendrá su propio plan.

## 2. Garantías (no negociables)

| # | Garantía | Cómo se verifica |
|---|---|---|
| G1 | Cada fila migrada conserva su id actual | Consulta de cuadre: cada id viejo existe en la tabla nueva |
| G2 | Mismo contrato de la API: endpoints y forma de respuesta | Foto de respuestas antes y después, comparada con un diff (sección 7.3) |
| G3 | Las reglas de dominio no cambian | Las 80 pruebas `*.spec.ts` en verde sin modificar las pruebas de dominio |
| G4 | Los 15 puertos de `route-scheduling/domain/ports` no cambian | Revisión del diff: solo cambian los adaptadores de persistencia |
| G5 | Los consecutivos siguen desde el último valor actual | Cuadre: `max` de cada consecutivo antes = `lastValue` después |
| G6 | Los totales de negocio no cambian | Cuadre de kg y dinero (sección 7.1) con diferencia cero |
| G7 | Se conservan los índices únicos parciales y CHECK existentes | Inventario de los 29 índices/CHECK de las migraciones, recreados sobre las tablas nuevas |

## 3. Lo que ya sabemos del código

- **Hay SQL escrito a mano en 11 archivos** (`$queryRaw` / `Prisma.sql`). Nombran tablas que se van a renombrar, y si una tabla cambia de nombre TypeScript no avisa: falla al ejecutar. Cada renombre debe actualizar estos archivos (tarea F1.6):

  | Archivo | Tablas |
  |---|---|
  | `common/sql/search-sql.ts` | (función común de búsqueda) |
  | `bioger-360/scheduling-integration/adapters/client-directory.adapter.ts` | `clients` |
  | `bioger-360/scheduling-integration/adapters/client-waste-types.adapter.ts` | `tipo_residuo` |
  | `parameters/axle-configurations/.../prisma-axle-configuration.repository.ts` | `configuracion_ejes` |
  | `parameters/infrastructure/persistence/prisma-parameter.repository.ts` | `parameters` |
  | `parameters/waste-types/.../prisma-waste-type.repository.ts` | `tipo_residuo` |
  | `route-scheduling/fixed-routes/.../fixed-route-stop-lock.ts` | `fixed_route_stops` (bloqueo de fila) |
  | `route-scheduling/fixed-routes/.../prisma-fixed-route.repository.ts` | `fixed_route_crew_members`, `drivers`, `vehicles` |
  | `route-scheduling/fixed-routes/.../prisma-scheduled-service.repository.ts` | `scheduled_services` |
  | `route-scheduling/scheduled-services/application/delivery-windows.service.ts` | `scheduled_services` |
  | `route-scheduling/vehicles/.../prisma-vehicle.repository.ts` | `vehicles`, `drivers`, `disposal_sites` |
- **Archivos guardados con nombre aleatorio** (`randomUUID()`), no con ids de tablas. Mover tablas no rompe rutas de archivos.
- **Un objeto de base fuera de Prisma:** la función `f_unaccent` (migración `20260929130000_parameter_search_indexes`). No depende de tablas de residuos.
- **Índices únicos parciales, de búsqueda y CHECK**: 21 parciales (declarados en `schema.prisma`), 2 de búsqueda GIN y 3 CHECK (solo en migraciones). Inventario en [inventario-indices.md](inventario-indices.md) (F1.4).
- **Uso de tablas desde el código** (archivos que llaman `prisma.<modelo>`, sin pruebas):

  | Modelo | Archivos | | Modelo | Archivos |
  |---|---|---|---|---|
  | `wasteRequest` | 20 | | `disposalTripEntry` | 7 |
  | `scheduledService` | 17 | | `disposalSite` | 7 |
  | `tipoResiduo` | 16 | | `fixedRoute` | 7 |
  | `client` | 16 | | `tratamiento` / `tarifaResiduo` | 7 / 7 |
  | `vehicle` | 14 | | `wasteRequestItem` / `scheduledServiceDischarge` / `disposalTrip` | 5 / 5 / 5 |
  | `drivers` | 12 | | resto | 1 a 4 |

- **Frontend:** 268 archivos importan `@repo/shared`. Como la API no cambia de forma, no se tocan en esta etapa.
- **Trabajo en paralelo:** `feat/liquidacion-clientes` tiene la liquidación sin commit (2 migraciones nuevas y el módulo `liquidations`). El dominio de cobros (fase D6) se coordina con esa rama.

## 4. Estrategia

### 4.1 Dos tipos de cambio

| Tipo | Cuándo | Cómo | Ejemplos |
|---|---|---|---|
| **Renombrar** | La tabla nueva es la misma tabla con otro nombre, más o menos columnas | `ALTER TABLE ... RENAME` y mover columnas. Las FK y los id se conservan solos | `TipoResiduo → item_type`, `Drivers → driver`, `TransportationCompany → carrier`, `DisposalSite → location`, `FixedRoute → route_template`, `ClientDeliveryWindow → receiving_window`, `WasteRequest → order` |
| **Reestructurar** | Una tabla se parte en varias o varias se juntan | Crear las tablas nuevas, copiar con `INSERT ... SELECT` conservando los id y borrar las viejas al final | `ScheduledService + DisposalTrip → trip / trip_stop / weighing`, `*WasteType + Discharge + DisposalTripEntry → trip_stop_line`, `TarifaResiduo + TarifaVehiculo + Tariff → tariff` |

Renombrar tiene menos riesgo y es más barato. Se usa siempre que se pueda.

### 4.2 Expandir → cambiar → contraer, por dominio

1. **Expandir:** una migración crea las tablas o columnas nuevas y copia los datos. Lo viejo sigue existiendo.
2. **Cambiar:** los repositorios y adaptadores pasan a leer y escribir lo nuevo. La API responde igual.
3. **Contraer:** una migración aparte borra lo viejo, solo cuando el dominio pasó todos los controles.

En la base de pruebas cada dominio se puede ensayar todas las veces que haga falta, restaurando el dump.

### 4.3 Orden de los dominios

```
D0 Preparación ─► D1 Empresa ─► D2 Maestros ─► D3 Recursos ─► D4 Demanda ─► D5 Ejecución ─► D6 Cobros
                  (solo agrega)  (renombres)    (renombres)    (renombre +    (reestructura,  (coordinar con
                                                               extensión)     el más grande)  liquidación)
```

Cada dominio depende de los anteriores por sus FK. No se empieza uno hasta cerrar el anterior.

## 5. Fases

### D0 · Preparación (sin tocar el schema)

| Tarea | Detalle | Hecho cuando |
|---|---|---|
| F0.1 | Worktree `feat/modelo-estandar` y servicio `postgres-estandar` | ✅ Hecho |
| F0.2 | Restaurar un dump (se usó la **base local de desarrollo** en lugar de QA, `dumps/local-2026-11-24.dump`) | ✅ Restaurado. Se quitaron solo en la base de pruebas las 2 migraciones de liquidación que la rama no tiene (`liquidations`: 7, `liquidation_lines`: 18). `prisma migrate status`: al día, 125 migraciones. `migrate diff` contra el schema: vacío |
| F0.3 | Revisar qué tan completa es la copia | ✅ Ver sección 5.1 |
| F0.4 | Escribir las consultas de cuadre y guardar la **foto inicial** | ✅ `scripts/modelo-estandar/baseline.sql` → `out/baseline-before.txt` |
| F0.5 | Script de foto de la API y **foto inicial** de respuestas | ✅ `scripts/modelo-estandar/api-snapshot.sh` → `out/snapshots/before/`. 46 rutas: 41 responden 200 y 5 responden 404 (hallazgo H1). Dos corridas seguidas dan resultados **idénticos**, así que el diff sirve como control |
| F0.6 | Correr `pnpm test` en la rama | ✅ 80 suites, 993 pruebas en verde |
| F0.7 | Levantar la API de la rama contra la base de pruebas (puerto 3001, Redis `/1`) | ✅ Arranca sin errores. `/api/health` responde 200 y las rutas protegidas responden 401 sin sesión. Usuario de prueba `qa.estandar@local.test` (admin de BIOGER), creado **solo en la base de pruebas** |

**Hallazgos de la preparación**

| # | Hallazgo | Qué hacer |
|---|---|---|
| H1 | `GET weighing/trips/:id/detail` responde 404 "Vehículo no encontrado." cuando el vehículo del viaje fue borrado lógicamente (tiquetes 11 a 15). El historial de báscula se pierde al borrar un vehículo | Es un error que ya existe. **No se corrige dentro de la migración**, para no mover la foto de la API (G2). Se arregla aparte, antes o después |
| H2 | Gran parte de los datos está borrada lógicamente: solo 11 de 110 solicitudes siguen vivas | La migración copia también lo borrado (con su `deletedAt`). El cuadre cuenta las dos cosas |
| H3 | `GET route-schedule/week` sin `start` responde 500 en vez de 400 | Error que ya existe; se anota y se arregla aparte |
| H4 | `GET fixed-routes` responde vacío aunque existe 1 ruta activa sin borrar | Revisar el filtro por defecto antes de D5; quedó en la foto tal como está |
| H5 | Un cliente (GARCIA GUARDO) tiene una tarifa `ACTIVA` que apunta a un residuo **borrado**. La programación igual deja crear servicios con ese residuo, y la recolección del conductor lo rechaza ("no son válidos para tu organización") | Error de datos y de validación que ya existe. La migración copia la tarifa tal cual. Se reporta para limpiar los datos y alinear la validación de la programación con la de la recolección |
| H6 | `GET route-schedule/week` arma los objetos con las claves en distinto orden entre una llamada y otra | Inofensivo. La foto de la API ordena las claves antes de comparar |
| H7 | `PATCH fixed-routes/:id` **sin** el campo `crew` borra toda la tripulación de la ruta: `crew` tiene `.default([])` en el schema y el valor por defecto sobrevive al `.partial()`. Reproducido en la base de pruebas | Hoy la web siempre manda `crew`, así que no afecta a los usuarios. Es un error latente para otros clientes de la API. Se arregla aparte (por ejemplo, `updateFixedRouteSchema` sin el valor por defecto) |

### 5.1 Qué trae la copia (foto inicial, 2026-11-24)

| Dato | Valor |
|---|---|
| Organizaciones | 1 |
| Clientes / tipos de residuo / celdas | 1976 / 752 / 32 |
| Vehículos / conductores | 100 (20 de flota de cliente) / 70 (1 de cliente) |
| Solicitudes | 110: PROGRAMADA 66, BLOQUEADA 10, RECHAZADA 10, CERRADA 8, PENDIENTE_COTIZACION 8, COTIZADA 6, EN_EJECUCION 2 |
| Servicios | 47 (AD_HOC 41, FIXED_ROUTE 6): CANCELADO 20, EJECUTADO 18, PROGRAMADO 9. 19 de entrega del cliente, 6 dentro de ventana |
| Viajes a báscula / entradas | 17 (todos FINALIZADO) / 18. 2 vehículos con más de un viaje el mismo día |
| Kg netos | 147.468 (igual a la suma de lo repartido por cliente) |
| Propuestas | 7 aprobadas (5 de solicitud, 1 adicional, 1 recurrente que creó ruta). 2 ajustadas en la revisión |
| Ventanas de entrega | 2 (1 completada, 1 vencida) |
| Rutas fijas | 1, con 1 parada |
| Tarifas | 22 por residuo, 21 por vehículo, 21 versiones de cliente |

**Casos agregados (2026-11-24)**, con los scripts de `scripts/modelo-estandar/casos/`:

| Script | Cómo | Qué deja |
|---|---|---|
| `01-flota-rutas.mjs` | API, flujos reales | Transportadora con teléfono y correo, zona con subzona, tripulante de conductor, hoja de vida del vehículo (capacidad en texto: "4.500 kg"), ruta fija con 2 paradas, 4 residuos, tripulación, zona y celda, exclusión de una parada |
| `02-conductor-bascula.mjs` | API, flujos reales (admin + portal del conductor) | Acceso al portal de 2 conductores por el flujo oficial, 5 servicios puntuales del día, salidas de vehículo con checklist, inicio de ruta fija (`RouteDeparture`), servicios en `CONFIRMADO`, `EN_RUTA`, `PENDIENTE_INGRESO` y `EJECUTADO`, recolección con foto y manifiesto, entrada a báscula, descarga confirmada por el conductor (viaje `FINALIZADO` porque el vehículo no exige salida), viaje en `PENDIENTE_INGRESO` |
| `03-en-planta.mjs` | API, flujos reales | Viaje `EN_PLANTA` (vehículo BGR360, que exige pesaje de salida), con kg declarado en la entrada y descarga del conductor |
| `04-sinteticos.sql` | SQL, clonando filas reales (marca `SIN-*` / `[sintético]`) | Solicitudes `PENDIENTE`, `RECHAZADA_CLIENTE` y `PENDIENTE_CREACION_SIESA`. Propuestas pendiente, rechazada y cancelada, y pendientes que reemplazan un servicio, una ruta y una ventana. Servicio fuera de ventana. Una entrada con kg declarado `CLIENTE` |

Usuarios creados **solo en la base de pruebas**: `qa.estandar@local.test` (admin) y los conductores "Conductor Prueba A/B" (`conductor.a@` / `conductor.b@local.test`) y Carlos Andrés Rojas (`carlos.rojas@example.com`), todos con clave fijada por el administrador.

**Punto de partida de cada ensayo:** `dumps/estandar-con-casos-2026-11-24.dump`. La foto de datos (`out/baseline-before.txt`, 88 filas) y la foto de la API (`out/snapshots/before/`, 74 rutas: 69 responden 200 y 5 responden 404 por H1) se tomaron sobre ese dump. Dos y tres corridas seguidas salen idénticas.

**Lo que sigue sin cubrir:**

- Ventanas de entrega en `ACTIVA` y `CANCELADA` (solo hay `COMPLETADA` y `VENCIDA`).
- Llegada de cliente a báscula sin servicio previo (`POST weighing/client-arrivals`).
- Propuestas creadas desde el portal del cliente. Las que hay se clonaron por SQL; la forma de los datos es la misma.
- Un viaje con pesaje de salida completo hecho hoy (los 17 viejos sí lo tienen).

**Ojo:** algunas respuestas pueden depender de la fecha actual (por ejemplo, servicios atrasados). Las fotos antes y después se comparan **el mismo día**. Si no, hay que volver a tomar la foto inicial desde el dump.

### D1 · Empresa y módulos (solo agrega)

| Tarea | Detalle |
|---|---|
| F1.1 | ✅ Crear `organization_module`. Las organizaciones que ya existen quedan con `TMS_CORE`, `WEIGHING`, `WASTE`, `CUSTOMER_PORTAL` y `BILLING` (migración `20261127175211_estandar_d1_modulos_y_consecutivos`). Todavía nada lo lee: el filtro es F1.5 |
| F1.2 | ✅ `organization_integration`: **Siesa es opcional por organización** (decisión del 2026-11-27). Las organizaciones que ya existen quedan con Siesa activo y heredan el estado de la última sincronización; las nuevas no tienen fila, así que no tienen Siesa. Las credenciales siguen en variables de entorno (ver P5). Sin Siesa: la sincronización y el estado de cuenta responden 400 "no activo", la cartera se da por al día sin consultar a Siesa, la caché de cartera no la consulta y los clientes nacen con `siesaVerified = true`, así que nunca quedan en `PENDIENTE_CREACION_SIESA`. La sincronización diaria recorre cada organización con Siesa activo (antes, solo la de `CLIENT_PORTAL_ORG_SLUG`). Comprobado en la API real con `casos/05-siesa-opcional.mjs`: 9 de 9 |
| F1.2b | ✅ `scheduled_services.service_number` pasa a ser único **por organización** (antes, único en toda la base: el primer servicio de una segunda empresa chocaba con `SRV-000001` de Bioger). Comprobado: otra empresa puede tener `SRV-000001` y una misma empresa no puede repetirlo |
| F1.3 | ✅ Crear `sequence_counter` y copiar el último valor de los 5 contadores (107, 52, 19, 7, 16 en la copia). El código ya usa la tabla nueva por medio de `common/sequence/next-sequence.ts`, en los 5 lugares y en los 2 scripts de datos de prueba. Los contadores viejos se conservan sin uso hasta la contracción. Verificado en la API real: un servicio nuevo salió `SRV-000053` y el contador viejo no se movió |
| F1.4 | ✅ Inventario en [inventario-indices.md](inventario-indices.md): 21 índices únicos parciales, 2 de búsqueda y 3 CHECK, con su tabla destino y cómo se recrean. Control G7 en `scripts/modelo-estandar/indices-check.sql`, línea base `out/indices-before.txt` (26 filas). Los 29 del plan salían de contar sentencias repetidas |
| F1.5 | ✅ Módulos por organización en la API y en el frontend. La regla vive en `@repo/shared` (`lib/organization-modules.ts`): cada recurso de permisos pertenece a un módulo, según la capa de destino de su tabla en `mapa-tablas.md`. `TMS_CORE`: clientes, tarifas, flota, ejes, rutas, programación, tipos de residuo (futuros `item_types`) y celdas (futuras `locations`). `WEIGHING`: básculas y pesaje. `WASTE`: solicitudes, propuestas de entrega, sus reportes, tratamientos y generadores. `CUSTOMER_PORTAL`: el permiso `client:invitePortal`. En la API, `auth.api.hasPermission` (en `Auth.ts`) niega todo permiso de un módulo apagado, lo que cubre los ~28 controladores y al asistente de IA, y `@RequiresModule` (en `common/decorators`) protege 14 controladores cuyo permiso es de otro módulo (báscula, generadores, portal) y da el mensaje "El módulo X no está activo". En el frontend, `usePermissions`, `requirePermission` y la ruta de inicio filtran por módulo, así que el menú, las rutas y los botones se ocultan solos. Una organización nueva arranca solo con `TMS_CORE`. Endpoints: `GET /api/organization/modules` y, para superadmin, `GET` y `PUT /api/admin/organizations/:id/modules` (auditado). Caché de 30 s por organización, que se limpia al cambiar los módulos |
| F1.6 | ✅ `src/common/sql/raw-sql-schema.spec.ts`: recorre con el compilador de TypeScript cada `$queryRaw`, `$executeRaw`, `Prisma.sql` y `Prisma.raw` del código (sin contar pruebas) y compara contra `schema.prisma` las tablas que nombran (`FROM`, `JOIN`, `UPDATE`, `INTO` y los fragmentos `FROM` armados aparte), las columnas con prefijo (`ss.vehicle_id`), las columnas sin prefijo en snake_case y los nombres entre comillas (tipos, columnas). Corre en cada `pnpm test`, sin base de datos; como `prisma migrate diff` contra la base de pruebas da vacío, el schema equivale a la base. Comprobado rompiendo a propósito una tabla, un fragmento `FROM`, una columna con prefijo y una sin prefijo en el código real: las cuatro fallan con archivo y línea. No revisa columnas sin prefijo que no tengan guion bajo (`status`, `id`), que son comunes a muchas tablas |
| D1.7 | ✅ `organization_id` de `text` a `uuid` en las 50 tablas que lo tenían en texto, con llave foránea a `organization` y `ON DELETE RESTRICT` en 52 (las 50 más `folio_counters` y `scheduled_service_counters`, que ya eran `uuid` sin llave). Índice nuevo en las 3 que no tenían uno que empezara por `organization_id`: `client_portal_notifications`, `cliente_tarifa_version` y `tarifa_migracion_pendiente`. Migración escrita a mano (`20261127193000_estandar_d1_organization_id_uuid`) porque Prisma hacía `DROP` + `ADD` de la columna. Las 8 consultas con SQL a mano que filtran por `organization_id` pasan a `${organizationId}::uuid`. Una empresa con datos ya no se puede borrar (el endpoint `/organization/delete` de better-auth antes dejaba filas huérfanas); la aplicación no ofrece borrarlas |

**Riesgo:** bajo, porque solo agrega. **Salida:** Bioger ve exactamente lo mismo, y una organización nueva sin módulo `WASTE` no ve pantallas de residuos.

**Hallazgo H8 (corregido en F2.4):** `clients.document` es **único en toda la base** (`clients_document_key`), no por organización. Si Bioger y otra empresa atienden al mismo cliente (mismo NIT), la segunda no puede registrarlo, y la API responde 500 en vez de 409. Se corrige en D2 cambiando el índice a `(organization_id, document)`. Es el único otro índice único global que afecta a una segunda empresa: los demás están acotados por un registro padre.

**Hallazgo H11 (para D3):** la flota del cliente en Vehículos y en Clientes toma sus catálogos (tipos de vehículo, documentos) de `GET /api/waste-requests/catalogs`, que exige `wasteRequest:read`. En una organización sin `WASTE` esa parte de la pantalla no carga. Bioger no se ve afectado. Se corrige en D3 moviendo esos catálogos a un endpoint del núcleo.

**Contracción de D1 (2026-12-02, aprobada por el dueño):** borradas las 5 tablas de contadores viejos (`folio_counters`, `scheduled_service_counters`, `disposal_trip_ticket_counters`, `delivery_proposal_counters`, `scheduled_service_discharge_counters`) y las 3 columnas `siesa_last_sync_*` de `system_settings` (ya estaban copiadas a `organization_integrations`). Migración escrita a mano `20261202040000_estandar_d1_contraccion`: antes de borrar, un bloque `DO` se detiene con `RAISE EXCEPTION` si algún contador viejo es mayor que su fila en `sequence_counters` (misma empresa, `scope_key = ''`) o no tiene fila. Comprobado con transacciones que se deshacen: cada una de las 5 tablas con su valor adelantado aborta con el contador y la empresa en el mensaje, y una fila nueva ausente también aborta. Nadie en `apps/api/src`, `apps/web` ni `packages/shared` leía esas tablas ni esas columnas (la auditoría tampoco las nombra). **Diferencia aprobada en la API:** `siesaLastSyncSuccessAt`, `siesaLastSyncErrorAt` y `siesaLastSyncError` desaparecen de `GET` y `PATCH /api/admin/system-settings`; nada más cambia. `casos/26-d1-contraccion.mjs`: 7 de 7 (con el código y la base de antes pasan 3 de 7: fallan las tablas, las columnas y los dos `system-settings`). `api-snapshot.sh` ahora cubre `admin/system-settings` (la ruta `system-settings` sin `admin/` no existe y responde 404). **Controles:** foto de la API, 485 respuestas antes y después, con una sola diferencia (`admin_system-settings.json` pierde los 3 campos) y los mismos códigos de estado (488 en 200, 1 en 400, 19 en 404, como antes; los ids de servicios automáticos cambian en cada corrida y el script los empareja). `baseline.sql` 137 filas iguales antes y después (y a `out/baseline-despues-h13.txt` ordenadas), G7 en 36 filas iguales a `out/indices-d64.txt` (`out/indices-d1c.txt`), `prisma migrate diff` base contra schema sin diferencias, `tsc` sin errores en API y web, 87 suites y 1088 pruebas en verde, huellas de `casos/21` idéntica y de `casos/23` igual salvo las 3 fechas de aceptación. Casos 05 a 26 corridos en orden sobre el código nuevo: en verde salvo el 23, que dio 11 de 12 porque ya había corrido en esa misma base minutos antes y cuenta las auditorías recientes (3 en lugar de 2); sobre base recién restaurada da 12 de 12.

**Controles de F1.6 (2026-11-29):** 83 suites y 1027 pruebas en verde (4 nuevas). Las consultas de hoy no tienen ningún nombre que no exista.

**Controles de F1.5 (2026-11-29):** `tsc` sin errores en API y web. 82 suites y 1023 pruebas en verde (17 nuevas); las de dominio no se tocaron. En la API real (puerto 3001), `casos/06-modulos.mjs`: 50 de 50. BIOGER responde 200 en las 19 rutas de los tres módulos; una organización nueva queda con `TMS_CORE`, ve las 11 rutas del núcleo y recibe 403 en las 7 de residuos y báscula; al activar `WASTE` las de residuos pasan a 200 y al quitarlo vuelven a 403. Foto de la API: 73 rutas idénticas entre `HEAD` y F1.5 (`out/snapshots/f15-before` y `f15-after`).

**Hallazgo H10 (para D4):** el CHECK `waste_request_documents_parent_check` (exactamente un padre: solicitud o borrador) se perdió en la migración `20260922190243_convert_ids_to_uuidv7_and_restrict_cascades`, que borró y volvió a crear sus columnas. Los 169 documentos de hoy lo cumplen. Se vuelve a crear en D4 sobre `order_documents`. Por lo mismo, ninguna migración de este plan usa `DROP` + `ADD` para renombrar una columna.

**Decisiones abiertas de F1.4 (para D5 y D6):** ver las notas D5-a, D6-a, D6-b y D6-c de `inventario-indices.md`: viaje abierto en báscula, nombre único de tarifa al juntar 3 tablas, regla única de tarifa por residuo cuando el tratamiento queda en la extensión, y el CHECK de versiones de tarifa que se reemplaza por `NOT NULL`.

**Hallazgo H9 (para D2 a D5):** además de `organization_id`, hay columnas `*_id` guardadas como `text` y sin llave foránea que apuntan a tablas con id `uuid`: por ejemplo `scheduled_services.vehicle_id`, `.client_id` y `.fixed_route_id`, `fixed_route_stops.client_id`, `disposal_trip_entries.client_id` y `.treatment_id`, las `measurement_unit_id` y los `*_by_member_id` / `*_by_user_id`. La base acepta referencias a filas que no existen, y una consulta a mano que las una sin `::text` falla con `uuid = text`. Se corrigen al migrar el dominio de cada tabla. Quedan fuera los ids de sistemas externos (`message_id`, `external_document_id`, `external_request_id`) y las columnas de better-auth.

**Controles de D1.7 (2026-11-27):** ensayo completo desde el dump, con y sin la migración: `baseline.sql` 88 de 88 filas iguales, y el conteo de filas por empresa en las 50 tablas, igual. Después de migrar, ningún `organization_id` queda en `text` y `migrate diff` contra el schema da vacío. `tsc` sin errores. 80 suites y 1006 pruebas en verde, sin cambiar ninguna. En la API real (puerto 3001) responden 200 los 13 llamados que pasan por las 8 consultas a mano (búsquedas de configuraciones de ejes, parámetros, residuos, rutas fijas, residuos del cliente, servicios de la agenda y resumen semanal). No se tomó la foto de la API (`api-snapshot.sh` necesita Bash, que no está instalado en esta máquina).

**Controles de F1.2 (2026-11-27):** `tsc` sin errores. 80 suites y 1006 pruebas en verde (13 nuevas para Siesa opcional). Se ajustaron 4 pruebas de servicios y adaptadores de Siesa, que construían el servicio sin la integración; las de dominio no se tocaron.

**Controles de F1.1 y F1.3 (2026-11-27):** `tsc` sin errores. 80 suites y 993 pruebas en verde. Solo cambiaron 2 pruebas de repositorio, que revisaban el nombre de la tabla del contador; las de dominio no se tocaron. No se repitió la foto de la API, porque estos cambios no alteran ninguna lectura. Se toma completa al cerrar D1.

**Ensayos:** `scripts/modelo-estandar/reset.ps1` borra el schema, restaura el dump con casos y aplica las migraciones de la rama.

### D2 · Maestros

| Tarea | Detalle |
|---|---|
| F2.0 | ✅ Las 3 tablas de D1 pasan a plural (`organization_modules`, `organization_integrations`, `sequence_counters`) y sus instantes a `timestamptz` (E1 y E3) |
| F2.1 | ✅ `tipo_residuo` → `item_types` (modelo `ItemType`), con instantes en `timestamptz`. `codigo_respel`, `peligroso` y `ordinario` pasan a `item_type_waste_profiles` (1:1, `respel_code`, `hazardous`, `ordinary`): 752 perfiles copiados (612 con RESPEL) y la migración se detiene si alguno no cuadra antes de borrar las columnas viejas. Solo se copian perfiles de organizaciones con `WASTE`; una empresa sin residuos crea tipos de carga sin perfil. La API sigue respondiendo `codigoRespel`, `peligroso` y `ordinario` (helper `lib/item-type-waste-profile.ts`) |
| F2.2 | ✅ `disposal_sites` → `locations` (modelo `Location`) con `kind` (`LocationKind`; las 32 celdas quedan `FACILITY`) y `client_id` opcional para las sedes del cliente, con un CHECK que exige cliente si el lugar es `CLIENT_SITE`. Nueva `location_time_windows` (vacía: `schedule` está vacío en las 32 celdas; la columna se conserva porque la API la devuelve). La pantalla y la validación de celdas filtran `kind = FACILITY` y el repositorio devuelve solo los campos de siempre. **Cambio de alcance:** las sedes del cliente y las direcciones de recolección no se copian en D2 sino al migrar pedidos (D4) y paradas (D5), que son las tablas de donde salen; copiarlas ahora dejaría datos que nadie lee y que se desactualizan |
| F2.3 | ✅ `generadores` → `parties` (modelo `Party`) con `role` (`PartyRole`: `GENERATOR`, `SHIPPER`, `CONSIGNEE`, `CONTACT`); los 8 de hoy quedan `GENERATOR`. El documento es único por empresa **y por papel** (`parties_organization_id_role_document_key`), para que una misma empresa pueda ser generador y destinatario. `cliente_generador` → `client_parties` (`generador_id` → `party_id`), 15 vínculos. Las consultas de generadores filtran `role = GENERATOR` |
| F2.7 | ✅ `tratamientos` → `waste_treatments` y `tratamiento_tipo_residuo` → `waste_treatment_rules` (`tratamiento_id` → `treatment_id`, `waste_type_id` → `item_type_id`). En Prisma los campos conservan su nombre (`tratamientoId`, `wasteTypeId`) y solo cambia la columna, para no tocar el código que los usa |
| F2.4 | ✅ `clients` queda en el núcleo. `is_hospital`, `is_ship`, `domiciliary`, `environmental_authority_num`, `is_route_sheet` y `validation_type` pasan a `client_waste_profiles` (1:1): 1976 perfiles copiados y cuadrados antes de borrar las columnas. Columnas renombradas (M4): `deparment` → `department`, `tolerance` → `tolerance_pct`, `id_assigned_member` → `assigned_member_id`; en Prisma los campos conservan su nombre, así que la API no cambia. Instantes en `timestamptz`. **H8 corregido:** `clients_document_key` (único en toda la base) pasa a `clients_organization_id_document_key` (único por empresa). Un perfil que no existe vale lo mismo que los valores por defecto (`false`, `null`, `validation_type = 1`), así que un cliente sin datos de residuos no crea perfil |
| F2.5 | Sin cambio en D2: los residuos permitidos por cliente siguen saliendo de `cliente_tarifa_residuo` activa (adaptador `client-waste-types`) y pasan a `client_tariffs` en D6 |
| F2.6 | ✅ Los adaptadores de `scheduling-integration` (`client-waste-types`, `waste-treatment-catalog`, `client-directory`, `client-final-destination`) leen las tablas nuevas; los puertos no cambiaron |

**Riesgo:** medio, porque `tipoResiduo` se usa en 16 archivos y `client` en 16.

**Cómo se controla D2:** foto de la API y de datos tomadas una sola vez "antes de D2", con el código y la base del cierre de D1 (`5603833`, en un worktree aparte): `out/snapshots/antes-d2` (81 rutas; se agregaron listas y búsquedas de clientes, tipos de residuo, celdas y residuos permitidos por cliente) y `out/baseline-antes-d2.txt`. Cada paso se compara contra ellas. `baseline.sql` conserva los nombres viejos y `scripts/modelo-estandar/renames.sed` los traduce a los nuevos para la foto de después. `casos/07-d2-maestros.mjs` prueba la escritura por la API y revisa en qué tabla queda cada dato.

**Controles de F2.0 y F2.1 (2026-11-29):** `migrate diff` vacío. 83 suites y 1027 pruebas en verde; cambiaron solo los mocks de 6 pruebas de servicios, adaptadores y repositorios (el nombre del cliente de Prisma `itemType` y la forma de la fila con `wasteProfile`); las de dominio no se tocaron. API real: 81 rutas idénticas a "antes de D2" y 88 de 88 datos de control iguales. `casos/07`: 12 de 12.

**Controles de F2.7 y F2.3 (2026-11-29):** `migrate diff` vacío. 83 suites y 1027 pruebas en verde (cambió el nombre del cliente de Prisma en 3 mocks). API real: 81 rutas idénticas a "antes de D2". Datos de control: iguales salvo `tipo_residuo`, que tiene 4 filas más creadas por `casos/07` (`PRB-%` y `PAL-%`); sin ellas, 752 como antes. `casos/07`: 21 de 21.

**Controles de F2.4 (2026-11-29):** `migrate diff` vacío. 83 suites y 1027 pruebas en verde (cambió 1 expectativa de `select` en la prueba del adaptador `client-waste-types`). API real: 81 rutas idénticas a "antes de D2". Datos de control iguales salvo filas creadas por `casos/07`: tipos `PRB-%`/`PAL-%` y generadores (los de prueba, más uno que el código crea a propósito al listar los generadores de un cliente, igual que antes). `casos/07`: 30 de 30, incluido H8 (otra empresa registra un cliente con el mismo documento; en la misma empresa sigue rechazado).

**Controles de F2.2 (2026-11-29):** `migrate diff` vacío. 83 suites y 1027 pruebas en verde (cambiaron 4 expectativas de SQL y `where` en pruebas de repositorio y servicio). `casos/07`: 35 de 35; `casos/06`: 50 de 50; `casos/05`: 9 de 9.

**Cierre de D2 (2026-11-29), sobre la base recién restaurada desde el dump con las 135 migraciones:** API 81 de 81 rutas idénticas a "antes de D2" (`out/snapshots/d2-final`); datos de control 88 de 88 iguales (`out/baseline-d2-final.txt`; solo cambia el orden de dos filas); índices y CHECK (G7) de 26 a 29: 2 cambian de nombre con su tabla (`item_types`, `waste_treatments`) y se agregan 3 CHECK (`locations_client_site_check`, `location_time_windows_weekday_check`, `location_time_windows_times_check`). Los casos 01 a 03 escriben con los nombres de tabla de antes de D2: solo sirvieron para armar el dump y no se vuelven a correr.

**Hallazgo H12 (aparte de la migración; corregido el 2026-12-01 con las ediciones parciales, ver D6):** `PATCH /api/waste-types/:id` con solo algunos campos vuelve `peligroso`, `ordinario` y `lockMeasurementUnit` a `false` y `active` a `true`, porque `updateWasteTypeSchema` es `createWasteTypeSchema.partial()` y los `.default()` se siguen aplicando. Ya pasaba antes de D2; la pantalla no lo sufre porque envía el formulario completo. No se corrige aquí para no mover la foto de la API.

### D3 · Recursos

| Tarea | Detalle |
|---|---|
| F3.1 | ✅ `transportation_companies` → `carriers` (modelo `Carrier`) con `is_own_fleet` (en la API `isOwnFleet`, opcional al crear y editar, `false` por defecto); `transportation_company_phones` / `_emails` → `carrier_phones` / `carrier_emails` (`transportation_company_id` → `carrier_id`); `driver_crew_members` → `crew_members` (`CrewMember`); `vehicle_assigned` → `vehicle_assignments` (`VehicleAssignment`); el modelo `Drivers` pasa a `Driver` (la tabla ya era `drivers`). Instantes en `timestamptz` en esas tablas y en `vehicles`, `vehicle_technical_sheets` y `scales`. Las entidades de dominio y las rutas conservan su nombre |
| F3.2 | ✅ `vehicles.documents` (JSON) → `resource_documents`, una fila por documento: 12 copiados (6 vehículos de prueba borrados, cada uno con póliza y técnico-mecánica) y cuadrados antes de borrar la columna; la migración se detiene si hay una entrada que el código de hoy no reconoce. CHECK `resource_documents_owner_check`: exactamente un dueño (vehículo, conductor o transportadora). Único por dueño y tipo. El repositorio de vehículos lee y escribe la tabla con la fila del vehículo bloqueada, y devuelve la misma forma de antes |
| F3.3 | ✅ `vehicles.capacity_kg` y `capacity_m3` numéricas. La única ficha técnica tiene `capacity` vacía, así que no hubo nada que convertir; la migración convierte los textos numéricos y avisa cuántos no pudo |
| F3.4 | ✅ `scales.location_id` (opcional, llave a `locations`). La API de básculas lo devuelve como `locationId: null` |
| F3.5 | ✅ El semáforo de documentos lee `resource_documents` (mismo cálculo y misma respuesta) |
| F3.6 | ✅ Equipos (alcance del 2026-11-30): `vehicles.plate` opcional; `internal_code` (único por empresa entre los no borrados); CHECK `vehicles_identifier_check` (placa o código interno); `usage_unit` (`UsageUnit`: `KILOMETERS` por defecto, `HOURS` para horómetro); `owner_party_id` (propietario o tenedor, `parties` con el papel nuevo `OWNER`). En el código, `vehicleLabel` (en `@repo/shared`, usado por API y web) muestra la placa o, si no hay, el código interno, en los 15 archivos que leían la placa (báscula, portal del conductor, entregas del cliente, ventanas, propuestas, IA, seeds) y en las tarjetas, listas y diálogos de la web. La API de vehículos devuelve `internalCode`, `usageUnit`, `capacityKg` y `capacityM3` y los acepta al crear y editar |
| F3.7 | ✅ **Qué exige cada empresa al registrar un vehículo o equipo** (decisión del dueño, 2026-11-30: placa, configuración de ejes y tara pasan a ser opcionales por empresa y se activan si la empresa los usa). Tabla `organization_fleet_settings` (`requires_plate`, `requires_axle_configuration`, `requires_tare_weight`): las empresas que ya existían quedan con las tres en `true` (Bioger igual que antes); una empresa sin fila no exige ninguna, que es el caso de las nuevas. La regla vive en `VehiclesService` (antes la tara estaba también en el esquema Zod). Siempre se exige placa o código interno. Si una empresa que no exige ejes cambia el tipo, se quita la configuración de ejes del tipo anterior. Endpoints: `GET /api/organization/fleet-settings` (lo lee el formulario) y, para superadmin, `GET` y `PATCH /api/admin/organizations/:id/fleet-settings` (auditado). El formulario de vehículos marca como obligatorio solo lo que la empresa exige y agrega código interno y unidad de uso. **Falta:** pantalla para que el superadmin cambie esta configuración (hoy por API, igual que los módulos) |
| H11 | ✅ `GET /api/vehicles/catalogs` (núcleo, sin permiso de residuos) devuelve `vehicleType` y `axleConfiguration`, iguales a los de `/api/waste-requests/catalogs`. La flota del cliente en Clientes lo usa. Una empresa sin `WASTE` recibe 200 en el nuevo y 403 en el de residuos |

**Riesgo:** medio. `Vehicle.documents` es Json, así que hay que revisar todas las formas que tiene en QA.

**Alcance ampliado (2026-11-30):** Gan Dynamic S.A.S. hace transporte de carga por carretera y alquiler de maquinaria y vehículos (las obras civiles quedan fuera por ahora). D3 tiene que dejar los recursos listos para eso: equipos que no siempre tienen placa (máquinas), medidos por kilómetros o por horas (horómetro), y combinaciones de tractocamión con remolque. Falta saber si trabaja con vehículos de terceros (propietario o tenedor, anticipos) y si cambia remolques entre tractocamiones. Se resolvió dejando el propietario como dato opcional (F3.6) y las combinaciones para D5.

**Cómo se controla D3:** foto "antes de D3" tomada sobre la base restaurada con el código del cierre de D2: `out/snapshots/antes-d3` (99 rutas: a las 81 de D2 se sumaron transportadora, conductor, asignaciones, auxiliar, básculas, configuraciones de ejes, catálogos y las listas de vehículos por dueño) y `out/baseline-antes-d3.txt` (104 filas: conteos de recursos y cada documento con placa, tipo, vencimiento, archivo y quién lo subió). `scripts/modelo-estandar/renames-d3.sed` traduce `baseline.sql` a los nombres nuevos. `casos/08-d3-recursos.mjs` escribe por la API y revisa la base.

**Cierre de D3 (2026-11-30), sobre la base recién restaurada desde el dump con las 139 migraciones:** `migrate diff` vacío. 84 suites y 1037 pruebas en verde (3 nuevas de `vehicleLabel` y 7 de la configuración por empresa en `vehicles.service.spec`; se rehízo la prueba del repositorio de vehículos, que revisaba la escritura del JSON, y cambiaron las claves de 2 mocks y un objeto de prueba); las de dominio no se tocaron. API: 99 de 99 rutas con el mismo estado; nada cambia ni desaparece; solo aparecen campos nuevos: `isOwnFleet: false` en transportadoras, `locationId: null` en básculas e `internalCode`, `usageUnit`, `capacityKg` y `capacityM3` en vehículos. Datos de control 104 de 104 iguales. G7 de 29 a 32: cambian de nombre 2 índices únicos con su tabla (`carriers`, `vehicle_assignments`) y se agregan 2 CHECK (`resource_documents_owner_check`, `vehicles_identifier_check`) y 1 índice único parcial (`vehicles_organization_id_internal_code_key`). `casos/08`: 48 de 48 (incluye una empresa nueva que registra una retroexcavadora sin placa, ejes ni tara, y Bioger que sigue sin poder hacerlo); `casos/05`, `06` y `07`: 9, 50 y 35, todo en verde.

**Pendiente de D3 cerrado el 2026-12-02 (aprobado por el dueño): `configuracion_ejes` → `axle_configurations`.** El renombre estaba en `mapa-tablas.md` y no se había hecho. Migración `20261202050000_estandar_d3_configuraciones_ejes`: tabla, llaves e índices renombrados; `designacion` → `designation`, `numero_ejes` → `axle_count`, `peso_maximo_kg` → `max_weight_kg`, `tolerancia_positiva_pct` → `positive_tolerance_pct`; fechas en `timestamptz`. Modelo de Prisma `AxleConfiguration` con los mismos campos (solo cambia `@map`); se ajustaron las 2 consultas con SQL a mano de la búsqueda y `MODEL_BY_ENTITY_TYPE` de la auditoría. **Controles, sobre base recién restaurada con las 160 migraciones:** 22 filas iguales antes y después; `migrate diff` vacío; 87 suites y 1088 pruebas en verde; `tsc` sin errores en API y web; foto de la API, 485 archivos con 0 diferencias contra `out/snapshots/despues-d1c`; 137 filas de control iguales; G7 en 36 (solo cambia el nombre del índice único de designación); huella del caso 21 igual y la del 23 igual salvo las 3 fechas de la aceptación; `casos/27-d3-configuraciones-ejes.mjs` 10 de 10; casos 05 a 27 en verde.

### D4 · Demanda

| Tarea | Detalle |
|---|---|
| F4.1 | ✅ `waste_requests` → `orders` (modelo `Order`). `delivered_kg` → `fulfilled_kg` (en Prisma sigue `deliveredKg`). `is_public_utility`, `nuap_code` y `contract_type` pasan a `order_wastes` (1:1): 113 perfiles copiados y cuadrados antes de borrar las columnas; un perfil que no existe vale `false`/`null`. H9: `requester_document_type_id` y `pickup_frequency_id` pasan a `uuid` con llave a `parameters`; `status_changed_by` a `uuid` **sin** llave, porque 52 de 70 valores son de usuarios que ya no existen. Instantes en `timestamptz` |
| F4.2 | ✅ `waste_request_items` → `order_lines` (`OrderLine`; `waste_request_id` → `order_id`, `waste_type_id` → `item_type_id`, `delivered_kg` → `fulfilled_kg`). `treatment_id` y `disposal_site_id` pasan a `order_line_wastes` (1:1): 113 copiados y cuadrados. `measurement_unit_id` a `uuid` con llave (H9). Las líneas se leen en orden de creación (`id`) y las listas desempatan por `id`: antes los empates salían en el orden físico de la tabla, que la migración cambia |
| F4.3 | ✅ `waste_request_documents` → `order_documents` con CHECK `order_documents_parent_check` (H10 corregido: pedido o borrador, exactamente uno); `waste_request_drafts` → `order_drafts`; `waste_request_notification_settings` → `order_notification_settings`; `waste_request_generador` → `order_waste_generators` (`party_id`). Los modelos de Prisma pasan a `OrderDocument`, `OrderDraft`, `OrderNotificationSettings`, `OrderWasteGenerator`; los nombres de campo se conservan, así que la API no cambia |
| F4.4 | ✅ `order_status_changes`: arranca con el último cambio conocido de cada pedido (113) y un trigger en `orders` registra la creación y cada cambio de estado (estado anterior, nuevo, motivo, usuario, fecha), sin tocar el código que cambia estados. Todavía no hay endpoint que lo muestre |
| F4.5 | ✅ Los estados y los enums (`WasteRequestStatus`, `WasteRequestChannel`, `WasteRequestPaymentTerms`) se conservan tal cual (P3) |
| — | **Cambio de alcance:** las direcciones de recolección no se copian a `locations` en D4; se hace en D5, que es donde las paradas las leen. Copiarlas ahora dejaría datos que nadie usa |

**Riesgo:** alto, porque `wasteRequest` se usa en 28 archivos y es el corazón del portal y de la cotización.

**Cómo se controla D4:** foto "antes de D4" sobre la base restaurada con el código de D3 (`out/snapshots/antes-d4`, 169 rutas: las 99 de D3 más filtros de la lista, configuración de avisos, exportación, cada solicitud viva con sus documentos y 37 rutas del portal del cliente con el cliente de prueba `qa+portal-garcia@bioger.test`, al que `reset.ps1` le pone la clave del usuario QA solo en la base de pruebas) y `out/baseline-antes-d4.txt` (137 filas: documentos por tipo, datos de residuos del pedido, cantidades, valores y avance de las líneas). `renames-d4.sed` traduce `baseline.sql`. `casos/09-d4-pedidos.mjs` crea, edita, rechaza y borra una solicitud por la API y revisa cada tabla.

**Cierre de D4 (2026-11-30), sobre la base recién restaurada con las 142 migraciones:** `migrate diff` vacío. 84 suites y 1037 pruebas en verde (cambiaron claves de mocks del cliente de Prisma en 7 pruebas de servicios y adaptadores y la forma de fila en 1); las de dominio no se tocaron. API: 169 de 169 rutas con el mismo estado; mismo contenido en todas, salvo el orden de dos solicitudes enviadas en el mismo instante (RCH-00093 y RCH-00094), que antes dependía del orden físico, y el `id` del generador propio que el portal crea al listar generadores (comportamiento de antes). Datos de control iguales (la única diferencia, 8 → 9 generadores, es ese generador del portal). G7 de 32 a 33: CHECK `order_documents_parent_check`. `casos/09`: 18 de 18; casos 05 a 08 en verde.

### D5 · Planeación y ejecución (el más grande)

| Tarea | Detalle |
|---|---|
| F5.1 | ✅ (D5.1) `fixed_routes` → `route_templates` (`RouteTemplate`; `reference_waste_request_id` → `reference_order_id`, con llave a `orders`), `fixed_route_stops` → `route_template_stops` (`order` → `position`; `client_id` de texto a `uuid` con llave a `clients`), `fixed_route_stop_waste_types` → `route_template_stop_lines` (`item_type_id`; `measurement_unit_id` a `uuid` con llave), `fixed_route_crew_members` → `route_template_crew_members`, `route_exclusions` → `route_exceptions`. Instantes en `timestamptz`. La búsqueda de rutas en SQL directo pasa a las tablas nuevas |
| F5.2 | Crear `trip`: uno por vehículo + fecha que aparezca en `ScheduledService`, `DisposalTrip`, `RouteDeparture` o `VehicleDeparture`. `source = CLIENT_ARRIVAL` para las llegadas de cliente |
| F5.3 | `ScheduledService → trip_stop` (PICKUP o DELIVERY) **con el mismo id** |
| F5.4 | `DisposalTrip → trip_stop` (UNLOAD) + `weighing` **con `weighing.id` = `DisposalTrip.id`** |
| F5.5 | `ScheduledServiceWasteType` + `ScheduledServiceDischarge` + `DisposalTripEntry → trip_stop_line`, con una línea por parada + ítem (clave actual `servicio:residuo`). Id = `DisposalTripEntry.id` si existe; si no, el de `ScheduledServiceWasteType`. Generador, tratamiento, celda y manifiesto van a `trip_stop_line_waste` |
| F5.6 | `ScheduledServiceResultPhoto` + `manifestNumber → stop_evidence` |
| F5.7 | Tripulaciones → `trip_crew_member`. `RouteDeparture` + `VehicleDeparture → vehicle_departure` |
| F5.8 | ✅ (D5.1) `client_delivery_windows` → `receiving_windows` (`external_request_id` → `order_id`, con llave a `orders`), `client_delivery_window_wastes` → `receiving_window_lines` (`receiving_window_id`, `item_type_id`; `measurement_unit_id` a `uuid` con llave) |
| F5.9 | ✅ (D5.1) `waste_request_delivery_proposals` → `schedule_proposals` (`order_id`, `replaces_route_template_id`, `created_route_template_id`, `replaces_receiving_window_id`; las 4 reglas de "una sola propuesta pendiente" pasan a `schedule_proposals_pending_*`), `_trips` → `schedule_proposal_items` (`receiving_window_id`), `_trip_wastes` → `schedule_proposal_item_lines` (`proposal_item_id`, `item_type_id`; `measurement_unit_id` a `uuid` con llave). Las columnas que apuntan a `scheduled_services` se renombran en D5.2 |
| F5.10 | Adaptadores de `disposal-trips`, `driver-portal`, `scheduled-services`, `fixed-routes`, `delivery-proposals`, `client-portal` |

**Riesgo:** muy alto. Toca la báscula, el portal del conductor y el portal del cliente.
**Control extra:** abrir 5 QR de tiquetes viejos y 5 fotos viejas desde el portal del cliente.

**D5 va por pasos**, cada uno con sus controles completos:

| Paso | Qué | Estado |
|---|---|---|
| D5.1 | Renombres puros: F5.1, F5.8, F5.9 (10 tablas) | ✅ 2026-11-30 |
| D5.2 | `trips` + `scheduled_services` → `trip_stops` (F5.2, F5.3) y lo que cuelga de ellas: resultados, fotos, tripulación (F5.6, F5.7 en parte) | ✅ 2026-11-30 |
| D5.3 | `disposal_trips` → `weighings` colgados del viaje (F5.4, cambiado por decisión del dueño, ver abajo) | ✅ 2026-11-30 |
| D5.4 | Líneas: `trip_stop_lines` + `trip_stop_line_wastes` (F5.5), **en 4 fases por decisión del dueño** (ver abajo) | En curso |
| D5.5 | Salidas colgadas del viaje, `trip_positions` vacía, direcciones de recolección a `locations`, **en fases por decisión del dueño** (ver abajo) | En curso |

**Viajes de varios días y remolques (Gan Dynamic, sin confirmar):** `trips` no lleva un único (vehículo, fecha); tiene fecha de inicio y de fin opcional, de modo que un viaje de varios días no obliga a partirlo. El remolque queda para un paso posterior como recurso adicional del viaje, sin cambiar lo que ya existe.

**Cómo se controla D5:** la foto de la API crece a 507 rutas: cada ruta fija, cada servicio con su detalle y su información de pesaje, cada semana con servicios, las paradas planeadas por vehículo y día, la evidencia y las fotos de cada tiquete, cada propuesta, los servicios y pesajes del portal del cliente y 44 rutas del portal del conductor (`conductor.a@local.test`, al que `reset.ps1` le pone la clave del usuario QA solo en la base de pruebas). La vista semanal crea los servicios de las rutas fijas de sus 7 días **en paralelo**, así que el orden de creación y los números de servicio cambiaban en cada corrida; la foto ahora los crea antes, un día a la vez y en orden. `compare-snapshots.py` empareja los ids de esos servicios (y del generador del portal), que son nuevos en cada restauración, ignora las horas de hoy y la carpeta local de archivos subidos. El "antes" (`out/snapshots/antes-d5v2`, `out/baseline-antes-d5v2.txt`) se sacó con el código de D4 (`c3903c0`) en un worktree aparte, contra la base restaurada hasta D4. **Como los servicios dependen de la fecha de hoy, el "antes" solo vale el mismo día**: otro día hay que volver a sacarlo. `renames-d5.sed` traduce `baseline.sql`.

**Cierre de D5.1 (2026-11-30), sobre la base recién restaurada con las 143 migraciones:** `migrate diff` vacío. 84 suites y 1037 pruebas en verde (cambiaron claves de mocks y el SQL esperado en 4 pruebas de repositorio); las de dominio no se tocaron. API: 507 de 507 rutas con el mismo estado y 0 diferencias de contenido. Datos de control: 137 filas iguales. G7 sigue en 33 (solo cambian nombres). `casos/10-d5-planeacion.mjs`: 18 de 18 (crea, busca, edita, excluye y borra una ruta fija por la API y prueba las llaves nuevas); casos 05 a 09 en verde.

**D5.2 (2026-11-30): viajes y paradas.**

| Qué | Detalle |
|---|---|
| `trips` (nueva) | Organización, vehículo, `start_date`, `end_date` opcional (viajes de varios días, sin uso todavía), `source` (`FLEET` o `CLIENT_ARRIVAL`). Un viaje de un día es único por vehículo y fecha (`trips_single_day_key`). Arranca con 51 viajes, uno por cada vehículo y día con servicios |
| `scheduled_services` → `trip_stops` | Modelo `TripStop`, mismos ids. Nuevas `trip_id` (CHECK `trip_stops_trip_check`: nunca vacía) y `kind` (`PICKUP`, `DELIVERY` para las entregas de cliente, `UNLOAD` queda para D5.3). `fixed_route_id` → `route_template_id`, `fixed_route_stop_id` → `route_template_stop_id`, `reference_waste_request_id` → `reference_order_id`, `delivery_window_id` → `receiving_window_id`. `vehicle_id`, `client_id` y `route_template_id` pasan de texto a `uuid` con llave (H9). `external_request_id` quedó como texto sin llave hasta la fase 5 (2026-12-03), que la pasó a `order_id` (`uuid` con llave a `orders`) |
| Trigger `trip_stops_assign_trip` | Al crear una parada o cambiarle vehículo o fecha, la pone en el viaje de ese vehículo y día (lo crea si no existe; a prueba de creaciones simultáneas) y fija `kind`. Si el código ya le asignó un viaje de varios días que cubre la fecha, lo respeta. Así ningún punto del código que crea o mueve servicios tuvo que cambiar |
| Trigger `trip_stops_release_trip` | Borra el viaje de un día que se queda sin paradas |
| Renombres | `scheduled_service_results` → `trip_stop_results`, `scheduled_service_result_photos` → `stop_evidences` (+ `kind`: `PHOTO`, `SIGNATURE`, `DOCUMENT`; las 9 de hoy son `PHOTO`), `scheduled_service_crew_members` → `trip_crew_members` (sigue por parada). Las columnas que apuntaban a servicios pasan a `trip_stop_id` en resultados, tripulación e ítems de propuesta, `replaces_trip_stop_id` en propuestas (la regla pasa a `schedule_proposals_pending_stop_key`) y `rescheduled_trip_stop_id` en excepciones. Las líneas (`scheduled_service_waste_types`, descargas y entradas de báscula) siguen igual hasta D5.4 |
| Código | Solo nombres del cliente de Prisma y el SQL directo de la lista y del resumen semanal de servicios (que además ahora ordena por fecha y vehículo: antes el orden dependía de cómo Postgres agrupaba) |

**Cierre de D5.2 (2026-11-30), sobre la base recién restaurada con las 144 migraciones:** `migrate diff` vacío. 84 suites y 1037 pruebas en verde (cambiaron claves y variables de mocks y el SQL esperado en 9 pruebas de repositorios y adaptadores); las de dominio no se tocaron. API: 507 de 507 rutas con el mismo estado. Contenido igual salvo dos diferencias aprobadas: los servicios devuelven además `kind` y `tripId` en las 11 respuestas que entregan la fila completa (campos agregados, nada cambia ni desaparece; igual que `isOwnFleet` en D3), y el resumen semanal sale ordenado (mismo contenido). Datos de control: 137 filas iguales. G7 de 33 a 36: `trip_stops_trip_check`, `trips_dates_check` y `trips_single_day_key`. `casos/11-d5-viajes.mjs`: 22 de 22 (crea, mueve, cancela servicios y revisa viaje creado, reutilizado y borrado; tres creaciones simultáneas quedan en un solo viaje); casos 05 a 10 en verde.

**D5.3 (2026-11-30): pesajes colgados del viaje.**

**Decisión del dueño (2026-11-30):** los viajes de báscula **no** se vuelven paradas `UNLOAD` dentro de `trip_stops`. Meterlos ahí obligaba a filtrar las 80 consultas de servicios (16 archivos) y a mezclar dos máquinas de estados distintas (`ScheduledServiceStatus` y `DisposalTripStatus`); si se escapaba un filtro, aparecían pesajes en la agenda o en los portales. Se eligió colgar el pesaje del viaje: el viaje sabe qué se recogió (paradas) y qué se pesó (pesajes). La parada de descargue se agrega cuando un flujo la use (por ejemplo Gan Dynamic, donde cargar y descargar serán paradas creadas desde sus pedidos). `TripStopKind.UNLOAD` queda reservado.

| Qué | Detalle |
|---|---|
| `disposal_trips` → `weighings` | Modelo `Weighing`, mismos ids (los QR de tiquetes viejos siguen abriendo). Nueva `trip_id` con llave a `trips` y CHECK `weighings_trip_check`. `disposal_trips_open_vehicle_key` → `weighings_open_vehicle_key`. Instantes en `timestamptz` |
| `disposal_trip_entries.trip_id` → `weighing_id` | Para no confundirse con `trips`. En Prisma el campo sigue siendo `tripId`, así que la API no cambia. La tabla pasa en D5.4 |
| Triggers | `weighings_assign_trip` pone cada pesaje en el viaje de su vehículo y día (lo crea como `CLIENT_ARRIVAL` si el vehículo es de un cliente). Las funciones comunes `trips_find_or_create`, `trips_covers` y `trips_release` las usan paradas y pesajes: un viaje se borra solo cuando no le quedan ni paradas ni pesajes |
| Código | Solo nombres del cliente de Prisma (`weighing`) |

**Hallazgo H14, corregido en D5.3: la auditoría perdía el "antes" de los cambios.** `AuditInterceptor` busca el modelo de Prisma por el nombre que se audita (`@Audited('ScheduledService')` → `prisma.scheduledService`). Con los renombres de D2 a D5 esos modelos dejaron de existir con ese nombre y la auditoría guardaba solo el cuerpo de la petición en vez de qué cambió, sin dar error. Afectaba a `DisposalSite`, `Treatment`, `TransportationCompany`, `DriverCrewMember`, `WasteRequest` (+ documento, borrador y avisos), `FixedRoute`, `RouteExclusion` y `ScheduledService`; y ya venían rotos de antes `WasteType`, `AxleConfiguration` y `DeliveryProposal`. Se agregaron a `MODEL_BY_ENTITY_TYPE` (el nombre que queda en el registro no cambia). Además, en clientes, tipos de residuo y pedidos, los campos que pasaron a sus perfiles de residuos (D2 y D4) ya no se comparaban: ahora el "antes" incluye el perfil (`flattenWasteProfile`, con prueba). `casos/09` y `casos/11` lo comprueban.

**Cierre de D5.3 (2026-11-30), sobre la base recién restaurada con las 145 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde (2 nuevas de la auditoría; cambiaron mocks en 2 pruebas de repositorio y portal del conductor); las de dominio no se tocaron. API: 507 de 507 rutas con el mismo estado y el mismo contenido que en D5.2 (solo las dos diferencias aprobadas allí). Datos de control: 137 filas iguales. G7 de 36 a 37: `weighings_trip_check`. `casos/12-d5-pesajes.mjs`: 12 de 12 (pesajes en su viaje, tiquete viejo abre por su id, llegada de cliente en viaje `CLIENT_ARRIVAL`, viaje compartido con paradas y borrado solo cuando queda vacío); casos 05 a 11 en verde (09 con 19 y 11 con 23, por las comprobaciones de auditoría).

**D5.4 por fases (decisión del dueño, 2026-11-30).** Es el paso más delicado de D5: lo programado, lo recolectado y lo pesado de cada parada están en tres tablas que usan la programación, el portal del conductor, la báscula, el avance de solicitudes, los reportes del portal del cliente y, después, la liquidación. Se hace en fases, cada una con controles completos, su commit y revisión del dueño antes de seguir. En vez de copiar las tres tablas en una, lo recolectado y lo pesado se amarran a la línea.

| Fase | Qué | Código | Estado |
|---|---|---|---|
| D5.4a | `scheduled_service_waste_types` → `trip_stop_lines` (lo programado, una fila por parada + ítem, mismos ids) | Solo nombres | ✅ 2026-11-30 |
| D5.4b | `scheduled_service_discharges` (lo recolectado) → `stop_collections`, amarrado a su línea con `trip_stop_line_id`, llenado por la base. Lo no programado queda sin línea (decisión del dueño) | Solo nombres | ✅ 2026-11-30 |
| D5.4c | `disposal_trip_entries` (lo pesado) → `weighing_entries`, amarrado a su línea igual que lo recolectado | Solo nombres | ✅ 2026-12-01 |
| D5.4d-1 | Generador, tratamiento, celda, manifiesto y tipo de origen se copian a `weighing_entry_wastes` (1:1 con la entrada de báscula, no con la línea: decisión del dueño), mantenida por la base | Ninguno | ✅ 2026-12-01 |
| D5.4d-2 | El código usa `weighing_entry_wastes` y se borran las columnas viejas de `weighing_entries` | Báscula, reportes del portal, portal del conductor, evidencias de recolección (4 archivos + 1 ayuda compartida) | ✅ 2026-12-01 |

**D5.4a (2026-11-30):** `scheduled_service_waste_types` → `trip_stop_lines` (modelo `TripStopLine`), mismos ids. `scheduled_service_id` → `trip_stop_id`, `waste_type_id` → `item_type_id`, `measurement_unit_id` de texto a `uuid` con llave a `parameters` (H9; los 8 valores eran válidos). `created_at` en `timestamptz`. Código: solo nombres del cliente de Prisma (4 archivos y 1 prueba de repositorio).

**Cierre de D5.4a, sobre la base recién restaurada con las 146 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde; las de dominio no se tocaron. API: 507 de 507 rutas, mismo contenido que en D5.3 (solo las dos diferencias aprobadas en D5.2). Datos de control: 137 filas iguales. G7 sigue en 37. `casos/13-d5-lineas.mjs`: 10 de 10 (programa un servicio con dos residuos, lo edita a uno, lo cancela y revisa las líneas; prueba las llaves nuevas); casos 05 a 12 en verde.

**D5.4b (2026-11-30): lo recolectado amarrado a la línea.**

**Decisión del dueño (2026-11-30): amarre opcional.** El plan decía crear la línea cuando el conductor recoge algo no programado, pero eso lo haría aparecer como programado en la agenda, los portales y la báscula, y cambiaría qué residuos acepta la báscula (unos 10 puntos de código leen las líneas como "lo programado"). Además, editar los residuos de un servicio borra y vuelve a crear sus líneas. Se eligió que cada recolección apunte a la línea programada de su parada e ítem cuando existe; lo no programado queda sin línea (1 de 16 en el dump) hasta que D5.4d o D6 cambien el código.

| Qué | Detalle |
|---|---|
| `scheduled_service_discharges` → `stop_collections` | Modelo `StopCollection`, mismos ids, colgado del resultado de la parada como antes. `scheduled_service_result_id` → `trip_stop_result_id`, `waste_type_id` → `item_type_id`, `measurement_unit_id` de texto a `uuid` con llave a `parameters` (H9). `created_at` en `timestamptz` |
| `trip_stop_line_id` (nueva, opcional) | Llave a `trip_stop_lines` con `ON DELETE SET NULL`. La API no la muestra |
| Trigger `stop_collections_link_line` | Al guardar una recolección, la base busca su línea (misma parada e ítem). Lo que mande el código en esa columna no cuenta, así que el amarre no puede quedar mal |
| Trigger `trip_stop_lines_link_collections` | Al crear o cambiar una línea, amarra las recolecciones de su parada e ítem. Si se quita un residuo del servicio, su recolección queda sin línea; si se vuelve a programar, se amarra sola |
| Código | Solo nombres del cliente de Prisma (5 archivos, 1 prueba de repositorio y 2 scripts de semilla) |

**Cierre de D5.4b, sobre la base recién restaurada con las 147 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde; las de dominio no se tocaron. API: 507 de 507 rutas, mismo contenido que en D5.4a (solo las diferencias aprobadas en D5.2). Datos de control: 137 filas iguales. G7 sigue en 37. `casos/14-d5-recolectado.mjs`: 12 de 12 (registra lo recogido con un residuo programado y otro no, edita los residuos del servicio dos veces, corrige lo recogido y comprueba que la base corrige un amarre puesto a mano); casos 05 a 13 en verde.

**D5.4c (2026-12-01): lo pesado amarrado a la línea.** Mismo criterio que D5.4b (amarre opcional, decisión del dueño): la báscula puede pesar algo recogido sin programar, y eso queda sin línea hasta D5.4d/D6. En el dump las 21 entradas tienen línea.

| Qué | Detalle |
|---|---|
| `disposal_trip_entries` → `weighing_entries` | Modelo `WeighingEntry`, mismos ids. `scheduled_service_id` → `trip_stop_id`, `waste_type_id` → `item_type_id`; la regla de una entrada por parada e ítem pasa a `weighing_entries_trip_stop_id_item_type_id_key`. `client_id` de texto a `uuid` con llave a `clients` (H9; los 21 valores eran válidos). `created_at` en `timestamptz` |
| Sin cambio | `treatment_id` y `origin_id` siguen como texto: son datos de residuos y salen a `trip_stop_line_wastes` en D5.4d, junto con generador, celda y manifiesto |
| `trip_stop_line_id` (nueva, opcional) | Llave a `trip_stop_lines` con `ON DELETE SET NULL`. La API no la muestra |
| Triggers | `weighing_entries_link_line` decide la línea al guardar una entrada. `trip_stop_lines_link_collections` (de D5.4b) ahora amarra también las entradas de báscula al crear o cambiar una línea |
| Código | Solo nombres del cliente de Prisma (`weighingEntry`; 10 archivos, 3 de ellos pruebas). La foto de datos convierte `client_id` a texto para que sirva antes y después |

**Cierre de D5.4c, sobre la base recién restaurada con las 148 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde; las de dominio no se tocaron. API: 484 respuestas (507 rutas) con 0 diferencias contra una foto sacada el mismo día con el código de D5.4b, y los mismos estados que no son 200. Datos de control: 137 filas iguales. G7 sigue en 37. `casos/15-d5-pesado.mjs`: 11 de 11 (borra y vuelve a crear una línea, cambia el ítem de una entrada, pone un amarre equivocado a mano y comprueba que lo recolectado de la misma parada también sigue a la línea nueva); casos 05 a 14 en verde.

**Orden acordado con el dueño (2026-12-01):** D5.4d se hace después de traer la liquidación a esta rama (F6.0), justo antes de D6: la liquidación lee lo pesado y moverlo antes obligaría a reescribirla. Mientras tanto sigue D5.5. **Cambiado el mismo día:** la liquidación es por ahora un estudio (P2), así que D5.4d se hace después de D5.5 y antes de D6.

**D5.5 por fases (decisión del dueño, 2026-12-01).** El plan decía juntar `vehicle_departures` y `route_departures`, pero no se puede sin perder datos: un vehículo tiene una salida por día y puede iniciar varias rutas fijas el mismo día. Y las direcciones de recolección las leen o escriben unos 18 archivos, así que pasarlas a `locations` ya no es solo nombres.

| Fase | Qué | Código | Estado |
|---|---|---|---|
| D5.5a | Salidas e inicios de ruta colgados del viaje (sin juntarlos); `trip_positions` vacía | Solo nombres | ✅ 2026-12-01 |
| D5.5b | Direcciones de recolección de pedidos y paradas de ruta fija a `locations` (`CLIENT_SITE`), mantenidas por la base; el texto sigue siendo lo que lee la app | Dos mapeos dejan fuera la llave nueva | ✅ 2026-12-01 |
| Después | El código lee y escribe la ubicación, cada parada con la suya; se borra el texto | Sí, con los flujos de Gan Dynamic | Pendiente |

**D5.5a (2026-12-01):**

| Qué | Detalle |
|---|---|
| `vehicle_departures` | Mismo nombre. Nueva `trip_id` con llave a `trips` y CHECK `vehicle_departures_trip_check`. Instantes en `timestamptz` |
| `route_departures` → `route_template_runs` | Modelo `RouteTemplateRun` (inicio de una ruta fija en una fecha), mismos ids. `fixed_route_id` → `route_template_id`. Nueva `trip_id` con CHECK `route_template_runs_trip_check`. La tripulación sigue en el JSON `crew` |
| `trip_positions` (nueva, vacía) | Viaje, hora, latitud, longitud, precisión, velocidad, rumbo y origen (`TripPositionSource`: `DEVICE`, `DRIVER_APP`, `MANUAL`) |
| Triggers | `departures_assign_trip` pone salidas e inicios de ruta en el viaje de su vehículo y día (lo crea si no existe). `trips_release` ahora borra un viaje solo si no le quedan paradas, pesajes, salidas, inicios de ruta ni posiciones. Al migrar se crearon 2 viajes: salidas de días en que el vehículo no tenía servicios |
| Código | Solo nombres del cliente de Prisma (`routeTemplateRun`; 1 archivo y su prueba) |

**Cierre de D5.5a, sobre la base recién restaurada con las 149 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde; las de dominio no se tocaron. API: 484 respuestas con 0 diferencias contra la foto de hoy y los mismos estados que no son 200. Datos de control: 137 filas iguales. G7 de 37 a 39: `vehicle_departures_trip_check` y `route_template_runs_trip_check`. `casos/16-d5-salidas.mjs`: 10 de 10 (el conductor marca la salida por la API y queda en el viaje de hoy; una salida en un día sin viaje lo crea; moverla de día; una posición mantiene vivo el viaje; borrar la única salida borra el viaje; un inicio de ruta va al mismo viaje). Casos 11 y 12 ajustados: un viaje puede tener solo la salida del vehículo. Casos 05 a 15 en verde.

**D5.5b (2026-12-01): direcciones de recolección como sedes del cliente.**

| Qué | Detalle |
|---|---|
| `locations` | Nuevas `city` y `department` (opcionales). Las sedes son `kind = CLIENT_SITE` con `client_id`; código `SEDE-` + 10 caracteres sacados de cliente y dirección; nombre = la dirección |
| `orders.pickup_location_id` | Llave opcional a `locations` (`ON DELETE SET NULL`) |
| `route_template_stops.location_id` | Igual, para las paradas de ruta fija |
| Función `locations_client_site` | Busca la sede del cliente con la misma dirección, ciudad y departamento (sin mayúsculas ni espacios de más) o la crea. Completa latitud y longitud si la sede no las tenía. Usa un bloqueo por cliente para que dos pedidos simultáneos no creen sedes repetidas |
| Triggers | `orders_pickup_location` y `route_template_stops_location` amarran la sede al crear o cambiar la dirección; lo que mande el código en la llave no cuenta. Si una dirección cambia, la sede vieja se queda como historia del cliente |
| Datos | 36 sedes en el dump: 33 de pedidos y 3 de paradas de ruta fija. Los 109 pedidos con dirección (incluidos los borrados) y las 3 paradas quedaron amarrados |
| Código | Las respuestas de solicitudes y de rutas fijas copian la fila completa; sin cambio la llave nueva salía en la API (27 respuestas). Dos mapeos (`prisma-waste-request.repository.ts`, `prisma-fixed-route.repository.ts`) la dejan fuera, así la API no cambia. Las pantallas de celdas ya filtran `kind = FACILITY` |
| Foto de datos | `renames-d5.sed` cuenta las celdas con `kind = 'FACILITY'` (antes contaba todas las ubicaciones) |

**Cierre de D5.5b, sobre la base recién restaurada con las 150 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde; las de dominio no se tocaron. API: 484 respuestas con 0 diferencias contra la foto de hoy y los mismos estados que no son 200. Datos de control: 137 filas iguales. G7 sigue en 39. `casos/17-d5-sedes.mjs`: 11 de 11 (amarre de pedidos y paradas, sin sedes repetidas, las celdas no muestran sedes, el pedido responde igual, cambio de dirección crea sede nueva, misma dirección con otras mayúsculas reutiliza la sede, otro pedido del cliente comparte la sede, la base corrige una sede puesta a mano, sin dirección no hay sede, la parada de ruta fija sigue su dirección); casos 05 a 16 en verde.

**D5.4d-1 (2026-12-01): datos de residuos de lo pesado en su propia tabla.** Decisión del dueño: el plan decía `trip_stop_line_wastes` (colgada de la línea), pero lo pesado sin programar no tiene línea (D5.4c), así que los datos de residuos cuelgan de la entrada de báscula, igual que los perfiles de D2 y D4. Se hace en dos fases.

| Qué | Detalle |
|---|---|
| `weighing_entry_wastes` (nueva) | Llave primaria = `weighing_entry_id` (se borra con la entrada). Generador (`generator_id` con llave a `parties`, nombre y documento), `origin_id` (llave a `parameters`), `treatment_id` (llave a `waste_treatments`), `disposal_site_id` (llave a `locations`), `manifest_number`. H9: tratamiento y tipo de origen pasan de texto a `uuid` (los 21 valores eran válidos) |
| Trigger `weighing_entries_sync_wastes` | Mientras el código escriba en `weighing_entries`, la base copia esos datos a la tabla nueva al crear o cambiar una entrada. Se borra en D5.4d-2 |
| Lo que se queda en `weighing_entries` (núcleo) | Cliente, ítem, línea, kilos declarados y su origen, peso neto repartido y dirección de origen |
| Código | Ninguno (solo la relación nueva en el schema) |

**Cierre de D5.4d-1, sobre la base recién restaurada con las 151 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde. API: 484 respuestas con 0 diferencias contra la foto de hoy y los mismos estados que no son 200. Datos de control: 137 filas iguales. G7 sigue en 39. `casos/18-d5-pesado-residuos.mjs`: 7 de 7 (cada entrada con sus datos de residuos iguales, también lo creado por los casos anteriores; la copia sigue cambios de manifiesto y tratamiento; tratamiento o tipo de origen inexistentes se rechazan); casos 05 a 17 en verde.

**D5.4d-2 (2026-12-01): el código usa la tabla nueva.**

| Qué | Detalle |
|---|---|
| Migración | Comprueba que `weighing_entry_wastes` tenga todo igual a las columnas viejas, quita la copia automática de D5.4d-1 y borra de `weighing_entries` generador (id, nombre, documento), tipo de origen, tratamiento, celda y manifiesto |
| `lib/weighing-entry-waste.ts` (nuevo) | `WITH_ENTRY_WASTE` (lo que se pide de la tabla nueva) y `withEntryWaste` (lo aplana con los mismos nombres de siempre), igual que las ayudas de perfiles de D2 y D4 |
| Báscula (`prisma-disposal-trip.repository.ts`) | Al registrar la entrada crea las entradas (`createManyAndReturn`) y luego sus datos de residuos, en la misma transacción. Las lecturas piden la tabla nueva y la aplanan, así que la entidad de dominio no cambia |
| Reportes del portal del cliente, portal del conductor y evidencias de recolección | Piden generador, tratamiento, celda o manifiesto en la tabla nueva y los aplanan. El portal del conductor tenía un `select` suelto que el compilador no revisaba; se encontró buscando a mano |
| Sin cambio | Avance de solicitudes, programación y tipos de residuo solo usan columnas del núcleo (kilos, servicio, ítem) |
| Pruebas | Cambiaron los simulacros de la base en la prueba del repositorio de báscula (5 pruebas); las de dominio no se tocaron |
| Casos | `casos/lib.mjs` reintenta una vez una llamada si la conexión llega cerrada (`ECONNRESET`): el caso 08 fallaba siempre en el mismo punto porque Node reutilizaba una conexión que la API ya había cerrado por inactividad, sin llegar a la API |

**Cierre de D5.4d-2, sobre la base recién restaurada con las 152 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde. API: 484 respuestas con 0 diferencias contra la foto de hoy y los mismos estados que no son 200. Datos de control: 137 filas iguales (incluye kilos por cliente y mes). G7 sigue en 39. `casos/18-d5-pesado-residuos.mjs` rehecho: 6 de 6 (las columnas viejas ya no están; cada entrada tiene sus datos de residuos; **la báscula registra una entrada por la API** y sus datos quedan en la tabla nueva; el detalle del pesaje los devuelve igual; tratamiento inexistente se rechaza). Casos 05 a 17 en verde. Con esto D5.4 queda terminada.

**Hallazgo H13 (de antes), corregido el 2026-12-01 por decisión del dueño:** cuando falta el archivo de una foto o documento, la API respondía 400 con el mensaje del sistema (`ENOENT`) y la ruta completa del servidor (incluido el nombre del usuario de la máquina). Pasaba en las 11 rutas que entregan archivos, porque todas abrían el archivo directamente y NestJS responde 400 con el mensaje del error: fotos de evidencia (báscula, portal del conductor ×2, portal del cliente ×3), documentos de las solicitudes, documentos de vehículos ×2 y la descarga pública (sin sesión) de plantillas de formulario.

**Corrección de H13.** Ayuda común `common/http/stream-file.ts` (`streamFile`) que usan las 11 rutas: antes de enviar comprueba que el archivo exista y se pueda leer; si no, responde 404 `El archivo no está disponible.` con el formato normal de error y deja la ruta solo en el log del servidor (`StreamFile`); si el archivo falla a mitad del envío, lo registra y responde 500 con el mismo mensaje (o corta la conexión si ya empezó). **Diferencia aprobada por el dueño:** las 8 fotos de pesaje sin archivo de la base de pruebas pasan de 400 con la ruta a 404 sin la ruta. Prueba `stream-file.spec.ts` (3 pruebas). `casos/25-archivos-faltantes.mjs`: foto sin archivo → 404, sin ruta ni `ENOENT`, con el mensaje genérico; foto con archivo (creado para la prueba) llega igual. Con el código viejo fallaban 3 de 4. Cierre sobre base recién restaurada: 87 suites y 1088 pruebas en verde; API 484 respuestas con exactamente esas 8 diferencias y ninguna respuesta con rutas; 137 filas iguales; huellas de los casos 21 y 23 iguales; casos 05 a 25 en verde. Se aprovechó para corregir el tipo de `update-schemas.spec.ts`, que `tsc` rechazaba (jest sí la corría).

### D6 · Cobros (coordinar con liquidación)

| Tarea | Detalle |
|---|---|
| F6.0 | **Antes de empezar:** mezclar `feat/liquidacion-clientes` en `main` y traerla a esta rama |
| F6.1 | `TarifaResiduo + TarifaVehiculo + Tariff → tariff` (con `basis`) + `tariff_waste_dimension` |
| F6.2 | `ClienteTarifa* + ClientTariff → client_tariff / client_tariff_version` |
| F6.3 | `Liquidation → settlement` (kind `CUSTOMER`), `LiquidationLine → charge` |
| F6.4 | `cost` vacía (queda lista, sin uso todavía) |

**Riesgo:** alto. Lo cubren las pruebas de `liquidation-calculation` y el cuadre de totales.

**D6 por fases (decisión del dueño, 2026-12-01).** Sin liquidación: es un estudio (P2), así que F6.0 y F6.3 quedan para cuando se decida, montados sobre el modelo estándar. `basis` arranca solo con los dos usos de Bioger (por ítem y unidad, por tipo de vehículo); kilómetro, hora y viaje se agregan con los flujos de Gan Dynamic.

| Fase | Qué | Código | Estado |
|---|---|---|---|
| D6.1 | Limpieza: borrar `tariffs` y `client_tariffs` (diseño viejo, vacías), `tarifa_migracion_pendiente` (vacía) y `order_lines.tariff_id` (vacía) | 1 línea y 6 archivos vacíos | ✅ 2026-12-01 |
| D6.2a | Tabla única `tariffs` (+ `tariff_waste_dimensions`) con las 43 tarifas, mismos ids, mantenida por la base | Ninguno | ✅ 2026-12-01 |
| D6.2b | Tarifas, cotización, cálculo de viajes, portal e IA usan la tabla única; los pedidos apuntan a ella; se borran `tarifa_residuo` y `tarifa_vehiculo` | 7 archivos + 1 ayuda compartida + 3 semillas | ✅ 2026-12-01 |
| D6.3a | Tabla única `client_tariffs` con las 9 asignaciones, mismos ids, mantenida por la base | Ninguno | ✅ 2026-12-01 |
| D6.3b | El código usa `client_tariffs`; el historial apunta a ella; se borran `cliente_tarifa_residuo` y `cliente_tarifa_vehiculo`; se corrige la auditoría de tarifas | 8 archivos + 1 ayuda compartida + 3 semillas | ✅ 2026-12-01 |
| D6.4 | `cliente_tarifa_version` → `client_tariff_versions`, `cliente_tarifa_generacion` → `client_tariff_generations`, en inglés; el historial con una sola `tariff_id` y una sola `client_tariff_id` | 1 archivo | ✅ 2026-12-01 |

**D6.1 (2026-12-01).** La migración comprueba que las tres tablas y `order_lines.tariff_id` estén vacías y las borra. Código: se quitó el conteo de `tariffs` en las referencias de un tipo de residuo y 6 archivos vacíos (`export {};`) de las tarifas genéricas viejas que nadie importaba. **Diferencia aprobada por el dueño:** las líneas de las solicitudes ya no traen `tariffId` (27 respuestas, internas y del portal); siempre era `null`, apuntaba a la tabla borrada y nadie lo lee.

**Cierre de D6.1, sobre la base recién restaurada con las 153 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde. API: 484 respuestas; quitando `tariffId` de la foto de antes, 0 diferencias; mismos estados que no son 200. Datos de control: 137 filas iguales. G7 de 39 a 38: se fue `tariffs_organization_id_name_key` con su tabla. `casos/19-d6-limpieza.mjs`: 5 de 5 (tablas y columna borradas, tarifas de residuo y de vehículo responden, un tipo de residuo con tarifa no se deja borrar); casos 05 a 18 en verde.

**D6.2a (2026-12-01): tabla única de tarifas.**

| Qué | Detalle |
|---|---|
| `tariffs` (nueva, núcleo) | Modelo `Tariff`. `basis` (`TariffBasis`: `ITEM_UNIT`, `VEHICLE_TYPE`), nombre, `item_type_id` + `measurement_unit_id` o `vehicle_type_id` (CHECK `tariffs_basis_check`: cada `basis` exige sus columnas y deja vacías las otras), valor, incremento anual, estado, vencimiento, instantes en `timestamptz` |
| Reglas | `tariffs_org_basis_name_key`: nombre único por empresa y `basis` (las tablas viejas lo exigían cada una por separado; no había nombres repetidos entre ellas). `tariffs_org_vehicle_type_key`: una tarifa por tipo de vehículo. "Una tarifa por ítem + tratamiento + unidad" sigue en `tarifa_residuo` y pasa a `tariffs` en D6.2b, porque el tratamiento está en otra tabla |
| `tariff_waste_dimensions` (nueva, residuos) | 1:1 con la tarifa (`tariff_id` es la llave), con `treatment_id` (llave a `waste_treatments`) |
| Datos | 43 tarifas con los mismos ids: 22 `ITEM_UNIT` (18 borradas) y 21 `VEHICLE_TYPE` (17 borradas), con 22 tratamientos |
| Triggers | `tarifa_residuo_sync_tariffs` y `tarifa_vehiculo_sync_tariffs` copian cada alta, cambio o borrado de las tablas viejas. Se borran en D6.2b |
| Código | Ninguno (solo los modelos nuevos en el schema) |

**Cierre de D6.2a, sobre la base recién restaurada con las 154 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde. API: 484 respuestas con 0 diferencias contra la foto de hoy sin `tariffId` (diferencia aprobada en D6.1); mismos estados que no son 200. Datos de control: 137 filas iguales. G7 de 38 a 41: `tariffs_basis_check`, `tariffs_org_basis_name_key` y `tariffs_org_vehicle_type_key`. `casos/20-d6-tarifas-unicas.mjs`: 10 de 10 (todo igual campo por campo; por la API se crea, edita, inactiva y borra una tarifa de residuo y se edita una de vehículo, y la tabla única las sigue; el CHECK rechaza una tarifa por ítem sin unidad). `casos/19` ajustado: ahora revisa que no queden las versiones viejas. Casos 05 a 19 en verde.

**D6.2b (2026-12-01): el código usa la tabla única de tarifas.**

| Qué | Detalle |
|---|---|
| Llaves | `order_lines.tarifa_residuo_id` → `tariff_id` y `orders.tarifa_vehiculo_id` → `transport_tariff_id`, con llave a `tariffs`. `cliente_tarifa_residuo`, `cliente_tarifa_vehiculo` y `cliente_tarifa_version` solo mueven su llave a `tariffs` (se renombran en D6.3 y D6.4). En Prisma los campos conservan su nombre (`tarifaResiduoId`, `tarifaVehiculoId`), así que la API no cambia |
| `tariffs_assert_basis` | Antes, tener dos tablas garantizaba el tipo de tarifa. Ahora un trigger lo exige: línea de pedido, tarifa de residuo de cliente y versión de residuo → `ITEM_UNIT`; transporte del pedido, tarifa de vehículo de cliente y versión de vehículo → `VEHICLE_TYPE` |
| `tariffs_assert_unique_item_unit` | Una sola tarifa vigente por empresa + ítem + tratamiento + unidad (antes era un índice de `tarifa_residuo`). Es un trigger diferido porque Prisma crea la tarifa y su tratamiento en pasos separados de la misma transacción. El servicio sigue validándolo antes y responde con su mensaje de conflicto |
| Borrado | Antes de borrar `tarifa_residuo` y `tarifa_vehiculo`, la migración comprueba que todo esté igual en `tariffs`. Se quitan las copias de D6.2a |
| `lib/tariff-rows.ts` (nuevo) | `itemUnitWhere` (filtro por ítem, unidad y tratamiento) y `asItemUnit` (aplana la tarifa única a `wasteTypeId` / `tratamientoId` / `measurementUnitId` de siempre) |
| Código | Los repositorios de tarifas de residuo y de vehículo, reescritos sobre `tariffs` (entregan el mismo objeto de dominio); las 4 consultas de tarifas de `waste-requests.service.ts` y las 2 de `client-tariff-generation.service.ts` (cada búsqueda por id filtra también por `basis`, como antes lo hacía tener dos tablas); `client-waste-types.adapter.ts`; `client-portal-reports.service.ts`; el conteo de referencias de tipos de residuo; 3 scripts de semilla. La IA, la web, las entidades de dominio y las rutas de la API no cambian |
| Pruebas | Cambiaron los simulacros de la base en la prueba del adaptador de residuos por cliente (1 prueba); las de dominio no se tocaron |
| Casos | `casos/lib.mjs` exporta `TARIFA_RESIDUO` y `TARIFA_VEHICULO`: la tabla vieja si existe, o su equivalente armado desde `tariffs`. Así los casos 01 a 03, 10, 11, 13, 14, 18 y 19 sirven antes y después. `casos/19` y `casos/20` ajustados. `renames-d6.sed` traduce los conteos de tarifas de la foto de datos |

**`casos/21-d6-flujo-comercial.mjs` (huella del flujo comercial).** Registra en `out/caso21-<etiqueta>.json` lo que responde la API: listas de tarifas, tarifas elegibles por residuo y por vehículo (22 pares y 21 tipos, con y sin cada cliente), tarifas asignadas a cada cliente, viajes y valor al crear una solicitud con residuos y transporte, la vista previa de cotización (pasa todas las validaciones de tarifas y se detiene en el motor de plantillas, 503) y los catálogos por cliente. Se sacó con el código de D6.2a (`antes`) y con el de D6.2b (`despues`): **185 de 185 respuestas iguales**. Lo que no se pudo probar de punta a punta es la aceptación de una cotización desde el portal: llegar a `COTIZADA` exige el motor de plantillas, que no corre aquí; queda cubierta por las pruebas de `client-tariff-generation`.

**Cierre de D6.2b, sobre la base recién restaurada con las 155 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde. API: 484 respuestas con 0 diferencias contra la foto de hoy sin `tariffId` (diferencia aprobada en D6.1); mismos estados que no son 200; en el registro de la API solo los errores esperados del correo y del motor de plantillas. Datos de control: 137 filas iguales. G7 de 41 a 37: se fueron los 4 índices únicos de `tarifa_residuo` y `tarifa_vehiculo`; sus reglas siguen en `tariffs_org_basis_name_key`, `tariffs_org_vehicle_type_key` y el trigger `tariffs_assert_unique_item_unit`. `casos/20`: 13 de 13 (agrega duplicado rechazado y tipo de tarifa equivocado rechazado en líneas y transporte); `casos/21`: 9 de 9 y huella idéntica; casos 05 a 19 en verde.
**D6.3a (2026-12-01): tarifas de cliente en una sola tabla.**

| Qué | Detalle |
|---|---|
| `client_tariffs` (nueva, núcleo) | Modelo `ClientTariff`. Empresa, cliente, tarifa (llave a `tariffs`), valor negociado y vigencia (desde/hasta), instantes en `timestamptz`. Si es de residuo o de vehículo lo dice la `basis` de la tarifa |
| Reglas | `client_tariffs_client_id_tariff_id_key`: un cliente no repite la misma tarifa (como cada tabla vieja). `client_tariffs_assert_org`: el cliente y la tarifa tienen que ser de la empresa de la fila |
| Datos | 9 asignaciones con los mismos ids: 7 de residuo y 2 de vehículo, todas de la misma empresa que su cliente y su tarifa |
| Triggers | `cliente_tarifa_residuo_sync_client_tariffs` y `cliente_tarifa_vehiculo_sync_client_tariffs` copian cada alta, cambio o borrado de las tablas viejas. Se borran en D6.3b |
| Código | Ninguno (solo el modelo nuevo en el schema) |

**Cierre de D6.3a, sobre la base recién restaurada con las 156 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde. API: 484 respuestas con 0 diferencias contra la foto de hoy sin `tariffId`; mismos estados que no son 200; en el registro solo los errores esperados del correo y del motor de plantillas. Datos de control: 137 filas iguales. G7 sigue en 37 (el único nuevo es completo, no parcial). `casos/22-d6-tarifas-cliente.mjs`: 11 de 11 (todo igual campo por campo; por la API se asigna, se reasigna con otro valor y se quita una tarifa de residuo, y se asigna y quita una de vehículo, y la tabla única las sigue; se rechazan una empresa distinta y una asignación repetida). `casos/21`: huella idéntica a la de D6.2b (185 de 185). Casos 05 a 20 en verde.

**D6.3b (2026-12-01): el código usa `client_tariffs`.**

| Qué | Detalle |
|---|---|
| Migración | Comprueba que `client_tariffs` sea igual a las dos tablas viejas, quita las copias de D6.3a, pasa las llaves `cliente_tarifa_version.cliente_tarifa_residuo_id` y `cliente_tarifa_vehiculo_id` a `client_tariffs` (mismos ids) y borra `cliente_tarifa_residuo` y `cliente_tarifa_vehiculo`. Las dos columnas del historial conservan su nombre; se juntan y renombran en D6.4 |
| `client_tariffs_assert_basis` | Antes, cada columna del historial apuntaba a su tabla. Ahora un trigger exige que la asignación de la columna de residuo sea de una tarifa `ITEM_UNIT` y la de vehículo, de una `VEHICLE_TYPE` |
| `lib/client-tariff-rows.ts` (nuevo) | `clientTariffKeys`: empresa (la del cliente), cliente y tarifa para crear una asignación |
| Código | Los dos repositorios de tarifas (asignar, listar y quitar tarifas del cliente, tarifas elegibles por cliente), `acceptQuote` del repositorio de solicitudes (guarda las tarifas negociadas al aceptar), `client-tariff-generation.service.ts` (enlaza cada versión con la asignación), `client-waste-types.adapter.ts` (residuos que puede programar el cliente), `client-portal-reports.service.ts` y 3 scripts de semilla. Cada consulta filtra por la `basis` de la tarifa, como antes lo hacía tener dos tablas. Las entidades de dominio, las rutas y las respuestas de la API no cambian |
| Pruebas | Cambiaron los simulacros de la base en la prueba del adaptador de residuos por cliente; las de dominio no se tocaron |
| Casos | `casos/lib.mjs` exporta `CLIENTE_TARIFA_RESIDUO` y `CLIENTE_TARIFA_VEHICULO` (tabla vieja si existe, o su equivalente desde `client_tariffs`); los casos 01 a 03, 10, 11, 13, 14, 18 y 21 los usan |

**Hallazgo H14 otra vez, corregido en D6.3b: la auditoría de tarifas perdía el detalle de cambios desde D6.2b.** `AuditInterceptor` buscaba los modelos `tarifaResiduo` / `tarifaVehiculo`, que desaparecieron en D6.2b. Desde entonces, editar una tarifa guardaba solo lo enviado (`body`) en vez de los cambios (`changes`), y borrarla guardaba el resultado en vez de cómo estaba (`before`). No cambiaba la API, por eso no lo vieron los controles. Arreglo: `TarifaResiduo` y `TarifaVehiculo` se buscan en `tariff`, y `flattenTariff` (en `audit-diff.ts`) devuelve la fila con la forma de antes (`wasteTypeId`, `tratamientoId`). Lo comprueba `casos/23`.

**Hallazgo H15 (aparte de la migración), corregido el 2026-12-01 por decisión del dueño:** `PATCH /api/tarifas-residuo/:id` y `PATCH /api/tarifas-vehiculo/:id` con solo algunos campos ponían `annualIncreasePercent` en 0 **y `status` en `ACTIVA`** (una tarifa inactiva se reactivaba), porque el esquema de actualización era `create…Schema.partial()` y zod 4 sigue aplicando los `default()`. Lo destapó la auditoría arreglada en D6.3b. La pantalla de tarifas no lo sufría porque siempre envía el formulario completo.

**Corrección de H15.** Nueva ayuda `patchSchemaOf` en `@repo/shared` (`lib/patch-schema.ts`): arma el esquema de edición a partir del de creación quitando los valores por defecto y volviendo todo opcional, así lo que no llega queda como estaba. `updateTarifaResiduoSchema` y `updateTarifaVehiculoSchema` la usan. No cambian la forma de las peticiones ni de las respuestas, ni los tipos que usa la web. Prueba nueva `tarifa-update.schema.spec.ts` (4 pruebas: solo vienen los campos enviados, se siguen validando, la creación conserva sus valores por defecto). `casos/23` agrega 2 comprobaciones (editar solo el valor no cambia el incremento; editar una tarifa inactiva no la reactiva): con el código viejo fallaban las dos (incremento 10 → 0, tarifa reactivada) y con la corrección pasan; ya no hace falta que el caso arregle el incremento por SQL, pero sigue dejando las tarifas como estaban. Cierre sobre base recién restaurada: 85 suites y 1043 pruebas en verde; API 484 respuestas con 0 diferencias; 137 filas iguales; huellas de los casos 21 y 23 iguales; `casos/23` 12 de 12; casos 05 a 22 en verde.

**Ediciones parciales en los demás esquemas (2026-12-01, pedido del dueño; incluye H12).** Se probó cada esquema de edición de `@repo/shared` con un cuerpo vacío: 11 rellenaban valores por defecto. Los graves: rutas fijas (`crew: []` borraba la tripulación), tipos de parámetro (`attributeDefinitions: []` borraba los atributos), parámetros (`active: true` y `attributes: {}`), clientes (17 campos: ciudad, departamento, país, contacto, mora, estado de crédito, tolerancia…), tipos de residuo (H12: peligroso, ordinario y bloqueo de unidad a `false`); y áreas, zonas, sitios de disposición, básculas y tratamientos (`active: true`, reactivaban). En la web solo lo sufría la pantalla de documentos para firma de la cotización (edita un parámetro enviando solo nombre y atributos, así que un documento inactivo se reactivaba); los demás formularios envían todo.

| Qué | Detalle |
|---|---|
| Esquemas | Los 10 en uso pasan a `patchSchemaOf(...)`: área, cliente, sitio de disposición, ruta fija (con su `superRefine`), parámetro, tipo de parámetro, báscula, tratamiento, tipo de residuo y zona. Se borra `updateTariffSchema` (tarifas genéricas viejas, nadie lo usaba). El código del servidor ya ignoraba lo que no llega (`if (dto.crew)`, `if (dto.attributeDefinitions)`, `attributes: dto.attributes ?? undefined`) |
| Prueba que vigila | `apps/api/src/lib/update-schemas.spec.ts`: recorre todos los `update…Schema` exportados por `@repo/shared` y falla si alguno rellena campos con un cuerpo vacío (los que exigen campos no aplican); más las 4 ediciones graves. 42 pruebas |
| `casos/24-ediciones-parciales.mjs` | Por la API real: editar solo el nombre conserva la tripulación de una ruta fija, los atributos de un tipo de parámetro (creado para la prueba), el estado inactivo y los atributos de un parámetro, la ciudad, mora y crédito de un cliente, la marca de peligroso de un tipo de residuo, y el estado inactivo de un área (creada para la prueba). Con el código viejo fallaban las 6 (tripulación 2 → 0, atributos 2 → 0, parámetro reactivado, ciudad borrada, peligroso → `false`, área reactivada); con la corrección pasan las 6 |

Cierre sobre base recién restaurada: 86 suites y 1085 pruebas en verde; API 484 respuestas con 0 diferencias; 137 filas iguales; huellas de los casos 21 y 23 iguales; `casos/24` 6 de 6; casos 05 a 23 en verde; API y web compilan. H12 queda corregido.

**`casos/23-d6-aceptacion-cotizacion.mjs` (aceptación de punta a punta).** Llegar a `COTIZADA` exige el motor de plantillas, así que en la base de pruebas se pone por SQL una solicitud del cliente del portal en `COTIZADA`, con valores negociados de residuo y de transporte, y el cliente la acepta por la API real del portal. Revisa: la solicitud queda `PROGRAMADA`; las dos tarifas negociadas quedan en `client_tariffs`; se registran la generación (en `PENDIENTE_REVISION`, porque no hay cotización ni contrato generados) y una versión por tarifa enlazada con su asignación; la auditoría registra las dos tarifas negociadas; y la auditoría de tarifas guarda de cuánto a cuánto cambió el valor. Escribe `out/caso23-<etiqueta>.json`. Con el código de D6.3a (`antes`) y con el de D6.3b (`despues`), sobre base recién restaurada: iguales salvo la hora del momento de la aceptación.

**Cierre de D6.3b, sobre la base recién restaurada con las 157 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde. API: 484 respuestas con 0 diferencias contra la foto de hoy sin `tariffId`; mismos estados que no son 200; en el registro solo los errores esperados del correo y del motor de plantillas (y el aviso de auditoría de `organizationFleetSettings`, que sale desde D3). Datos de control: 137 filas iguales. G7 sigue en 37: se fueron los 2 únicos completos de las tablas viejas, que no estaban en G7; su regla sigue en `client_tariffs_client_id_tariff_id_key`. `casos/21`: huella idéntica (185 de 185). `casos/22`: 14 de 14 (agrega tablas viejas borradas, historial enlazado y versión de residuo con asignación de vehículo rechazada). `casos/23`: 9 de 9. Casos 05 a 20 en verde.

**D6.4 (2026-12-01): historial de tarifas de cliente en inglés y sobre las tablas únicas.**

Decisiones del dueño: una sola fase, porque ninguna ruta de la API lee estas tablas (la pantalla de revisión del comercial no existe todavía) y solo un repositorio las escribe al aceptar una cotización; el tratamiento queda como columna del historial (foto congelada, vacía en tarifas que no son de residuos); los estados `GENERADA` / `PENDIENTE_REVISION` no cambian (como P3).

| Qué | Detalle |
|---|---|
| `client_tariff_generations` | Antes `cliente_tarifa_generacion` (14 filas, mismos ids). `order_id` (antes `waste_request_id`, único), `quote_document_id`, `contract_document_id`, `signed_contract_document_id`, vigencia del contrato, `status` (enum renombrado a `ClientTariffGenerationStatus`, mismos valores), `pending_items` (antes `pendientes`), `source`, `actor_user_id`, `created_at` en `timestamptz` |
| `client_tariff_versions` | Antes `cliente_tarifa_version` (23 filas, mismos ids). `tarifa_residuo_id` + `tarifa_vehiculo_id` → `tariff_id` (obligatoria); `cliente_tarifa_residuo_id` + `cliente_tarifa_vehiculo_id` → `client_tariff_id`; `tipo`, su CHECK y el enum `ClienteTarifaTipo` se borran (lo dice la `basis` de la tarifa); foto de la tarifa en `item_type_id`, `treatment_id`, `measurement_unit_id`, `vehicle_type_id`; `list_value`, `negotiated_value`, `agreed_value`; vigencia; reemplazo (`superseded_at` en `timestamptz`, `superseded_by_id`) |
| Reglas | Con una sola columna ya no hacen falta los triggers de tipo de D6.2b y D6.3b en el historial (se borran con la tabla, y la función `client_tariffs_assert_basis`). Nuevo `client_tariff_versions_assert_assignment`: la asignación enlazada tiene que ser del mismo cliente y la misma tarifa que la versión (antes nada lo exigía; los datos ya lo cumplían) |
| Migración | Crea las tablas nuevas, copia, comprueba campo por campo que todo esté igual (incluido que la `basis` de la tarifa corresponda al `tipo` viejo), borra las viejas y después crea índices y llaves |
| Código | Solo `prisma-client-tariff-generation.repository.ts`: escribe en las tablas nuevas y devuelve la entidad de dominio de siempre (`tipo`, `tarifaResiduoId`, `clienteTarifaResiduoId`…, calculados desde la `basis` de la tarifa). El reemplazo de versiones anteriores busca por cliente + tarifa. Además, los nombres de las relaciones en el schema |
| Casos | `casos/lib.mjs` exporta `CLIENTE_TARIFA_GENERACION` y `CLIENTE_TARIFA_VERSION` (tabla vieja si existe, o su equivalente con las columnas de antes); `casos/22` y `casos/23` los usan. `renames-d6.sed` cuenta el historial en `client_tariff_versions` |

**Cierre de D6.4, sobre la base recién restaurada con las 158 migraciones:** `migrate diff` vacío. 84 suites y 1039 pruebas en verde (ninguna tocada). API: 484 respuestas con 0 diferencias contra la foto de hoy sin `tariffId`; mismos estados que no son 200; en el registro solo los errores esperados del correo y del motor de plantillas, y ningún aviso de la generación de tarifas. Datos de control: 137 filas iguales. G7 de 37 a 36: se fue `cliente_tarifa_version_tarifa_check` (la regla queda en que `tariff_id` es una sola columna obligatoria). `casos/23`: 10 de 10 (agrega: cada tarifa del cliente queda con una sola versión vigente y las anteriores cerradas el día antes) y huella igual a la de D6.3b salvo la hora de la aceptación; la aceptación reemplazó una versión anterior (de 5 a 6 reemplazadas). `casos/22`: 14 de 14 (ahora rechaza enlazar una versión con la asignación de otra tarifa). `casos/21`: huella idéntica. Casos 05 a 20 en verde.

**Con D6.4 se cierra D6 (tarifas).** Quedan para después la liquidación y los cobros (P2) y el hallazgo H15.

## 6. Cada dominio se cierra así

1. Restaurar el dump de QA limpio.
2. Aplicar todas las migraciones hasta el dominio actual.
3. Correr el cuadre (7.1): **diferencia cero**.
4. `pnpm test`: **todo en verde**.
5. Foto de la API (7.3): **sin diferencias**, salvo las que estén aprobadas y anotadas.
6. Recorrido manual de los flujos que toca el dominio (7.4).
7. Commit del dominio. El siguiente dominio no se empieza hasta cerrar este.

## 7. Controles

### 7.1 Cuadre de datos (`scripts/modelo-estandar/reconcile.sql`)

| Control | Antes | Después |
|---|---|---|
| Conteo por tabla y estado | `WasteRequest` por `status`, `ScheduledService` por `status`, `DisposalTrip` por `status`… | Lo mismo sobre `order`, `trip_stop`, `weighing`… |
| Id conservados | Lista de ids viejos | Todos existen en la tabla nueva (0 faltantes) |
| Kg netos por cliente y mes | `sum(DisposalTripEntry.allocatedNetWeight)` | `sum(trip_stop_line.allocatedWeightKg)` |
| Kg pedidos y entregados por solicitud | `WasteRequest.requestedKg / deliveredKg` | `order.requestedKg / fulfilledKg` |
| Total por liquidación | `sum(LiquidationLine.amount)` | `sum(charge.amount)` |
| Consecutivos | `max` de folio, servicio, tiquete, propuesta | `sequence_counter.lastValue` |
| Huérfanos | — | 0 FK rotas en tablas nuevas |

### 7.2 Pruebas

- **Dominio (80 specs):** no se modifican. Si una falla, el error está en la migración, no en la prueba.
- **Repositorios:** pruebas nuevas de integración contra `postgres-estandar` para cada repositorio reescrito.

### 7.3 Foto de la API (`scripts/modelo-estandar/api-snapshot.ts`)

Se llaman los GET clave con los mismos datos, antes y después, y se comparan los JSON. Por ejemplo:
`waste-requests`, `waste-requests/:id`, `route-schedule/week`, `weighing/trips`, `weighing/trips/:id/detail`,
`driver-portal/services/today`, `liquidations/:id`, `client-portal/weighings/:tripId`, `client-portal/services/:id`, `delivery-proposals`.

### 7.4 Recorrido manual

Los 10 flujos: solicitud, avance, programación, ventanas, propuestas, conductor, báscula, liquidación, tarifas, portal y Siesa. Más los QR de tiquetes viejos y las fotos viejas.

## 8. Riesgos

| Riesgo | Mitigación |
|---|---|
| A la copia de QA le faltan casos reales | F0.3 lo detecta; los casos que falten se crean a mano antes de la foto inicial |
| Choque con `feat/liquidacion-clientes` | D1 a D5 no tocan liquidación; F6.0 mezcla antes de D6 |
| Formas raras en columnas Json (`Vehicle.documents`, `contractVehicles`, `checklist`) | Inventario de formas en F0.3; lo que no se pueda migrar se reporta, no se descarta en silencio |
| Se pierden índices parciales o CHECK | F1.4 los inventaría; G7 lo controla |
| Nombres de acciones en `AuditLog` (`disposalTrip.*`) | Los registros viejos no se tocan; las acciones nuevas mantienen el mismo nombre en esta etapa |
| `prisma migrate` genera DROP + CREATE en lugar de RENAME | Las migraciones de renombre se escriben o revisan a mano (`--create-only`) |
| Tipos generados del frontend (`routeTree.gen.ts`, `@repo/shared`) | No cambian, porque la API no cambia |

## 9. Volver atrás

- **Base de pruebas:** restaurar el dump (`pg_restore --clean`).
- **Rama:** cada dominio es un commit aparte; se revierte el commit.
- **Producción:** fuera de este plan. Se hace solo cuando D1 a D6 estén cerrados en pruebas, con respaldo completo y ventana acordada.

## 10. Decisiones abiertas

| # | Pregunta | Por qué importa |
|---|---|---|
| P1 | ¿La copia de QA tiene datos sensibles que haya que enmascarar? | Define si F0.2 necesita un paso de anonimizado |
| P2 | ✅ Respondida el 2026-12-01: la liquidación (`feat/liquidacion-clientes`) es por ahora un módulo de estudio y no se mezcla pronto. D6 no la espera; cuando se decida, se monta sobre el modelo estándar | Bloqueaba el inicio de D6 |
| P3 | ¿Los estados de `WasteRequest` pasan ya a los estados genéricos de `Order`, o en una etapa posterior? | Cambiarlos ahora toca el portal y la API (rompe G2) |
| P4 | ✅ Respondida el 2026-11-29 (M4 de `mapa-tablas.md`): las columnas pasan a inglés y snake_case en el mismo paso, dentro de cada dominio | Cambiar columnas multiplica el tamaño de las migraciones de renombre |
| P5 | Las credenciales de Siesa siguen en variables de entorno, compartidas: si dos organizaciones activan Siesa, ambas leen la **misma** compañía de Siesa. ¿Hace falta que cada organización tenga sus propias credenciales (guardadas cifradas)? | Solo importa si otra empresa usa Siesa con otra compañía |
| P6 | Si una organización que ya tiene clientes activa Siesa después, sus clientes ya están "verificados" y no esperan a ser creados en Siesa. ¿Hay que marcarlos como pendientes al activarlo? | Define la pantalla o el proceso de activación |
