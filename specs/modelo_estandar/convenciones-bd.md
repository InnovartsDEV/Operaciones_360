# Estándar de base de datos · Operations360

Reglas que cumple toda tabla del modelo estándar. Una tabla nueva las cumple desde el primer día.
Una tabla existente las cumple cuando se migra su dominio (D2 a D6 del [plan](plan.md)), no antes.

Estado medido sobre `schema.prisma` y la base de pruebas, 2026-11-27: 77 modelos de negocio y 25 enums.

## 1. Empresa dueña de cada fila (multiempresa)

Es la regla más importante: con varias empresas, ninguna fila puede quedar sin dueña ni apuntar a una empresa que no existe.

| Regla | Hoy |
|---|---|
| Toda tabla de negocio tiene `organization_id uuid NOT NULL` | 55 de 77 la tienen. Las 22 restantes son tablas hijas (líneas, fotos, teléfonos…) que dependen de su tabla padre |
| `organization_id` es **UUID** | ✅ Todas desde D1.7 (antes, 50 lo guardaban como `text`) |
| `organization_id` tiene **llave foránea** a `organization`, con `ON DELETE RESTRICT` | ✅ Todas desde D1.7. Las 3 tablas de configuración de D1 (`organization_module`, `organization_integration`) y `member`/`invitation` usan `CASCADE`, porque no existen sin la empresa |
| Toda restricción única de negocio **incluye `organization_id`** | ❌ `clients.document` es única en toda la base (H8). `service_number` ya se corrigió en D1 |
| Las consultas por empresa tienen índice que **empieza por `organization_id`** | Parcial |

**Tablas hijas:** heredan la empresa de su padre y no repiten `organization_id`, salvo que se consulten solas por empresa (por ejemplo, las líneas de liquidación). En ese caso lo llevan con llave foránea.

## 2. Nombres

| Elemento | Regla | Ejemplo | Hoy |
|---|---|---|---|
| Modelo de Prisma | Inglés, singular, PascalCase | `ItemType`, `Driver` | 15 en español (`TipoResiduo`, `TarifaResiduo`…), 2 en plural (`Drivers`, `ConfiguracionEjes`; ya son `Driver` y `AxleConfiguration`) |
| Tabla | snake_case, **en plural** (E1), con `@@map` | `item_types` | 61 en plural y 16 en singular |
| Columna | snake_case con `@map`; en el código, camelCase | `service_date` ↔ `serviceDate` | Bien: 874 de 878. Faltan 4 de `UserPreference` |
| Llave foránea | `<entidad>_id` | `vehicle_id` | Bien |
| Booleano | `is_` / `has_` / `requires_` | `is_active`, `requires_exit_weighing` | Mezclado: `active` en 12 tablas, `isActive` en 5 |
| Fecha y hora de un evento | `<verbo>_at` | `confirmed_at`, `unloaded_at` | Bien |
| Fecha de negocio sin hora | `<nombre>_date` | `service_date` | Bien |
| Enum (tipo) | Inglés, PascalCase, singular | `TripStatus` | Bien |
| Enum (valores) | Inglés, SCREAMING_SNAKE_CASE; la API traduce (E2) | `IN_PROGRESS` | 12 de 25 en español |
| Errores de escritura | Se corrigen al migrar | `deparment` → `department` | 2 |

**Excepción fija:** las tablas de better-auth (`users`, `session`, `account`, `organization`, `member`, `invitation`, `verification`, `two_factor`) conservan los nombres que exige la librería.

## 3. Llave primaria

- `id uuid` con valor por defecto `uuidv7()`: es ordenable por tiempo y no expone un consecutivo. Hoy lo usan 71 de 77.
- Ninguna tabla usa como llave primaria un dato de negocio (placa, NIT, folio). Esos datos van como restricción única por empresa.
- Los contadores viejos (`folio_counters` y demás) se reemplazaron por `sequence_counters` y se borraron el 2026-12-02 (contracción de D1).
- **Los ids de filas existentes nunca cambian** al migrar (garantía G1: QR de tiquetes, enlaces del portal, fotos).

## 4. Columnas comunes

| Columna | Dónde | Regla |
|---|---|---|
| `created_at` | Todas | `NOT NULL DEFAULT now()`. Faltan en 17 tablas |
| `updated_at` | Todas, salvo registros que nunca cambian (historial, evidencias, bitácoras) | `@updatedAt`. Faltan en 31 |
| `deleted_at` | Solo **catálogos y maestros** que otras tablas referencian (clientes, vehículos, conductores, ítems, ubicaciones) | Borrado lógico. Hoy en 20 tablas |
| `is_active` | Los mismos maestros | **Distinto de borrar**: inactivo = no se ofrece para lo nuevo, pero sigue visible en lo histórico. Hoy 15 tablas tienen las dos cosas, con nombres mezclados |
| `created_by` / `updated_by` | No como regla general | Quién cambió qué queda en `audit_logs`. Solo se agrega una columna cuando el negocio la muestra (`approved_by`, `closed_by`) |

**Los documentos transaccionales no se borran.** Viajes, pesajes, liquidaciones y cobros se anulan con un estado (`CANCELLED`, `VOID`), no con `deleted_at`.

