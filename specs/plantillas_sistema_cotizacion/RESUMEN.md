# Resumen de lo implementado — Plantillas de sistema para la cotización

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md) · Requisitos: [`tasks.md`](./tasks.md)

Commits:

| Repo | Rama | Commit | Archivos | Líneas |
|---|---|---|---|---|
| AuthModule (Operations360) | `test_tarifas_v2` | `070a1ba` | 43 | +1.843 / −153 |
| Template-engine | `QA_Operations` | `cb8fd53` | 74 | +5.380 / −128 (incluye los Word e imágenes y el trabajo previo de integración de permisos) |

---

## 1. Qué problema resuelve

Antes, al cotizar una solicitud de Bioger 360, el comercial tenía que **subir a mano** un PDF de cotización, y el contrato que el cliente firmaba era un **archivo estático** igual para todos. Los valores, datos del cliente y fechas se escribían fuera del sistema.

Ahora, al cotizar, **Operations360 le pide a Template-engine** que genere los dos documentos a partir de plantillas oficiales de Bioger (las mismas de los Word aprobados por el área legal), llenándolas con los datos reales de la solicitud. Las plantillas son "de sistema": nadie las ve ni las puede romper, salvo el superadmin, que solo puede versionarlas.

---

## 2. Arquitectura general

```mermaid
flowchart LR
    subgraph OPS["Operations360 (AuthModule)"]
        WEB["Web (React)\nFormulario de cotización\nPortal del cliente"]
        API["API (NestJS)\nwaste-requests"]
        SHARED["@repo/shared\nSYSTEM_TEMPLATES\nsystem-templates.json"]
        DBO[("Postgres Ops360")]
    end

    subgraph TE["Template-engine"]
        TEAPI["API (NestJS)\n/external/... (x-api-key)\nsesión Ops360 (cookie)"]
        WORKER["Worker BullMQ\nrender HTML"]
        GOT["Gotenberg\nHTML → PDF"]
        DBT[("Postgres TE")]
        SEED["Seeder\npnpm db:seed:plantillas"]
        WORD["Word + membrete\napi/prisma/plantillas-sistema"]
    end

    WEB -->|HTTP| API
    API --> DBO
    API -->|"x-api-key\nTEMPLATE_ENGINE_API_KEY"| TEAPI
    TEAPI --> DBT
    TEAPI -->|encola| WORKER
    WORKER --> GOT
    SEED --> DBT
    WORD --> SEED
    SHARED -. "espejo verificado\npor test" .-> TEAPI
    TEAPI -->|"sesión de usuario:\nget-session, permisos,\nslug de organización"| API
```

Dos canales distintos entre los sistemas:

- **Máquina a máquina** (Operations360 → Template-engine): API externa con `x-api-key`. Es lo que usa la cotización. No depende del usuario.
- **Usuario** (navegador → Template-engine con la cookie de Operations360): Template-engine valida la sesión preguntándole a Operations360, y de ahí saca permisos, si es superadmin y a qué organización pertenece.

---

## 3. El enum compartido (Fase 1)

Una sola fuente de verdad para los códigos de plantilla, en `@repo/shared` (`packages/shared/src/const/system-templates.ts`):

| Código | Categoría | Operación (solo Ops360) | Serie |
|---|---|---|---|
| `COTIZACION_PAB` | `COTIZACIONES` | `QUOTE` | `COT-` |
| `CONTRATO_DISPOSICION_FINAL` | `CONTRATOS` | `CONTRACT_DISPOSAL` | `BIO-` |
| `CONTRATO_CICLO_COMPLETO` | `CONTRATOS` | `CONTRACT_FULL_CYCLE` | `BIO-` |

- La **operación** es el uso que Operations360 le da a la plantilla; Template-engine es agnóstico a eso.
- Al compilar `@repo/shared` se genera `packages/shared/system-templates.json` (sin la operación).
- Template-engine tiene una copia (`api/src/lib/constants/plantillas-sistema.const.ts`) y **un test que falla si las dos se separan**.

