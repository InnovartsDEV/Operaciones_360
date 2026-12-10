# Código estándar · TMS multiempresa con POM y YMS

Propuesta del 2026-12-07. Decisiones del dueño del mismo día en §7. Residuos: opción a (servicio propio `waste/`). Orden aprobado.

## 1. Qué resuelve

La base de datos ya es estándar (D0 a D6, solicitudes S1 a S6). El código no: sigue organizado como "Bioger 360 + programación de rutas", con textos, configuración y reglas de Bioger repartidos.
Meta: el mismo código sirve a cualquier empresa, y cada una prende lo que usa:

| Producto | Qué es | Hoy vive en |
|---|---|---|
| **TMS** (núcleo) | Clientes, productos, tarifas, flota, conductores, rutas fijas, viajes y paradas, programación, portal del conductor | `route-scheduling/` + partes de `bioger-360/` y `parameters/` |
| **POM** (pedidos) | Solicitud del cliente: captura, cartera, cotización, contrato, aceptación, portal del cliente | `bioger-360/waste-requests`, `client-portal`, `siesa` |
| **YMS** (patio) | Citas y ventanas de recibo, propuestas de entrega, entrada y salida de planta, báscula, descargue | `bioger-360/delivery-proposals`, `route-scheduling/disposal-trips`, `weighing-settings`, `parameters/scales` |
| **Residuos** (extensión de industria) | Tratamientos, celdas, generadores, NUAP, perfiles de residuo | Mezclado en todos los anteriores |

Son parecidos porque comparten las mismas tablas: un pedido (POM) genera paradas de viaje (TMS) que llegan a un patio (YMS).

## 2. Lo que se midió hoy

| Hallazgo | Detalle |
|---|---|
| Carpetas por cliente, no por producto | `bioger-360/` (21.500 líneas) contiene POM, clientes, tarifas, tratamientos, Siesa y citas de entrega. `route-scheduling/` (21.900) contiene TMS y patio |
| Textos de Bioger | 11 en la API (p. ej. "Solo se pueden programar vehículos activos de Bioger", tiquete de báscula con "PARQUE AMBIENTAL BIOGER"), 20 en la web (portal: "Bioger revisará…") |
| Valor `'bioger'` en código | Filtro de dueño de flota `owner === 'bioger'` en vehículos, conductores, IA y web |
| Configuración de una sola empresa | `CLIENT_PORTAL_ORG_SLUG` (el autorregistro solo crea clientes en una empresa), 13 variables `SIESA_*` compartidas (P5), códigos de plantilla `COTIZACION_PAB`/`CONTRATO_*` fijos |
| Aislamiento por empresa | Manual: cada consulta pasa `organizationId`. 20 consultas buscan solo por `id` (revisar una por una si después comparan la empresa) |
| Catálogo de módulos | `TMS_CORE`, `WEIGHING`, `WASTE`, `CUSTOMER_PORTAL`, `BILLING`, `CARRIER_SETTLEMENT`. No hay módulo para pedidos ni para patio: solicitudes es `TMS_CORE` desde S6 |
| Web | 56 rutas planas; solo `features/scheduling` sigue el patrón por funcionalidad |

## 3. Estructura destino

API (`apps/api/src/modules/`):

```
core/            organizaciones, módulos, miembros, roles, auditoría, parámetros, áreas, zonas
tms/             clients, items (productos), tariffs, fleet (vehículos, conductores, transportadoras),
                 routes (rutas fijas), trips (viajes, paradas, programación), driver-portal, availability
pom/             orders (solicitudes), quotes (cotización y contrato), credit (cartera), customer-portal
yms/             receiving (ventanas y citas), delivery-proposals, gate (entrada y salida), weighing, scales
waste/           servicio de residuos, al nivel de pom y yms: tratamientos, celdas, generadores, perfiles de residuo, reglas de residuos de solicitudes y báscula
integrations/    siesa, template-engine
```

Reglas de dependencia (las mismas de hoy entre `route-scheduling` y `bioger-360`, generalizadas):
- `core` no importa nada de los demás.
- `tms` solo importa `core`. `pom` y `yms` importan `tms` y `core`, nunca entre sí: se hablan por puertos.
- `waste/` e `integrations/*` se enchufan por puertos; nadie los importa directo. Si entra otra industria, es otro servicio al mismo nivel.
- Una prueba de arquitectura (como la de SQL de F1.6) falla si alguien rompe estas reglas.

Web (`apps/web/src/features/`): las mismas carpetas, cada una con `api/`, `components/`, `routes` delgadas.

### 3.1 Servicios POM y YMS (K-A)

Cada servicio se prende solo, sin arrastrar a los demás. `TMS_CORE` siempre está prendido.

| Producto | Servicio | Qué prende |
|---|---|---|
| POM | Solicitudes | Captura de pedidos internos |
| POM | Cotización y contrato | Cotizar, generar documentos, aceptar |
| POM | Cartera | Revisión de crédito antes de avanzar (con Siesa u otra fuente) |
| POM | Portal del cliente | El cliente crea, consulta y responde sus pedidos |
| YMS | Citas y ventanas de recibo | Agenda de llegadas a la planta |
| YMS | Propuestas de entrega | El cliente propone cuándo llega |
| YMS | Portería | Entrada y salida de planta |
| YMS | Báscula | Pesaje (hoy `WEIGHING`) |

Regla de no bloqueo: cuando un servicio usa algo de otro que está apagado, lo omite y sigue. Ejemplos:
- Solicitudes sin Cotización: el pedido pasa directo a programación.
- Solicitudes sin Cartera: no se revisa crédito y el pedido no se bloquea por eso.
- Portería sin Báscula: se registra entrada y salida sin peso.
- Báscula sin Citas: se pesa al que llegue.

Técnicamente es el mismo patrón de puertos opcionales que ya usa programación (`@Optional()`): el servicio apagado no entrega su adaptador, o entrega uno vacío.

### 3.2 Diseño de C4 (2026-12-07, aprobado con cambios, hecho: TRASPASO item 51)

Decisiones del dueño: (1) sin Cotización, `PENDIENTE` → `PROGRAMADA` a mano, sí. (2) En vez de registrar la aceptación a mano: portal de clientes por defecto. El portal viene prendido en toda empresa (también las nuevas), prender Cotización prende el portal, y al cotizar a un cliente sin cuenta se le crea el acceso y se le envía la invitación (antes: error 409). (3) Citas de entrega sigue exigiendo Residuos; se generaliza en C7.

**Servicios del catálogo** (nuevos en negrita; los demás ya existen):

| Producto | Código | Nombre en pantalla | Qué cubre hoy en el código |
|---|---|---|---|
| TMS | `TMS_CORE` | Transporte | Clientes, productos, tarifas, flota, rutas, programación, portal del conductor (siempre prendido) |
| POM | **`ORDERS`** | Solicitudes | Rutas `waste-requests` (crear, editar, documentos, avisos, programar). Hoy cuelgan de `TMS_CORE` |
| POM | **`QUOTES`** | Cotización y contrato | Previsualizar y enviar cotización, motor de plantillas, aceptación o rechazo del cliente |
| POM | **`CREDIT_CHECK`** | Cartera | Revisión de cartera antes de avanzar (hoy depende solo de tener Siesa conectado) |
| POM | `CUSTOMER_PORTAL` | Portal de clientes | Sin cambio |
| YMS | **`RECEIVING`** | Citas de entrega | Propuestas de entrega del cliente y ventanas de recibo. Hoy cuelgan de `WASTE` |
| YMS | `WEIGHING` | Báscula | Sin cambio |
| Residuos | `WASTE` | Residuos | Sin cambio |
| Finanzas | `BILLING`, `CARRIER_SETTLEMENT` | Sin cambio | Sin cambio (aún sin funciones) |

