# Código estándar · TMS multiempresa con POM y YMS

Propuesta del 2026-12-07. Sin construir: falta la aprobación del dueño (§7).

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
industries/waste tratamientos, celdas, generadores, perfiles de residuo, reglas de residuos de solicitudes y báscula
integrations/    siesa, template-engine
```

Reglas de dependencia (las mismas de hoy entre `route-scheduling` y `bioger-360`, generalizadas):
- `core` no importa nada de los demás.
- `tms` solo importa `core`. `pom` y `yms` importan `tms` y `core`, nunca entre sí: se hablan por puertos.
- `industries/*` e `integrations/*` se enchufan por puertos; nadie los importa directo.
- Una prueba de arquitectura (como la de SQL de F1.6) falla si alguien rompe estas reglas.

Web (`apps/web/src/features/`): las mismas carpetas, cada una con `api/`, `components/`, `routes` delgadas.

## 4. Fases

Cada fase con commit propio y revisión del dueño, como en D0 a D6. Controles en cada una: 93+ suites, casos 05 a 40, foto de la API (misma fecha), y BIOGER igual en el navegador.

| Fase | Qué | Riesgo | Cambia la API |
|---|---|---|---|
| **C0** ✅ | Prueba de aislamiento (hecha el 2026-12-07, `casos/41`, 0 fugas en 178 rutas): segunda empresa de prueba con datos propios; cada `GET`/`PATCH`/`DELETE` por id de la otra empresa debe responder 404. Revisar las 20 consultas solo por id | Bajo | No (si aparece una fuga, se corrige y se reporta) |
| **C1** | Quitar Bioger del código: textos con el nombre de la empresa activa, `owner: 'bioger'` → `'own'` (aceptando `'bioger'` un tiempo), tiquete de báscula desde la marca de la empresa | Bajo | Solo `owner` admite `'own'` |
| **C2** | Configuración por empresa: autorregistro del portal por slug en la URL (`/portal/:slug/registro`, `CLIENT_PORTAL_ORG_SLUG` queda como valor por defecto), credenciales de Siesa en `organization_integrations` cifradas (P5), códigos de plantilla por empresa | Medio | Rutas nuevas, las viejas siguen |
| **C3** | Contexto de empresa por petición (AsyncLocalStorage) y extensión de Prisma que exige `organization_id` en los modelos de empresa; falla en pruebas si una consulta no lo trae | Medio | No |
| **C4** | Módulos `ORDERS` (POM) y `YARD` (YMS) en el catálogo, BIOGER con ambos; `RESOURCE_MODULE` y menú los usan; `WEIGHING` exige `YARD` | Bajo | Solo el catálogo de módulos |
| **C5** | Mover código de la API a la estructura destino, sin cambiar comportamiento: primero `industries/waste` (sacar las reglas de residuos de `waste-requests.service.ts`, 10.300 líneas en el submódulo), luego `pom`, `yms`, `tms`. Prueba de arquitectura | Alto por tamaño, bajo por lógica | No |
| **C6** | Mover la web a `features/` con la misma estructura | Medio | No |
| **C7** | Lo que falta de POM y YMS como producto general (citas de muelle, registro de portería, pedidos sin cotización) — se define con los flujos de Gan Dynamic | Por definir | Sí |

La máquina de estados por empresa (W1 a W4) encaja en `pom/` después de C5.

## 5. Garantías

- La API no cambia salvo lo indicado en la tabla; rutas viejas (`/api/waste-requests`, `/api/disposal-trips`…) se conservan aunque el código se mueva.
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
| K-A | ¿POM y YMS como módulos nuevos (`ORDERS`, `YARD`) que se prenden por empresa? | Sí. `TMS_CORE` siempre; BIOGER con todos |
| K-B | ¿Se aprueba la estructura de §3? | Sí |
| K-C | ¿Aislamiento con contexto + extensión de Prisma (C3), o seguir manual con la prueba de C0? | C0 ya, C3 después. Seguridad de filas en Postgres (RLS) queda para más adelante |
| K-D | ¿Credenciales de Siesa por empresa (responde P5)? | Sí, en `organization_integrations`, cifradas |
| K-E | ¿Renombrar rutas de la API (`/api/orders` en vez de `/api/waste-requests`)? | Ahora no. En C7, con alias |
| K-F | Orden | C0 → C1 → C4 → C2 → C3 → C5 → C6. C7 cuando se conozcan los flujos de Gan Dynamic |