```mermaid
flowchart LR
    TS["system-templates.ts\n(@repo/shared)"] -->|pnpm build| JSON["system-templates.json"]
    JSON -->|lee| TEST["Test en Template-engine"]
    MIRROR["plantillas-sistema.const.ts\n(Template-engine)"] --> TEST
    TEST -->|"distintos"| FAIL["❌ falla"]
    TEST -->|"iguales"| OK["✅ pasa"]
    MIRROR --> DEF["definiciones.ts\n(contenido desde los Word)"]
```

---

## 4. El seeder (Fase 2)

`pnpm db:seed:plantillas` en Template-engine. Escribe **directo en la base**, sin necesitar la API ni contraseñas, y se puede correr N veces sin duplicar nada. Busca todo por claves que no cambian entre ambientes:

| Qué | Clave natural |
|---|---|
| Entidad Bioger | NIT `806.006.669-8` + slug de organización (`bioger`) |
| Dependencia | código `COMERCIAL` |
| Categorías y plantillas | código (marcadas `sistema = true`) |
| Imágenes (membrete, marca de agua) | checksum del archivo |
| Cargos (Representante Legal, Directora Comercial) | código |
| Encabezado y pie | código de bloque |
| Series | plantilla + código + año |
| Aplicación externa "Operations360" | nombre + hash de la API key |
| Superadmins | correo (`BIOGER_SUPERADMIN_EMAILS`) |

```mermaid
flowchart TD
    A["pnpm db:seed:plantillas"] --> B["Estructura\n(entidad, dependencia, categorías,\nimágenes, cargos, encabezado/pie,\nplantillas, series, app + API key,\nsuperadmins)"]
    B --> C{"¿La plantilla ya tiene\nuna versión PUBLICADA?"}
    C -->|"Sí, sin --nueva-version"| D["No se toca\n(el superadmin mantiene el contenido)"]
    C -->|"Sí, con --nueva-version"| E{"¿Hay borrador o\nversión en revisión?"}
    E -->|Sí| D2["No crea otra"]
    E -->|No| F["Crea BORRADOR desde el Word\n(sin publicar)"]
    C -->|No| G{"¿Quedó una versión a medias\n(borrador / en revisión / aprobada)?"}
    G -->|Sí| H["La retoma"]
    G -->|No| I["Crea versión nueva"]
    H --> J["Contenido desde el Word\n(mammoth → componentes)"]
    I --> J
    J --> K["validarVersion\n(misma regla que el editor)"]
    K -->|"errores"| L["❌ Aborta sin publicar"]
    K -->|"válida"| M["Revisión ENVIADA + APROBADA\npor usuario 'sistema.plantillas'\n→ PUBLICADA, vigente desde hoy\n→ reconstruye IndiceUso"]
```

Notas:

- El usuario `sistema.plantillas` está **inactivo y sin contraseña**: solo existe porque el historial de revisión exige un usuario.
- Los Word y las imágenes se movieron a `api/prisma/plantillas-sistema/` para que viajen en la imagen Docker.
- El script viejo por HTTP (`plantillas-bioger.ts`) quedó solo como ensayo: `pnpm plantillas:ensayo`.
- `pnpm db:seed` (datos de desarrollo) también siembra las plantillas si `OPS360_TEMPLATES_API_KEY` está definida. **En producción usar solo `pnpm db:seed:plantillas`**, porque `db:seed` crea usuarios de desarrollo.
- Las series se crean para el año en curso: correr el seeder en enero crea las del año nuevo. Arrancan en 1.

---

## 5. Sesión de Operations360 en Template-engine (T3.1)