Portería y citas de muelle no existen hoy como función: no se crea un interruptor vacío. Se agregan en C7.

**Reglas de no bloqueo** (cuando un servicio que se usa está apagado):

| Situación | Qué pasa |
|---|---|
| Solicitudes sin Cotización | No se ofrece cotizar; el pedido pasa de `PENDIENTE` a `PROGRAMADA` a mano (transición nueva, solo sin `QUOTES`) |
| Solicitudes sin Cartera | No se consulta cartera; ningún pedido se bloquea por cartera, igual que hoy sin Siesa |
| Cartera sin Siesa conectado | Sin fuente de cartera: se comporta como Cartera apagada |
| Cotización sin Portal | No pasa: prender Cotización prende el portal. Cliente sin cuenta al cotizar: se le crea el acceso y se le invita (antes: 409) |
| Citas sin Solicitudes o sin Residuos | Citas exige `RECEIVING` y `WASTE` hasta C7; sin ellos la pantalla no aparece |
| Báscula sin Citas | Se pesa al que llegue (ya funciona así) |
| Programación sin Solicitudes | Servicios puntuales y rutas fijas, sin pedido (ya funciona así) |

**Empresas actuales:** se les prenden los servicios nuevos que equivalen a lo que ya usan (todas las que tienen `TMS_CORE` reciben `ORDERS`, `QUOTES` y `CREDIT_CHECK`; las que tienen `WASTE` reciben `RECEIVING`). Las que tengan `QUOTES` reciben también `CUSTOMER_PORTAL`. Nadie pierde nada. Las empresas nuevas nacen con `TMS_CORE` y `CUSTOMER_PORTAL`.

**Permisos:** `wasteRequest` pasa a `ORDERS`; las acciones de cotizar y negociar tarifa a `QUOTES`; `decideCartera` a `CREDIT_CHECK`; `deliveryProposal` a `RECEIVING`.

**Pantallas:** la configuración de la organización agrupa los servicios por producto (Transporte, Solicitudes, Patio, Residuos). En solicitudes se esconden los botones de cotizar sin `QUOTES` y aparece "Programar" directo.

**Pruebas:** un caso nuevo prende y apaga cada servicio en una empresa de prueba y comprueba cada regla de la tabla; BIOGER con todo prendido debe dar lo mismo que hoy (casos 05 a 41).

### 3.3 Diseño de C2 (2026-12-07, aprobado, hecho: TRASPASO item 52)

Decisiones del dueño: (1) sin transición: todo es local; las credenciales de cada servidor las configura el dueño después, así que el código ya no lee las 9 variables `SIESA_*` de conexión. (2) Empresa sin plantillas: la cotización se bloquea con un mensaje que pide configurarlas, y la integración con el motor de plantillas queda completa (abajo). (3) Solo el superadmin edita Siesa y plantillas.

**a) Portal de autorregistro por empresa**
- Hoy: `POST /api/client-portal/register` crea clientes solo en la empresa de `CLIENT_PORTAL_ORG_SLUG`.
- Nuevo: enlace por empresa `/portal/registro/<slug>` en la web y `POST /api/client-portal/organizations/<slug>/register` en la API. Una ruta pública devuelve nombre y logo de la empresa para la página. Si la empresa no existe o no tiene Portal de clientes: 404.
- El enlace viejo `/portal/registro` sigue funcionando con `CLIENT_PORTAL_ORG_SLUG` (BIOGER), para no romper enlaces ya enviados.
- Error encontrado: al registrarse, el documento se busca en **todas** las empresas. Un cliente de BIOGER no podría registrarse en otra empresa, y la respuesta deja ver que el documento existe en otra. Se corrige: solo se busca en la empresa del enlace.

**b) Credenciales de Siesa por empresa (P5)**
- Hoy: 9 variables `SIESA_*` (URL, compañía, ConniKey, ConniToken, consultas, campo NIT, tiempo de espera) valen para todas las empresas. Las 4 que eligen implementación (`SIESA_AUTH_STRATEGY`, `SIESA_HTTP_CLIENT`, `*_GATEWAY`) siguen globales.
- Nuevo: se guardan en `organization_integrations.config` de cada empresa. ConniKey y ConniToken van cifrados (AES-256-GCM) con una llave nueva del servidor, `INTEGRATIONS_SECRET_KEY`. La pantalla nunca muestra los secretos, solo "••••••", como la llave del agente de báscula.
- Las consultas a Siesa reciben la empresa (hoy no la reciben) y leen su configuración.
- Pantalla: en Configurar organización (superadmin), sección "Siesa": activar o desactivar, y los campos de conexión.

**c) Plantillas de cotización y contrato por empresa**
- Hoy: códigos fijos `COTIZACION_PAB`, `CONTRATO_CICLO_COMPLETO`, `CONTRATO_DISPOSICION_FINAL` con sus series (`COT-`, `BIO-`).
- Nuevo, integración completa con el motor de plantillas (sus rutas `external/plantillas`, `…/contrato`, `…/validar`):
  - Cada empresa tiene su propia llave del motor (aplicación externa del motor), guardada cifrada. Con ella el motor solo le muestra sus plantillas. La URL del motor sigue global.
  - En Configurar organización → "Plantillas", el superadmin carga la lista de plantillas que esa llave puede usar y elige una para cotización, otra para contrato con transporte y otra para contrato sin transporte, con su serie (obligatoria cuando la plantilla numera sola).
  - Botón "Probar": arma el contenido de una cotización de ejemplo y lo valida contra cada plantilla elegida; muestra los campos que faltan o sobran.
  - Al cotizar: sin plantillas configuradas, 422 con "Configura las plantillas de cotización y contrato…". Antes de generar se valida el contenido; si no cumple, 422 con los campos.
  - Se elimina `TEMPLATE_ENGINE_API_KEY` global y los códigos fijos dejan de usarse para elegir plantilla (siguen como nombre del formato de datos).

**Pruebas:** un caso nuevo con dos empresas: registro por enlace de cada una, credenciales distintas (sin llamar a Siesa real: se comprueba qué configuración se usa) y plantillas distintas.

### 3.4 Diseño de C3 (2026-12-07, aprobado, hecho: TRASPASO item 53)

Se midieron 618 consultas de Prisma a tablas con `organization_id`; 301 no la escriben (casi todas buscan por id y luego comparan). El dueño eligió el **filtro automático** en un solo lugar en vez de corregir las 301 a mano.

