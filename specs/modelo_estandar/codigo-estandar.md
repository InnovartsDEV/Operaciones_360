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

## 4. Fases

Cada fase con commit propio y revisión del dueño, como en D0 a D6. Controles en cada una: 93+ suites, casos 05 a 40, foto de la API (misma fecha), y BIOGER igual en el navegador.

| Fase | Qué | Riesgo | Cambia la API |
|---|---|---|---|
| **C0** ✅ | Prueba de aislamiento (hecha el 2026-12-07, `casos/41`, 0 fugas en 178 rutas): segunda empresa de prueba con datos propios; cada `GET`/`PATCH`/`DELETE` por id de la otra empresa debe responder 404. Revisar las 20 consultas solo por id | Bajo | No (si aparece una fuga, se corrige y se reporta) |
| **C1** ✅ | Quitar Bioger del código (hecho el 2026-12-07, TRASPASO item 50): textos con el nombre de la empresa activa, `owner: 'bioger'` → `'own'` (aceptando `'bioger'` un tiempo), tiquete de báscula desde la marca de la empresa | Bajo | Solo `owner` admite `'own'` |
| **C2** ✅ | Configuración por empresa: autorregistro del portal por slug en la URL (`/portal/:slug/registro`, `CLIENT_PORTAL_ORG_SLUG` queda como valor por defecto), credenciales de Siesa en `organization_integrations` cifradas (P5), códigos de plantilla por empresa | Medio | Rutas nuevas, las viejas siguen |
| **C3** ✅ | Contexto de empresa por petición (AsyncLocalStorage) y extensión de Prisma que agrega la empresa activa a cada consulta de tablas de empresa y falla si un registro nuevo no la trae o usa otra (§3.4, TRASPASO item 53) | Medio | No |
| **C4** ✅ | Servicios POM y YMS que se prenden uno a uno (§3.1), BIOGER con todos; `RESOURCE_MODULE` y menú los usan. Ningún servicio bloquea a otro: si falta el que da un dato, el que lo pide sigue funcionando sin él | Medio | Solo el catálogo de servicios |
| **C5** | Mover código de la API a la estructura destino, sin cambiar comportamiento, y renombrar sus rutas a nombres estándar (K-E): primero lo de residuos (sacar sus reglas de `waste-requests.service.ts`), luego `pom`, `yms`, `tms`. Las rutas viejas quedan como alias temporales. Prueba de arquitectura | Alto por tamaño, bajo por lógica | Sí: rutas nuevas, las viejas como alias |
| **C6** | Mover la web a `features/` con la misma estructura y pasarla a las rutas nuevas de la API | Medio | No |
| **C7** | Lo que falta de POM y YMS como producto general (citas de muelle, registro de portería, pedidos sin cotización) — se define con los flujos de Gan Dynamic | Por definir | Sí |

La máquina de estados por empresa (W1 a W4) encaja en `pom/` después de C5.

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