**Lo histórico no depende de lo borrado:** un registro con borrado lógico sigue resolviéndose en lo histórico. Hoy esto falla en el detalle de báscula cuando se borra un vehículo (H1).

## 5. Tipos de dato

| Dato | Tipo | Hoy |
|---|---|---|
| Dinero | `numeric(14,2)` | Usado 17 veces. Hay 12 en `(12,2)`, que se unifican al migrar |
| Peso (kg) | `numeric(12,2)` | Bien |
| Cantidad con unidad variable (litros, galones, unidades) | `numeric(14,4)` | ✅ Las 6 columnas (2026-12-03) |
| Porcentaje (IVA, tolerancia, incremento) | `numeric(5,2)` | Bien (6) |
| Cantidades y pesos **nunca** en `Float` | — | ✅ `estimated_load` es `numeric(12,2)` (2026-12-03) |
| Coordenadas | `double precision` (`Float`), siempre en par `lat` / `lng` | Bien |
| Fecha de negocio (día del servicio, vigencias) | `date` (`@db.Date`) | Bien (34) |
| Hora del día (franja, hora de recogida) | Texto `HH:mm` con `CHECK` (cambia el 2026-12-03: Prisma entrega `time` como `Date` y obligaba a tocar unos 35 archivos) | ✅ 10 columnas con `CHECK` |
| Instante (evento) | `timestamptz(3)` (E3) | ✅ Todas, también las de better-auth (2026-12-03). La base y las conexiones siguen en UTC; las pantallas muestran `America/Bogota` |
| Días de la semana | Arreglo de un enum `Weekday` (`MON`…`SUN`) | Hoy `String[]` con "Lun", "Mar"…, en español y sin validar |
| Lista de ids (`delivery_vehicle_ids`) | Tabla intermedia con llave foránea | ✅ `order_client_delivery_vehicles` (S5, 2026-12-03) |
| Correos de notificación | Tabla de contactos o `String[]` validado | Se decide en D2 |

## 6. JSON

Se permite **solo** para:

- configuración propia de una empresa (`organization_module.config`, `organization_integration.config`);
- atributos definidos por la empresa (`parameters.attributes`, `item_types.attributes`);
- fotos de datos que no cambian (respuesta del checklist, copia de lo que se cotizó).

Nunca para datos que se filtran, se suman o se relacionan. Hoy rompen esta regla:

- `vehicles.documents` → tabla `resource_documents` (D3);
- ✅ `waste_requests.contract_vehicles` → filas en `order_contract_vehicles` (2026-12-03). Quedan como texto, porque son copia de lo firmado y pueden no estar en la flota.

Cumplen la regla, porque son fotos de datos que no cambian: `route_departures.crew` y los `checklist` de las salidas.

## 7. Enum o catálogo

| Usa enum cuando… | Usa catálogo (`parameters`) cuando… |
|---|---|
| El código toma decisiones con el valor (estados, tipo de parada, origen del dato) | Cada empresa define sus propios valores (tipos de vehículo, unidades, tipos de documento, motivos de no recolección) |
| Agregar un valor exige programar | Agregar un valor es configuración |

## 8. Llaves foráneas y borrado

| Relación | `ON DELETE` |
|---|---|
| Por defecto | `RESTRICT` |
| Hijo que no existe sin su padre (líneas de un pedido, paradas de una ruta, fotos de una parada) | `CASCADE` |
| Referencia opcional que puede desaparecer (conductor sugerido, ventana de entrega) | `SET NULL` |

Hoy: 76 `Restrict`, 33 `SetNull`, 20 `Cascade` y **6 relaciones sin regla explícita**, que hay que definir.
Toda llave foránea tiene índice.

## 9. Migraciones

- Expandir → cambiar → contraer, por dominio ([plan](plan.md) §4).
- Los renombres se escriben a mano (`prisma migrate dev --create-only`), para que Prisma no haga `DROP` + `CREATE`.
- La copia de datos va en SQL dentro de la misma migración y conserva los ids.
- Cada migración se ensaya con `scripts/modelo-estandar/reset.ps1` y pasa los controles del plan §6.
- El SQL escrito a mano en el código (11 archivos) se actualiza en el mismo commit que el renombre (F1.6).

## 10. Decisiones

Aprobadas por el dueño el 2026-11-27.

| # | Decisión | Elegido | Cómo se aplica |
|---|---|---|---|
| E1 | Tablas en plural o en singular | **Plural** | Lo que ya domina (61 de 77). Las tablas en singular, incluidas las 3 creadas en D1, se renombran al migrar su dominio |
| E2 | Idioma de los valores de los enums | **Inglés en la base, traducción en la API** | La API sigue entregando los valores actuales (G2). La traducción vive en una capa de mapeo, no en los controladores |
| E3 | Instantes con o sin zona horaria | **`timestamptz`** (`@db.Timestamptz(3)`) | Las tablas nuevas lo usan desde ya. Las existentes se cambian tabla por tabla al migrar cada dominio, convirtiendo desde UTC |
| E4 | `organization_id` de `text` a `uuid` con llave foránea | **Migración aparte, ya** (D1.7) | ✅ Hecho: 50 tablas cambian de tipo y 52 ganan llave foránea con `ON DELETE RESTRICT`. No toca la API |