- **Contexto por petición:** `common/organization-scope/` guarda en `AsyncLocalStorage` la empresa de cada petición HTTP (`OrganizationScopeInterceptor`, global): empresa activa de la sesión, o `:organizationId` de la URL si no hay (portal del cliente). Corre después de los guardas, así las consultas de autenticación y permisos no pasan por el filtro.
- **Filtro en Prisma:** `PrismaService` devuelve el cliente con una extensión `$allModels.$allOperations` (`organization-scope.rules.ts`). Tablas de empresa = toda tabla con `organizationId` según el esquema de Prisma, menos las de better-auth (`Member`, `Invitation`, `OrganizationRole`).
  - Lectura, cambio o borrado sin `organizationId` (también dentro de una relación): se agrega la empresa activa. `ParameterType` agrega "esta empresa o global".
  - Registro nuevo sin `organizationId` (create, createMany, upsert): error.
  - Filtro o registro con la empresa de otro: error. `organizationId: { not: … }` se respeta (consulta entre empresas a propósito).
  - Sin empresa activa y sin filtro: error.
- **Excepciones:** `@CrossOrganization()` en los controladores de superadmin (`admin/organizations*`, usuarios, ajustes del sistema) y en los portales sin empresa en la URL (`client-portal`, servicios, pesajes, notificaciones, registro por slug, `driver-portal`), que ya se limitan por cuenta del cliente o del conductor (probado en C0). `withoutOrganizationScope(fn)` para código que mira varias empresas a propósito (`isExclusiveAccount`).
- **Fuera del filtro:** procesos de fondo (colas, tareas programadas) y SQL crudo (`$queryRaw`). Siguen dependiendo del filtro escrito a mano y de `casos/41`.
- **Modo:** `ORGANIZATION_SCOPE_MODE` = `strict` (por defecto: el error responde 500 y queda en el log), `warn` (solo registra) u `off`.

### 3.5 Diseño de C5 (2026-12-07, aprobado)

Mover la API a la estructura de §3 sin cambiar comportamiento, por partes con commit y revisión del dueño en cada una. Las clases y archivos conservan su nombre (`WasteRequestsService` sigue así); solo cambian carpetas y rutas.

| Carpeta | Contenido |
|---|---|
| `platform/` | prisma, redis, correo, health (infraestructura) |
| `core/` | organizaciones, servicios de empresa, marca, miembros, roles, permisos, auditoría, parámetros, áreas, zonas, usuarios, ajustes del sistema, formularios, registro de correos, asistente IA, auth (`me`), preferencias |
| `tms/` | clientes, productos (`waste-types`), tarifas, configuraciones de ejes, flota, rutas fijas, viajes y programación, disponibilidad, portal del conductor |
| `pom/` | solicitudes, cotización y contrato, cartera, portal del cliente, adaptadores de `scheduling-integration` |
| `yms/` | propuestas de entrega, ventanas de recibo, báscula y pesajes, ajustes de báscula |
| `waste/` | tratamientos, celdas, perfiles y reglas de residuos (sacadas de `waste-requests.service.ts` detrás de un puerto) |
| `integrations/` | Siesa, motor de plantillas |

Rutas nuevas (las viejas quedan como alias en el mismo controlador; cada uso de una ruta vieja queda en el log, y se quitan cuando la web, C6, y el portal del conductor ya no las usen): `waste-requests` → `orders`, `waste-types` → `items`, `tarifas-residuo`/`tarifas-vehiculo` → `tariffs/items`/`tariffs/vehicles` (también bajo `clients/:id/`), `fixed-routes` → `route-templates`, `scheduled-services` → `trip-stops`, `route-schedule` → `schedule`, `transportation-companies` → `carriers`, `driver-crew-members` → `crew-members`, `weighing` → `weighings`, `client-portal/*` → `customer-portal/*`, `siesa` → `integrations/siesa`. Sin cambio: `me` y `permissions` (los usa el motor de plantillas) y el resto.

Partes: C5.1 `platform/` + `core/` ✅ (TRASPASO item 54) · C5.2 `tms/` ✅ (TRASPASO item 55) · C5.3 `yms/` ✅ (TRASPASO item 56) · C5.4 `pom/` ✅ (TRASPASO item 57) · C5.5 `waste/` ✅ (TRASPASO item 58) · C5.6 `integrations/` ✅ (TRASPASO item 59) · C5.7 rutas nuevas con alias y prueba de arquitectura ✅ (TRASPASO item 60). La prueba arranca con la lista de excepciones de hoy (solicitudes ↔ propuestas, clientes → solicitudes, Siesa → solicitudes y clientes) y la lista solo puede bajar.

### 3.6 Diseño de C5.5 `waste/` (2026-12-08, aprobado, hecho: TRASPASO item 58)

**Qué hay hoy.** Las reglas de residuos están repartidas. La mayoría vive dentro de `pom/waste-requests/application/waste-requests.service.ts` (3961 líneas), cada una detrás de un `isModuleEnabled(..., 'WASTE')`:

| Regla (método de hoy) | Qué hace |
|---|---|
| `scopeToModules` | Con Residuos: exige tipo de recurso (`contractType`) y borra la dirección de entrega. Sin Residuos: exige dirección de entrega si hay transporte y borra servicio público, NUAP, tipo de recurso, generadores, tratamiento y celda |
| `resolveGeneratorIds` | Con Residuos: generadores del cliente (crea el propio si no manda ninguno). Sin Residuos: ninguno |
| `resolveTreatmentId` | El tratamiento debe aplicar al tipo de residuo |
| `resolveDisposalSiteId` | La celda sale de la regla tratamiento + residuo (`waste_treatment_rules`); si el cliente manda otra, 400 |
| `resolveItemPricing` (parte) | Con Residuos: tarifa con tratamiento obligatorio y filtrada por tratamiento |
| `findCatalogByWasteType` (parte) | Tratamientos que aplican al residuo (vacío sin Residuos) |
| `refreshQuoteTariffs` (parte) | Si la línea no tenía tratamiento, toma el de la tarifa y recalcula la celda |

Fuera de solicitudes: `bioger-360/treatments` (CRUD de tratamientos y reglas tratamiento + residuo), `parameters/disposal-sites` (celdas), dos adaptadores de residuos en `pom/scheduling-integration` (`treatment-catalog`, `client-waste-types`) y `lib/order-waste-profile.ts` (campos de residuos de la solicitud y de la línea).

**Qué se propone.**

1. **Traslado (commit 1, sin lógica):** a `apps/api/src/modules/waste/` pasan `treatments` (desde `bioger-360/`), `disposal-sites` (desde `parameters/`), los adaptadores `treatment-catalog` y `client-waste-types` (a `waste/scheduling-adapters/`, siguen ligados a los puertos de `tms/domain/ports/`) y `lib/order-waste-profile.ts` (a `waste/domain/`). `parameters/` queda vacía y se borra.