```mermaid
sequenceDiagram
    autonumber
    participant N as Navegador (cookie Ops360)
    participant TE as Template-engine
    participant O as Operations360

    N->>TE: Petición con cookie better-auth
    TE->>O: GET /api/auth/get-session
    O-->>TE: usuario (correo, rol global), organización activa (id)
    TE->>TE: Busca entidad por externalOrganizationId
    alt No hay entidad con ese id
        TE->>O: GET /api/auth/organization/get-full-organization?organizationId=…
        O-->>TE: organización con su slug
        alt Slug coincide con una entidad sin id
            TE->>TE: Guarda el id en la entidad + auditoría (enlace automático)
        else No coincide / ya tiene otro id
            TE-->>N: 403 Organización no registrada en plantillas
        end
    end
    TE->>O: POST /api/permissions/check
    O-->>TE: permisos plantillas:*, categorias:*, …
    TE->>TE: esSuperAdminOps360 = rol global incluye "superadmin"
    TE-->>N: Respuesta
```

Por qué slug y no id: el id de la organización cambia en cada base de datos (desarrollo, QA, producción). Con el slug `bioger` (`BIOGER_ORGANIZACION_OPS360_SLUG`), nadie tiene que copiar ids entre ambientes: el id se completa solo la primera vez que alguien entra.

---

## 6. Quién ve y quién puede hacer qué (T3.2 y T3.3)

```mermaid
flowchart TD
    R["Petición sobre una categoría / plantilla / versión / documento"] --> S{"¿Recurso marcado\nsistema = true?"}
    S -->|No| N["Flujo normal\n(sin cambios)"]
    S -->|Sí| U{"¿Es el superadmin\nglobal de Ops360?"}
    U -->|No| X404["404 — como si no existiera"]
    U -->|Sí| A{"¿Qué acción?"}
    A -->|"Ver, crear versión, editar borrador,\nenviar (a sí mismo), aprobar,\nrechazar, retirar, publicar"| OK["✅ Permitido"]
    A -->|"Crear plantilla/categoría de sistema,\neditar código/nombre/descripción,\ninactivar, eliminar, reasociar"| X403["403 PLANTILLA_SISTEMA\n(nadie puede, ni el SUPER_ADMIN de TE)"]
```

| Acción | Usuario de plantillas | Superadmin Ops360 |
|---|---|---|
| Sus propias categorías y plantillas | ✅ Todo igual que antes | ✅ |
| Ver Cotizaciones / Contratos (sistema) | ❌ 404 | ✅ |
| Documentos generados con plantillas de sistema | ❌ 404 | ✅ |
| "Dónde se usa" de cargos, fragmentos y bloques | No muestra las de sistema | Las muestra |
| Versionar / editar borrador / aprobar / publicar plantillas de sistema | ❌ 404 | ✅ (puede autorrevisarse) |
| Crear / editar metadatos / eliminar / reasociar plantillas de sistema | ❌ | ❌ 403 |
| API externa con `x-api-key` (lo que usa la cotización) | — | — sin filtro, siempre ve las plantillas de su aplicación |

**Autorrevisión**: el superadmin no tiene roles propios de Template-engine, así que no calificaba como revisor. Solo para plantillas de sistema, puede enviarse la versión a sí mismo y aprobarla.

---

## 7. Generación de la cotización (Fase 4)