2. **Puerto de reglas (commit 2, el único con lógica):** las 7 reglas de la tabla salen de `waste-requests.service.ts` a `waste/order-rules/waste-order-rules.service.ts`, que implementa un puerto declarado del lado de pedidos:

   ```ts
   // pom/waste-requests/domain/ports/order-line-rules.port.ts
   export const ORDER_LINE_RULES = Symbol('ORDER_LINE_RULES');
   export interface OrderLineRulesPort {
     scopeRequest<T extends CreateWasteRequest>(organizationId: string, dto: T): Promise<T>;
     resolveGenerators(organizationId: string, clientId: string, ids?: readonly string[]): Promise<string[]>;
     resolveLine(organizationId: string, line: LineInput): Promise<{ treatmentId: string | null; disposalSiteId: string | null }>;
     tariffFilter(organizationId: string, line: LineInput): Promise<TarifaResiduoSelectableFilter>;
     lineCatalog(organizationId: string, wasteTypeId: string): Promise<CatalogTreatment[]>;
     completeFromTariff(line: LineInput, tariffTreatmentId: string | null): Promise<{ treatmentId: string | null; disposalSiteId: string | null }>;
   }
   ```

   - El servicio de residuos revisa por empresa si Residuos está prendido; apagado, responde lo neutro (sin tratamiento, sin celda, sin generadores, filtro solo por ítem, y la regla de dirección de entrega).
   - Pedidos recibe el puerto como opcional (`@Optional()`). Si el módulo de residuos no está cargado, usa una versión neutra propia (`pom/waste-requests/domain/neutral-order-line-rules.ts`) con el mismo comportamiento que "Residuos apagado". Así pedidos no se rompe sin residuos (regla K-A: ningún servicio bloquea a otro).
   - `waste-requests.service.ts` deja de importar `TreatmentsService` y de leer `wasteTreatmentRule`; pierde unas 150 líneas.
   - Mensajes de error, códigos HTTP y respuestas no cambian.

**Fuera de C5.5 (se anota para después, no se toca ahora):**
- Escritura de los campos de residuos de la solicitud (`order_wastes`, `order_line_wastes`, generadores) en `prisma-waste-request.repository.ts`: sigue en pedidos. Separarla obliga a partir el repositorio.
- Perfiles de residuos de clientes e ítems (`client_waste_profiles`, `item_type_waste_profiles`): los escriben los repositorios de `tms/clients` y `tms/waste-types`.
- Regla de tratamiento obligatorio en tarifas (`tms/tariffs`, `scopeTreatment`).
- `tms/domain/waste-eligibility.ts`: es genérica (ítems permitidos por cliente, detrás de un puerto) y se queda en `tms/`.
- Lo usan desde `core/ai` (herramienta de tratamientos) y los controladores del portal con `@RequiresModule('WASTE')`: solo cambia la ruta del import.

Estos cuatro puntos se pueden pasar al mismo puerto o a uno parecido en una fase aparte, si el dueño quiere `waste/` completo antes de C6.

**Pruebas:**
- Pruebas nuevas de `waste-order-rules.service` con Residuos prendido y apagado, y de la versión neutra.
- Las pruebas de `waste-requests.service.spec.ts` que cubren estas reglas pasan al servicio nuevo.
- 95+ suites. Casos 09, 32 a 40 y 42: el 42 prueba una empresa sin Residuos. 0 violaciones de empresa.
- Foto de la API (`api-snapshot.sh`) antes y después de crear y editar solicitudes con y sin Residuos: misma respuesta.

### 3.7 Diseño de C5.8 `waste/` completo (2026-12-09, aprobado: Q1 opción a, Q2 sí; C5.8a hecho, TRASPASO item 61; C5.8b hecho, item 62; C5.8c hecho, items 63 y 64; C5.8d hecho en 3 partes, items 65 a 67. C5.8 cerrado: 31 → 24 excepciones, ninguna hacia `waste/`)

Orden del dueño (2026-12-09): primero completar `waste/`, después C6, y de última la máquina de estados por empresa, que incluye modelar en la base cómo se guardan los flujos de cada empresa. Regla: todo funciona igual que antes. La API responde lo mismo, BIOGER no nota nada y una empresa sin Residuos tampoco.

**Qué queda hoy fuera de `waste/`:**

| # | Qué | Dónde está hoy | Excepción de arquitectura |
|---|---|---|---|
| 1 | Escritura y lectura de `order_wastes`, `order_line_wastes` y `order_waste_generators` | `pom/waste-requests/.../prisma-waste-request.repository.ts` (crear y editar) | `pom/waste-requests -> waste/domain` |
| 2 | Perfiles de residuo de clientes (`client_waste_profiles`) e ítems (`item_type_waste_profiles`) | `lib/client-waste-profile.ts` y `lib/item-type-waste-profile.ts`, usados por los repositorios de `tms/clients` y `tms/waste-types` | ninguna, pero `tms` escribe tablas de residuos |
| 3 | Regla "tarifa con tratamiento obligatorio con Residuos, sin tratamiento sin Residuos" | `tms/tariffs/application/tarifas-residuo.service.ts` (`scopeTreatment`, y valida `wasteTreatment` en `assertValidReferences`) | ninguna, pero `tms` lee `waste_treatments` |
| 4a | Generadores del cliente | `tms/clients/.../client-generators.controller.ts` con `@RequiresModule('WASTE')` | ninguna |
| 4b | Adaptadores de residuos de programación los registra `pom` | `pom/scheduling-integration` importa `waste/scheduling-adapters` y `waste/treatments` | 2 |
| 4c | `waste-requests.module` importa `TreatmentsModule` | `pom/waste-requests` | `pom/waste-requests -> waste/treatments` |
| 4d | Herramientas del asistente de tratamientos y celdas | `core/ai` importa `waste/treatments` y `waste/disposal-sites` | 2 |
| 4e | Rutas fijas usan las celdas | `tms/fixed-routes` importa `waste/disposal-sites` | 1 |

**Cómo se arregla (mismo patrón de C5.5: puerto en el que pide, adaptador en `waste/`, versión neutra si Residuos no está cargado):**

1. **Pedidos (C5.8a).** Puerto `ORDER_EXTENSION` en `pom/waste-requests/domain/ports/`. Le da al repositorio, por empresa, tres cosas:
   - qué incluir al leer (`include`);
   - qué crear dentro del mismo `order.create` / `order.update` (bloque anidado de Prisma);
   - cómo pasar la fila a los campos de la respuesta.

   El adaptador vive en `waste/orders/` y usa lo que hoy está en `waste/domain/order-waste-profile.ts` más los generadores. La versión neutra no escribe nada y responde los valores por defecto de hoy (`isPublicUtility: false`, `nuapCode: null`, `generators: []`, `treatmentId: null`…). Se escribe en la misma transacción, igual que hoy. El borrado al editar (`deleteMany` de `order_wastes` y generadores) pasa al adaptador.

2. **Perfiles de clientes e ítems (C5.8b).** Puertos `CLIENT_EXTENSION` en `tms/clients/domain/ports/` e `ITEM_EXTENSION` en `tms/waste-types/domain/ports/`, con la misma forma que el de pedidos. `lib/client-waste-profile.ts` y `lib/item-type-waste-profile.ts` pasan a `waste/profiles/`. La respuesta de `/api/clients` y `/api/items` no cambia (los campos de residuo siguen saliendo, con sus valores por defecto si no hay perfil).

3. **Regla de tarifas (C5.8c).** Puerto `TARIFF_ITEM_RULES` en `tms/tariffs/domain/ports/` con `scopeTreatment` y `assertTreatment`. El adaptador de `waste/` hace lo de hoy (con Residuos prendido exige tratamiento y lo valida; apagado, lo quita). La versión neutra lo quita siempre. Mensajes iguales.

4. **Imports directos (C5.8d).**
   - Generadores del cliente → `waste/generators/` (misma ruta `/api/clients/:id/generators`).
   - `waste/` registra él mismo sus adaptadores de programación (`waste` sí puede importar `tms`), y `pom/scheduling-integration` deja de importarlos.
   - `waste-requests.module` deja de importar `TreatmentsModule` (desde C5.5 solo lo usa el puerto `ORDER_LINE_RULES`).
   - Asistente: las herramientas se registran por un token (`AI_TOOL_PROVIDERS`), cada módulo aporta las suyas. Tratamientos y celdas las aporta `waste/`. Solo se mueven las de residuos; las otras 9 excepciones del asistente quedan para después.
   - Celdas y rutas fijas: ver la pregunta Q1.

**Preguntas para el dueño:**

- **Q1. Las celdas (`disposal-sites`), ¿son de residuos o de todas las empresas?** En la base ya son `locations` de tipo `FACILITY`, y sin Residuos el menú las llama "Lugares". Las usan rutas fijas y la programación para saber a dónde se descarga.
  - (a) Recomendado: pasar `disposal-sites` a `tms/locations` como "Lugares", y dejar en `waste/` solo lo de residuos (los tratamientos de cada celda, `DisposalSiteTreatmentsDialog`, y la regla celda ↔ residuo). Quita 2 excepciones sin puertos nuevos.
  - (b) Dejarlas en `waste/` y que rutas fijas las pida por un puerto. Una empresa sin Residuos no tendría a dónde descargar en rutas fijas.
- **Q2.** Los datos de residuos que leen el portal del conductor, las evidencias de recolección y la báscula (`weighing_entry_wastes`) se dejan como están. Báscula exige Residuos hasta C7, y ahí se separa. ¿De acuerdo?

**Resultado esperado:** de 31 a 24 excepciones (las 7 de la tabla que apuntan a `waste/`). `tms` y `pom` no leen ni escriben tablas de residuos, salvo lo de Q2.

**Pruebas en cada parte:**
- Foto de la API (`api-snapshot.sh`) del mismo día, idéntica: crear y editar pedidos, clientes, ítems y tarifas, con y sin Residuos.
- Casos 07, 09, 21 a 24, 32 a 40 y 42 (empresa sin Residuos); 41 y 44 de aislamiento.
- Suites completas, con pruebas nuevas para cada adaptador (Residuos prendido y apagado) y para cada versión neutra.
- BIOGER en el navegador: crear y editar una solicitud con generadores y tratamiento, un cliente y una tarifa.

Cuatro partes (C5.8a a C5.8d), cada una con su commit y tu visto bueno, como C5.

**Hallazgo de C5.8c (hecho como C5.8c parte 2, item 64):** el repositorio de tarifas por ítem (`prisma-tarifa-residuo.repository.ts`) y `lib/tariff-rows.ts` siguen leyendo y escribiendo `tariff_waste_dimensions` (tratamiento de la tarifa) y buscando la celda en `waste_treatment_rules`. Se puede pasar a un puerto `TARIFF_EXTENSION` como en C5.8a/b.

### 3.8 Diseño de C6, la web (2026-12-09, aprobado: K6-A a K6-E sí; C6.1 hecho, TRASPASO item 68; C6.2 hecho, item 69: `features/scheduling` se reparte en C6.4; C6.3 hecho, item 70; C6.4 hecho, item 71: `features/tms/scheduling` queda como núcleo y solo las páginas se reparten; C6.5 hecho, item 72; C6.6 hecho, item 73; C6.7 hecho, items 74 a 76; C6.8 hecho, item 77; C6.9 hecho, item 78. C6 cerrado)

**Qué hay hoy** (`apps/web/src`):
- 75 archivos de rutas en `routes/`. Las páginas grandes llevan toda su lógica adentro: `orders.tsx` tiene 2419 líneas; `route-schedule`, `clients`, `settings.security`, `vehicles`, `tariffs` y `drivers`, entre 600 y 760.
- 204 componentes en `components/` (sin contar los 35 de `ui/`): 56 formularios en `forms/` y carpetas por tema (`portal/`, `driver-portal/`, `waste-request-wizard/`, `client-deliveries/`…).
- 69 archivos en `lib/`, mezclados: piezas comunes (`api-client`, `permissions`, `date-time`) junto a piezas de un solo tema (`weighing`, `portal-services`, `quote-contract`, `driver-portal-mutations`).
- Solo programación sigue el patrón `features/` (`features/scheduling`, 53 archivos).
- **Rutas viejas de la API:** 179 llamadas en 78 archivos (`waste-requests` 52, `client-portal` 49, `weighing` 15, `fixed-routes` 12, el resto menos de 10). El portal del conductor, el agente de báscula, el motor de plantillas y los correos no usan ninguna. Solo la web las usa.
- **Modo sin conexión:** guarda la caché por la clave de cada consulta (`lib/offline.ts`), no por la URL. Si las claves no cambian, cambiar las URL no borra lo que el conductor o el cliente tienen guardado.
- **Pruebas:** la web no tiene ninguna. Playwright ya está instalado, sin pruebas escritas.

**Estructura destino:**

```
apps/web/src/
  routes/          igual que hoy (mismas URL y mismos archivos): cada ruta solo declara guardas, migas y la página
  features/
    core/          organizations, members, roles, areas, zones, parameters, audit-log, users, system-settings, security, auth, forms, notifications, assistant
    tms/           clients, items, tariffs, axle-configurations, fleet (vehículos, conductores, transportadoras), route-templates, schedule, disposal-sites (Lugares), driver-portal
    yms/           weighing, scales, weighing-settings, delivery-proposals
    pom/           orders (asistente de solicitudes, cotización, documentos, entregas del cliente), customer-portal
    waste/         treatments, generators, piezas de residuos (clasificación, tratamientos de una celda)
    integrations/  siesa (estado de cuenta, cartera), template-engine (vista previa de plantillas)
  components/      solo lo común: ui/ (shadcn), AppLayout, AuthLayout, barra lateral, tablas, diálogos y piezas genéricas
  lib/             solo lo común: api-client, auth-client, permissions, route-guards, query-client, date-time, motion, nav-links, organization, utils
```

Cada módulo usa las mismas carpetas que hoy `features/scheduling`: `api/` (llamadas, hooks de TanStack Query, claves de consulta), `components/` (incluidos sus formularios, que siguen el patrón de formulario en diálogo) y `pages/` (el cuerpo de la página que hoy vive en la ruta). `features/scheduling` se reparte en `features/tms/fleet`, `route-templates` y `schedule`.

**Reglas:**
- Las mismas direcciones de dependencia que la API: `core` no importa a nadie; `tms` importa `core`; `pom` y `yms` importan `tms` y `core`; `waste` e `integrations` pueden importar todo; nadie importa `waste` ni `integrations`. Lo que necesite residuos usa la extensión que ya se usa hoy (`useOrganizationModules`, los textos de `business-terms`) o un punto de enganche, no un import.
- Una regla de ESLint (`no-restricted-imports` por carpeta) hace cumplir esas direcciones en `pnpm lint`, con una lista de excepciones que solo puede bajar, igual que `architecture.spec.ts`.
- Mover es mover: un commit de traslado no cambia lógica. Partir `orders.tsx` va en un commit aparte.
- Las claves de consulta no cambian, para no perder la caché sin conexión.
- `routeTree.gen.ts` debe salir idéntico en cada fase: es la prueba de que ninguna URL cambió.

**Fases** (commit y visto bueno en cada una, como C5):