```mermaid
sequenceDiagram
    autonumber
    actor C as Comercial
    participant W as Web Ops360
    participant A as API Ops360
    participant T as Template-engine (x-api-key)
    participant G as Worker + Gotenberg

    C->>W: Generar cotización (tarifas, total, datos del contrato)
    W->>A: PATCH /api/waste-requests/:id/quote
    A->>A: Valida estado, acceso al portal,\nprecios negociados y datos del cliente
    alt Faltan dirección, teléfono o correo del cliente
        A-->>W: 422 con los campos faltantes
    end
    A->>T: GET /external/plantillas/por-codigo/COTIZACION_PAB
    T-->>A: id + versión vigente + inputsSchema
    A->>T: POST /external/plantillas/:id/documentos (serie COT-, payload)
    T->>G: Encola render
    loop Cada 1 s, máximo 45 s
        A->>T: GET /external/documentos/:id
        T-->>A: estado (PENDIENTE → GENERADO)
    end
    A->>T: GET /external/documentos/:id/archivo
    T-->>A: PDF cotización (consecutivo COT-…)
    Note over A: El consecutivo de la cotización se usa\ncomo "número de propuesta" del contrato
    A->>T: Igual para el contrato:\nCICLO_COMPLETO si hay transporte,\nsi no DISPOSICION_FINAL (serie BIO-)
    T-->>A: PDF contrato
    A->>A: Guarda los PDF como documentos de la solicitud\n(COTIZACION / CONTRATO, templateCode, externalDocumentId)\n→ estado COTIZADA, guarda datos del contrato\n→ representante legal de vuelta en el cliente
    A-->>W: Solicitud cotizada
    A--)C: Correo con enlace a /portal/:id
    alt Template-engine caído, timeout o error
        A-->>W: 503 — el estado NO cambia
    end
```

### Qué datos llenan cada plantilla

**`COTIZACION_PAB`**

| Campo | Sale de |
|---|---|
| fecha | hoy (Bogotá) |
| cliente.nombre | `Client.name` |
| solicitante (nombre, correo) | solicitud |
| items | cada residuo ("tipo de residuo - tratamiento", unidad, cantidad, valor unitario negociado, subtotal) + línea "Transporte" (viajes × valor por viaje) |
| subtotal / total | valor cotizado |
| impuestos | 0 (decisión: sin IVA por ahora) |
| comentarios | observaciones de la cotización |
| formaPago | "Anticipado" (contado) o "Crédito" |

**`CONTRATO_*`**

| Campo | Sale de |
|---|---|
| cliente (nombre, NIT, dirección, teléfono, correo) | ficha del cliente |
| representante legal, cédula y lugar de expedición | formulario de cotización (se guardan en el cliente para la próxima vez) |
| valorContrato | valor cotizado |
| duración, fecha de inicio y terminación | formulario (por defecto 12 meses desde hoy) |
| numeroPropuesta | consecutivo de la cotización recién generada |
| firma (día, mes en letras, año) | hoy |
| direccionRecoleccion (solo ciclo completo) | dirección de recolección de la solicitud |
| vehículos (solo disposición final, opcional) | formulario |

---

## 8. El ciclo completo de la solicitud

```mermaid
stateDiagram-v2
    [*] --> PENDIENTE
    PENDIENTE --> PENDIENTE_COTIZACION
    BLOQUEADA --> PENDIENTE_COTIZACION: cartera aprobada / revisada
    PENDIENTE_COTIZACION --> COTIZADA: Generar cotización\n(PDF cotización + contrato desde Template-engine)
    COTIZADA --> PROGRAMADA: Cliente acepta en el portal\n(descarga contrato, lo firma y sube CONTRATO_FIRMADO)
    COTIZADA --> RECHAZADA: Cliente rechaza
    PROGRAMADA --> CERRADA
```

En el portal, el contrato generado aparece como **documento requerido** ("Contrato firmado"): el cliente descarga el PDF generado, lo firma y sube la copia firmada. No puede aceptar la cotización hasta subirlo. La cotización generada es solo de lectura.

---

## 9. Cambios en el modelo de datos

```mermaid
erDiagram
    CLIENT ||--o{ WASTE_REQUEST : tiene
    WASTE_REQUEST ||--o{ WASTE_REQUEST_DOCUMENT : tiene

    CLIENT {
        string legalRepresentativeDocument "nuevo"
        string legalRepresentativeDocumentPlace "nuevo"
    }
    WASTE_REQUEST {
        date contractStartDate "nuevo"
        date contractEndDate "nuevo"
        int contractDurationMonths "nuevo"
        json contractVehicles "nuevo"
    }
    WASTE_REQUEST_DOCUMENT {
        string documentKind "COTIZACION / CONTRATO / CONTRATO_FIRMADO"
        string templateCode "nuevo"
        string externalDocumentId "nuevo"
    }
```