| Fase | Qué | Riesgo |
|---|---|---|
| C6.1 | La web pasa a las rutas nuevas de la API (179 llamadas, 78 archivos). Cambio mecánico; las claves de consulta no cambian | Bajo |
| C6.2 | Esqueleto de `features/`, regla de ESLint de dependencias y pruebas de humo con Playwright (ver K6-C). `features/scheduling` se reparte en `features/tms/` | Bajo |
| C6.3 | `core` | Bajo |
| C6.4 | `tms` (clientes, ítems, tarifas, flota, rutas, programación, lugares, portal del conductor) | Medio |
| C6.5 | `yms` (báscula, básculas, ajustes, propuestas de entrega) | Medio |
| C6.6 | `pom`: solicitudes y portal del cliente. Primero el traslado; después, en otro commit, partir `orders.tsx` por secciones | Alto por tamaño |
| C6.7 | `waste` e `integrations` (diseño en §3.9: C6.7a, b, c) | Medio |
| C6.8 | M5 de la revisión multiempresa: los textos de "residuo" que todavía ve una empresa sin Residuos (tarifas por cliente, selector del portal del conductor, detalle de servicio del portal del cliente, asistente IA) | Bajo |
| C6.9 | Quitar las rutas viejas de la API (`legacy-routes.ts`, los alias de los controladores y el middleware), cuando el log `[LegacyRoute]` muestre cero usos | Bajo |

**Cómo se prueba cada fase:**
- `pnpm --filter web build` (`tsc -b` y `vite build`) y `pnpm --filter web lint`.
- `routeTree.gen.ts` idéntico.
- Las pruebas de humo de Playwright: cada pantalla abre sin error, con BIOGER (todos los servicios) y con una empresa sin Residuos, con el admin, el portal del cliente y el portal del conductor.
- En C6.1 y C6.9, además, el log `[LegacyRoute]` de la API después de recorrer la web: en C6.1 no debe salir ninguna ruta vieja.
- La API no cambia en C6.1 a C6.8 (ni los casos ni la foto de la API se ven afectados).

**Decisiones del dueño:**

| # | Pregunta | Recomendación |
|---|---|---|
| K6-A | ¿Carpetas por área y módulo, igual que la API (`features/pom/orders`)? | **Sí.** Alternativa: un nivel solo (`features/orders`), más corto pero sin la regla de dependencias por área |
| K6-B | ¿Rutas delgadas: el cuerpo de cada página pasa a `features/…/pages/`? | **Sí.** Las rutas quedan en `routes/` porque TanStack Router arma las URL desde ahí |
| K6-C | ¿Pruebas de humo con Playwright (abrir cada pantalla y revisar que no haya error ni mensaje de error en la consola) como control de cada fase? | **Sí.** Sin pruebas en la web, son la única forma de mover cientos de archivos sin revisar cada pantalla a mano. Corren contra la base de pruebas local |
| K6-D | ¿M5 (textos de residuos) dentro de C6, en su propia fase? | **Sí**, C6.8, después de mover, para no mezclar traslado con cambios de texto |
| K6-E | ¿Quitar los alias de la API al final de C6? | **Sí** (C6.9). Solo la web los usa; el portal del conductor instalado no los llama |

### 3.9 Diseño de C6.7, residuos e integraciones en la web (2026-12-09, aprobado: K7-A a K7-D sí; C6.7a hecho, TRASPASO item 74: Lugares pasa a C6.7b y `TreatmentForm` se adelanta a C6.7a; C6.7b hecho, item 75: el registro es `extensionPoint(punto).register(aporte)`; paquete inicial +0,72 kB comprimido; C6.7c hecho, item 76: `organizations.row-actions` en vez de `organizations.integrations`, filtro `superAdminOnly`. C6.7 cerrado)

**Qué hay hoy.** Después de C6.6, lo de residuos e integraciones sigue en `components/` y `lib/`. Varias pantallas de otras áreas lo importan:

| Pieza | Qué es | Quién la usa hoy |
|---|---|---|
| `routes/treatments.tsx` (329 líneas) y `TreatmentForm` | Pantalla y formulario de tratamientos | La pantalla. `treatmentsQueryKey` lo leen también tarifas (tms), la entrada de báscula y la pestaña de báscula (yms) |
| `DisposalSiteTreatmentsDialog` | Tratamientos de una celda | Lugares (tms), desde la fila |
| `GeneratorsPanel`, `GeneratorForm` | Generadores de un cliente | Clientes (tms, acción de fila con `WASTE`) y `/portal/generadores` (pom) |
| `GeneratorMultiSelect`, `GeneratorSelect`, `formatGeneratorList` | Campos y texto de generadores | Paso Solicitante del asistente y detalle de solicitud (pom), entrada de báscula (yms), detalle del portal (pom) |
| `waste-classification-badges` | Clasificación de residuo | Ítems y programación (tms), selectores de ítem |
| `/api/treatments` llamado directo | Lista de tratamientos | Tablero de solicitudes (pom), tarifa de ítem (tms), báscula (yms) |
| Sincronizar con Siesa, Estado de cuenta, `ClientAccountStatement` | Siesa en clientes | Clientes (tms): botón del encabezado y acción de fila (`siesa:sync`, `siesa:read`) |
| `OrganizationIntegrationsForm` | Siesa y motor de plantillas por empresa | Organizaciones (core), diálogo de superadmin |
| `tms/scheduling/integration/client-cartera.ts` | Aviso de cartera vencida (HTTP a `/api/integrations/siesa/...`) | Rutas fijas y servicios (tms) |
| `pom/orders/lib/plantillas-client.ts` | Vista previa de la cotización (HTTP al motor de plantillas) | Cotización (pom) |

**Mal ubicadas** (no son de residuos ni de integraciones):
- `routes/reports.tsx` es el resumen de solicitudes (`/api/orders/reports/summary`): va a `pom/orders`.
- `WasteTypeSelect`, `WasteTypeCombobox` y `lib/waste-types` son los selectores de ítem: van a `tms/items`. Ya pueden ir, porque quienes los usan quedaron en tms, yms, pom o waste.
- `lib/disposal-sites` y `DisposalSiteForm` son Lugares: van a `tms/disposal-sites`.
- `lib/waste-request-catalogs` son los catálogos por código de parámetro. Lo usa `core/parameters`, así que se queda en lo común.

**Mecanismo: puntos de enganche.** Es el equivalente web de los puertos de la API:
- `lib/extensions.tsx` (común) declara los puntos con el tipo de sus props, `registerExtension(punto, aporte)`, `useExtensions(punto)` y `<ExtensionSlot>`.
- Cada aporte trae un `id`, un `order` (para quedar en el mismo lugar que hoy), un `module` opcional (`WASTE`) y un `permission` opcional (`['siesa', 'read']`). El componente se carga con `lazy()` para no engordar el paquete inicial. `useExtensions` filtra con `hasModule` y `can`, igual que hoy lo hacen `wasteEnabled` y `can('siesa', …)` dentro de cada página.
- `features/waste/register.ts` y `features/integrations/register.ts` registran sus aportes. `main.tsx` los importa una vez, como `app.module.ts` en la API. Si un punto no tiene aportes, no muestra nada: es el respaldo neutro, como `NEUTRAL_*` en la API.
- Las rutas pueden importar cualquier área (son la raíz de composición; el control de arquitectura no las revisa), así que una página completa de residuos no necesita enganche: la ruta la importa directo.

Puntos de C6.7 (solo nivel pantalla):

| Punto | Dónde | Aporte |
|---|---|---|
| `clients.row-actions` | Menú de la fila de clientes | waste: Generadores (`WASTE`), abre `GeneratorsPanel`. integrations: Estado de cuenta (`siesa:read`), abre `ClientAccountStatement` |
| `clients.toolbar` | Encabezado de clientes | integrations: Sincronizar con Siesa (`siesa:sync`) |
| `disposal-sites.row-actions` | Fila de Lugares | waste: Tratamientos, abre `DisposalSiteTreatmentsDialog` |
| `organizations.integrations` | Diálogo de integraciones de Organizaciones | integrations: el formulario de Siesa y plantillas |

En las acciones de fila, el aporte da la etiqueta, el ícono, cuándo se muestra y el diálogo. La página guarda solo qué acción y qué fila están abiertas. El menú y los diálogos se ven igual que hoy.

**Páginas que van directo a `features/waste`:** `/treatments` (`waste/treatments`) y `/portal/generadores` (`waste/generators`, página del portal).

**Lo que espera a C7** (K7-B): los campos de residuos dentro de formularios. Son el tratamiento de la tarifa de ítem, el tratamiento y el generador de la entrada de báscula, los tratamientos del tablero de solicitudes, los generadores del paso Solicitante, `formatGeneratorList` y la clasificación en los selectores de ítem. Son parte del estado y del cuerpo que envía cada formulario, y C7 es donde el asistente de solicitudes y la báscula se vuelven genéricos; Q2 ya dejó los datos de residuos de la báscula para C7. Mientras tanto:
- `GeneratorSelect`, `GeneratorMultiSelect`, `generators-api` y `waste-classification-badges` van juntos a `components/waste/` (común, con nombre claro). El control de arquitectura tiene la lista cerrada de esa carpeta, que solo puede bajar, como las excepciones.
- `treatmentsQueryKey` sale de `TreatmentForm` a `lib/treatment-query-keys.ts` (mismo valor), como se hizo con `wasteRequestsQueryKey` en C6.6. Así `TreatmentForm` puede irse a `features/waste`.

**Llamadas HTTP directas** (K7-C): `client-cartera.ts` (cartera de Siesa en programación) y `plantillas-client.ts` (vista previa de la cotización) se quedan donde están. Son la superficie de integración declarada de su módulo (la carpeta `integration/` y el `lib` de la cotización), como el puerto que en la API declara quien consume. No importan código de `integrations`. Si la empresa no tiene Siesa, la API ya responde sin cartera.

**Fases** (commit y visto bueno en cada una):

| Fase | Qué | Riesgo |
|---|---|---|
| C6.7a | Mover lo mal ubicado: `reports` a `pom/orders`, selectores de ítem a `tms/items`, Lugares a `tms/disposal-sites`. Crear `components/waste/` con su lista cerrada. Sacar `treatmentsQueryKey` a `lib/` | Bajo |
| C6.7b | `lib/extensions.tsx` y `features/waste`: tratamientos (página y formulario), tratamientos de una celda, generadores (panel, formulario, página del portal). Puntos `clients.row-actions` y `disposal-sites.row-actions` | Medio |
| C6.7c | `features/integrations/siesa` (estado de cuenta, sincronizar) y `features/integrations/organization` (formulario de integraciones por empresa). Puntos `clients.toolbar` y `organizations.integrations`, y el aporte de Siesa a `clients.row-actions` | Bajo |

**Cómo se prueba:**
- Lo de siempre: build, lint con control de arquitectura, `routeTree.gen.ts` idéntico y pruebas de humo.
- Las pruebas de humo, además, abren el menú de una fila de clientes y de Lugares. Con BIOGER deben salir Generadores, Estado de cuenta y Tratamientos; con la empresa sin Residuos no deben salir ni Generadores ni Tratamientos. Así se prueba que los enganches filtran igual que hoy.
- El paquete inicial no debe crecer (comparar el tamaño de `index-*.js` antes y después).

**Decisiones del dueño:**

| # | Pregunta | Recomendación |
|---|---|---|
| K7-A | ¿Puntos de enganche (registro común y aportes de `waste` e `integrations` desde `main.tsx`) para que tms, yms, pom y core no importen residuos ni integraciones? | **Sí.** Alternativa: dejar esas piezas en lo común. Es más simple, pero "lo común" sigue sabiendo de residuos y la regla de dependencias no protege nada |
| K7-B | ¿Los campos de residuos dentro de formularios esperan a C7, en `components/waste/` con lista cerrada? | **Sí.** Engancharlos ahora obliga a un contrato de valor y cambio por campo, que toca validación y envío de cada formulario. Es justo lo que C7 rehace |
| K7-C | ¿La cartera de Siesa en programación y la vista previa de plantillas en cotización se quedan como llamadas HTTP de su módulo? | **Sí.** No importan código de otra área, y en la API ya pasan por puerto |
| K7-D | ¿`reports` a `pom/orders`, y selectores de ítem y Lugares a `tms` (C6.7a)? | **Sí.** No son de residuos; el nombre engaña |


### 3.10 Diseño de C6.8, textos de residuos en empresas sin Residuos (M5) (2026-12-09, aprobado: K8-A a K8-D sí; hecho, TRASPASO item 77: además, sin Residuos el asistente del portal deja de pedir campos de residuos y el menú del portal oculta Generadores e Informes)

**Regla:** con `WASTE` prendido, cada texto queda exactamente como hoy, así que BIOGER no ve ningún cambio. Sin `WASTE`, se usa el texto genérico de `lib/business-terms.ts` ("producto", "lugar", "solicitud"). Se agregan los términos que falten y no se inventa otro mecanismo.

**Inventario:**

| Dónde | Textos con "residuo" | Cómo sabe si hay Residuos |
|---|---|---|
| Tarifas por cliente (`tms/clients/components/ClientTariffsForm.tsx`) | Título y descripción de la sección ("Tarifas de residuo", "según residuo, tratamiento…") | `useBusinessTerms` (admin) |
| Selector de ítem (`tms/items/components/WasteTypeCombobox.tsx`) | Etiqueta, marcador, "Cargando…", "Buscar…" (4) | En programación (tms) y báscula (yms), `useBusinessTerms`. En el portal del conductor no lo sabe (ver K8-A) |
| Asistente (`core/assistant/pages/AssistantPage.tsx`) | 13 mensajes de "Consultando tarifas de residuo…" y similares, el texto de bienvenida ("…tratamientos y solicitudes de residuos") y una sugerencia sobre tratamientos | `useBusinessTerms` (admin) |
| Portal del cliente (`pom/customer-portal`, `lib/portal.ts`) | 58 textos en 21 archivos: detalle de solicitud, servicios, detalle de servicio, entregas en planta, avance, línea de tiempo, pesajes, informe | No lo sabe: la lista de empresas del portal (`/customer-portal/organizations`) no trae los servicios prendidos |
| "Parque Ambiental" | 6 textos del portal (avance y línea de tiempo) | Es el nombre del sitio de BIOGER, no un término |