```mermaid
erDiagram
    ENTIDAD ||--o{ CATEGORIA : tiene
    CATEGORIA ||--o{ PLANTILLA_CATEGORIA : agrupa
    PLANTILLA ||--o{ PLANTILLA_CATEGORIA : pertenece

    ENTIDAD {
        string externalOrganizationId "id de la org en Ops360 (se enlaza solo)"
        string externalOrganizationSlug "nuevo, único (bioger)"
    }
    CATEGORIA {
        boolean sistema "nuevo"
    }
    PLANTILLA {
        boolean sistema "nuevo"
    }
```

Migraciones:

- Operations360: `20261022120000_plantillas_cotizacion_contrato`
- Template-engine: `20261022120000_plantillas_sistema`, `20261022130000_entidad_external_organization_slug`

---

## 10. Configuración

| Dónde | Variable | Para qué |
|---|---|---|
| Operations360 `apps/api/.env` | `TEMPLATE_ENGINE_URL` | URL de la API de Template-engine (local `http://localhost:3100`) |
| Operations360 `apps/api/.env` | `TEMPLATE_ENGINE_API_KEY` | Llave para la API externa |
| Operations360 `apps/api/.env` | `TEMPLATE_ENGINE_TIMEOUT_MS` | Opcional, 15000 por defecto |
| Template-engine (al correr el seeder) | `OPS360_TEMPLATES_API_KEY` | **La misma llave** que `TEMPLATE_ENGINE_API_KEY` |
| Template-engine | `BIOGER_ORGANIZACION_OPS360_SLUG` | Slug de la org en Ops360 (por defecto `bioger`) |
| Template-engine | `BIOGER_SUPERADMIN_EMAILS` | Correos de los superadmins de Ops360 a vincular |

### Pasos para un ambiente nuevo

1. Migrar ambas bases (`prisma migrate deploy` en cada API).
2. En Template-engine: `OPS360_TEMPLATES_API_KEY=<llave> BIOGER_SUPERADMIN_EMAILS=<correos> pnpm db:seed:plantillas`.
3. En Operations360: `TEMPLATE_ENGINE_URL` y `TEMPLATE_ENGINE_API_KEY=<misma llave>`.
4. Levantar Template-engine con su worker, Redis y Gotenberg.
5. La primera vez que el superadmin entre a plantillas desde Operations360, la entidad Bioger queda enlazada sola.

---

## 11. Cómo se verificó

- Type-check y lint de ambos repos; suites: Operations360 76 suites / 907 tests, Template-engine 34 suites / 474 tests.
- Seeder corrido dos veces sobre una base vacía: crea todo y la segunda vez no cambia nada; `--nueva-version` y la recuperación de versiones a medias probados.
- Visibilidad probada contra la base local: usuario normal no ve nada de sistema (404); superadmin ve las 2 categorías y 3 plantillas.
- Reglas de escritura probadas por el subagente (403 `PLANTILLA_SISTEMA`, autorrevisión).
- **Prueba de punta a punta en el navegador**: solicitud RCH-00011 cotizada desde el formulario → Template-engine generó la cotización (5 páginas) y el contrato de ciclo completo (9 páginas) con los datos reales → la solicitud quedó COTIZADA con los dos PDF en "Documentos generados".

Errores encontrados en esa prueba y corregidos: la validación de fechas del contrato rechazaba fechas válidas, y los consecutivos arrancaban en 0 (el seeder ahora arranca en 1; las series ya existentes en la base local siguen en 0).

## 12. Pendiente

- Revisión manual del lado del portal: el cliente descarga el contrato, lo firma, lo sube y acepta.
- Pantallas de plantillas dentro de Operations360 (otro spec): hoy el versionado del superadmin solo se hace por la API o la web propia de Template-engine.
- Si hay un ajuste comercial (total distinto de la suma de líneas), la cotización muestra el total ajustado pero no una línea de "ajuste"; el motivo va en comentarios.