Los mensajes del asistente sobre tratamientos solo salen si la empresa tiene Residuos (esas herramientas son de `waste/`), así que se quedan.

**Fases:** una sola, C6.8, con un commit para el admin (tarifas, selector, asistente) y otro para los portales.

**Cómo se prueba:**
- Lo de siempre: build, lint, `routeTree.gen.ts` idéntico y humo.
- Para BIOGER no puede cambiar ningún texto. Se toma el texto visible de cada pantalla tocada antes y después, y debe ser igual.
- Con terew, las pantallas tocadas no deben decir "residuo". Para el portal del cliente hace falta un cliente de terew con acceso al portal; la prueba lo crea si no existe, como hace con `HUMO-01`.

**Decisiones del dueño:**

| # | Pregunta | Recomendación |
|---|---|---|
| K8-A | Los portales del cliente y del conductor no saben si la empresa tiene Residuos. ¿Se agrega `wasteEnabled` a `/customer-portal/organizations` y a `/driver-portal/profile`? Es un cambio pequeño y solo aditivo en la API (el diseño de C6 decía que la API no cambiaba hasta C6.8) | **Sí.** Sin eso, los portales no pueden elegir el texto. Alternativa: dejar los portales para C7 |
| K8-B | ¿Todo el portal del cliente (58 textos) o solo el detalle de servicio, que es lo que nombraba M5? | **Todo el portal.** Si no, una empresa sin Residuos ve "residuos" en la pantalla siguiente |
| K8-C | "Parque Ambiental": ¿qué ve una empresa sin Residuos? | **"la planta".** Con Residuos sigue "Parque Ambiental", para que BIOGER no cambie. Que cada empresa ponga el nombre de su sitio queda anotado con la marca por empresa (M1) |
| K8-D | El asistente le habla de vos al usuario ("Preguntá", "Consultá"); el resto de la app le habla de tú. ¿Se corrige aquí? | **Sí**, es el mismo archivo. Es lo único que cambia también para BIOGER |


## 4. Fases

Cada fase con commit propio y revisión del dueño, como en D0 a D6. Controles en cada una: 93+ suites, casos 05 a 40, foto de la API (misma fecha), y BIOGER igual en el navegador.

| Fase | Qué | Riesgo | Cambia la API |
|---|---|---|---|
| **C0** ✅ | Prueba de aislamiento (hecha el 2026-12-07, `casos/41`, 0 fugas en 178 rutas): segunda empresa de prueba con datos propios; cada `GET`/`PATCH`/`DELETE` por id de la otra empresa debe responder 404. Revisar las 20 consultas solo por id | Bajo | No (si aparece una fuga, se corrige y se reporta) |
| **C1** ✅ | Quitar Bioger del código (hecho el 2026-12-07, TRASPASO item 50): textos con el nombre de la empresa activa, `owner: 'bioger'` → `'own'` (aceptando `'bioger'` un tiempo), tiquete de báscula desde la marca de la empresa | Bajo | Solo `owner` admite `'own'` |
| **C2** ✅ | Configuración por empresa: autorregistro del portal por slug en la URL (`/portal/:slug/registro`, `CLIENT_PORTAL_ORG_SLUG` queda como valor por defecto), credenciales de Siesa en `organization_integrations` cifradas (P5), códigos de plantilla por empresa | Medio | Rutas nuevas, las viejas siguen |
| **C3** ✅ | Contexto de empresa por petición (AsyncLocalStorage) y extensión de Prisma que agrega la empresa activa a cada consulta de tablas de empresa y falla si un registro nuevo no la trae o usa otra (§3.4, TRASPASO item 53) | Medio | No |
| **C4** ✅ | Servicios POM y YMS que se prenden uno a uno (§3.1), BIOGER con todos; `RESOURCE_MODULE` y menú los usan. Ningún servicio bloquea a otro: si falta el que da un dato, el que lo pide sigue funcionando sin él | Medio | Solo el catálogo de servicios |
| **C5** ✅ | Mover código de la API a la estructura destino, sin cambiar comportamiento, y renombrar sus rutas a nombres estándar (K-E): primero lo de residuos (sacar sus reglas de `waste-requests.service.ts`), luego `pom`, `yms`, `tms`. Las rutas viejas quedan como alias temporales. Prueba de arquitectura | Alto por tamaño, bajo por lógica | Sí: rutas nuevas, las viejas como alias |
| **C6** | Mover la web a `features/` con la misma estructura y pasarla a las rutas nuevas de la API | Medio | No |
| **C7** | Lo que falta de POM y YMS como producto general (citas de muelle, registro de portería, pedidos sin cotización) — se define con los flujos de Gan Dynamic | Por definir | Sí |

La máquina de estados por empresa va después de C6, en la rama `feat/flujos-por-empresa`: máquina de estados con requisitos por etapa (decisión del dueño, 2026-12-09), diseño y fases W0 a W5 en `flujos-de-estado.md`. W0 (inventario) hecho el 2026-12-10, TRASPASO item 79; E1 a E22 aprobadas; W1 (tablas, motor y plantilla, sin uso) hecho el 2026-12-10, item 80; W2 (motor en sombra, cero diferencias) hecho el 2026-12-10, item 81.

## 5. Garantías

- Las rutas se renombran en C5 (K-E). Las viejas (`/api/waste-requests`, `/api/scheduled-services`…) siguen respondiendo como alias hasta que la web, el portal y el portal del conductor instalado como app (que guarda copias sin conexión) usen solo las nuevas; después se retiran.
- BIOGER sigue viendo "Residuos", sus textos y sus plantillas.
- Mover es mover: un commit de traslado no cambia lógica; si hace falta cambiar algo, va en un commit aparte.

## 6. Riesgos

| Riesgo | Mitigación |
|---|---|
| C5 toca cientos de imports | Traslado por submódulo, compilación y pruebas después de cada uno |
| C3 rompe consultas legítimas sin empresa (superadmin, procesos de cola, portal del conductor) | Lista explícita de excepciones; la extensión primero solo avisa, luego falla |
| Rutas de la web cambian de nombre en C6 | Mismas URLs; solo se mueven archivos |

## 7. Decisiones del dueño

| # | Pregunta | Recomendación |
|---|---|---|
| K-A | ¿POM y YMS como módulos nuevos que se prenden por empresa? | **Sí, como servicios que se prenden uno a uno y nunca bloquean a otro** (§3.1) |
| K-B | ¿Se aprueba la estructura de §3? | **Sí**. Residuos como servicio propio `waste/` (opción a) |
| K-C | ¿Aislamiento con contexto + extensión de Prisma (C3), o seguir manual con la prueba de C0? | **C0 hecho; seguridad de filas en Postgres (RLS) para más adelante** |
| K-D | ¿Credenciales de Siesa por empresa (responde P5)? | **Sí**, en `organization_integrations`, cifradas |
| K-E | ¿Renombrar rutas de la API (`/api/orders` en vez de `/api/waste-requests`)? | **Sí, junto con el cambio de carpetas (C5)**, con alias temporales para las rutas viejas |
| K-F | Orden | **Aprobado**: C0 ✅ → C1 → C4 → C2 → C3 → C5 → C6. C7 cuando se conozcan los flujos de Gan Dynamic. Al terminar cada fase se informa con resumen y no se empieza la siguiente sin el visto bueno |
