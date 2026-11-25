# Despliegue: Operations360 + Template-engine

Guía paso a paso para desplegar los dos sistemas en un servidor Linux con Docker. Al final, Operations360 genera la cotización y el contrato en PDF usando Template-engine.

> Los comandos están escritos para **bash en Linux**. Donde dice `tudominio.com`, pon tu dominio real.

**Resumen del orden:** red compartida → secretos → Template-engine (`.env` + arranque) → sembrar plantillas → Operations360 (`.env` + arranque + datos iniciales) → verificar que se hablan.

---

## 0. Cómo queda montado

```mermaid
flowchart LR
    U["Usuarios / clientes"] -->|HTTPS| RP["Proxy con TLS\n(nginx, Caddy, Traefik…)"]
    RP -->|":8080"| OWEB

    subgraph NET["Red Docker compartida: ops360-net"]
        subgraph OPS["Operations360 (compose.prod.yml)"]
            OWEB["web (nginx)\n/api → ops360-api\n/plantillas-api → plantillas-api"]
            OAPI["api\nalias: ops360-api"]
        end
        subgraph TE["Template-engine (compose.yml + compose.ops360.yml)"]
            TAPI["api\nalias: plantillas-api"]
            WK["worker ×2"]
            GOT["gotenberg ×2 + balanceador"]
            TDB[("postgres")]
            TRD[("redis")]
        end
    end

    OAPI -->|"x-api-key\nhttp://plantillas-api:3000"| TAPI
    TAPI -->|"valida sesiones\nhttp://ops360-api:3000"| OAPI
    TAPI --> TDB
    TAPI --> TRD
    WK --> TRD
    WK --> GOT
    OAPI --> ODB[("Postgres Ops360\n(externo)")]
    OAPI --> ORD[("Redis Ops360\n(externo)")]
```

- Son **dos proyectos Docker separados**, cada uno con su propio compose, que se hablan **por la red interna de Docker** `ops360-net`. Se encuentran por nombre: `ops360-api` (la API de Operations360) y `plantillas-api` (la API de Template-engine). Esos nombres son *alias de red* definidos en los compose; no son nombres de contenedor, por eso no cambian aunque cambie la carpeta del proyecto.
- Las comunicaciones son en **dos sentidos**:
  - **Operations360 → Template-engine**: para generar la cotización y el contrato. Se autentica con una llave (`x-api-key`).
  - **Template-engine → Operations360**: cuando un usuario abre el módulo *Plantillas* dentro de Operations360, Template-engine le pregunta a Operations360 si la sesión (cookie de better-auth) es válida.
- El navegador **nunca** habla directo con Template-engine: la web de Operations360 (nginx) reenvía `/plantillas-api/...` a `plantillas-api:3000`. Por eso Template-engine no se expone a internet.
- Operations360 usa una base Postgres y un Redis **que ya existen** (van en `DATABASE_URL` y `REDIS_URL`). Template-engine trae los suyos dentro de su compose.
- Las migraciones de base de datos de los dos sistemas **corren solas** cada vez que arranca su contenedor `api`.

### Puertos que quedan abiertos en el servidor

| Puerto | Servicio | ¿Exponer a internet? |
|---|---|---|
| 8080 | Operations360 web | Sí, detrás del proxy con TLS |
| 3000 | Operations360 API | No (la web ya la expone en `/api`) |
| 3100 | Template-engine API | No (la web de Ops360 la expone en `/plantillas-api`) |
| 8081 | Template-engine web | No. **Opcional**, ver 5.2 |
| 5434 / 6380 / 3001 | Postgres, Redis y Gotenberg de Template-engine | No |

Bloquea con el firewall todo lo que no sea 80/443 (y SSH).

---

## 1. Requisitos del servidor

```bash
docker --version          # Docker 24 o superior
docker compose version    # Compose v2
git --version
openssl version
```

Además necesitas:

- Una base **Postgres** y un **Redis** para Operations360, accesibles desde el servidor.
- Un servidor **SMTP** para los correos.
- La carpeta para los archivos subidos a Operations360 (la usa `compose.prod.yml`):

```bash
sudo mkdir -p /mnt/nas/uploads
```

---

## 2. Descargar el código

Los dos repos deben quedar **uno al lado del otro**:

```bash
mkdir -p /opt/operations360 && cd /opt/operations360

git clone <url-del-repo-AuthModule> AuthModule
git clone <url-del-repo-Template-engine> Template-engine

cd AuthModule      && git checkout <rama-a-desplegar> && cd ..
cd Template-engine && git checkout <rama-a-desplegar> && cd ..
```

Resultado:

```
/opt/operations360/
├── AuthModule/
└── Template-engine/
```

---

## 3. Crear la red compartida

Se crea **una sola vez**. Los dos compose la declaran como `external: true`, es decir, esperan que ya exista; si no existe, `docker compose up` falla con *network ops360-net declared as external, but could not be found*.

```bash
docker network create ops360-net
```

Comprueba que exista:

```bash
docker network ls | grep ops360-net
```

---

## 4. Generar los secretos

Se necesitan **tres** secretos distintos:

```bash
openssl rand -hex 32   # 1 → BETTER_AUTH_SECRET (Operations360)
openssl rand -hex 32   # 2 → LLAVE ENTRE SISTEMAS (TEMPLATE_ENGINE_API_KEY = OPS360_TEMPLATES_API_KEY)
openssl rand -hex 32   # 3 → API_KEY (Template-engine)
```

Guárdalos en un gestor de contraseñas.

| # | Secreto | Dónde va | Para qué sirve |
|---|---|---|---|
| 1 | `BETTER_AUTH_SECRET` | Solo `AuthModule/.env` | Firma las sesiones de Operations360. Si cambia, todos los usuarios quedan deslogueados. |
| 2 | Llave entre sistemas | `AuthModule/.env` como `TEMPLATE_ENGINE_API_KEY` **y** en el seeder de Template-engine como `OPS360_TEMPLATES_API_KEY` | Operations360 la manda en el header `x-api-key` al pedir PDFs. Template-engine la registra en la aplicación externa "Operations360" que crea el seeder. |
| 3 | `API_KEY` | Solo `Template-engine/.env` | Llave propia de Template-engine. **No** va en Operations360. |

> **La llave entre sistemas (secreto 2) debe ser exactamente la misma en los dos lados.** Si no coinciden, Template-engine responde 401 y la cotización no se genera.

---

## 5. Levantar Template-engine

### 5.1 Variables de entorno

El archivo es **`Template-engine/.env`** (en la raíz del repo, al lado de `compose.yml`). Docker Compose lo lee solo.

```bash
cd /opt/operations360/Template-engine
nano .env
```

Contenido completo:

```dotenv
API_KEY=<secreto 3 del paso 4>
AUTH_API_URL=http://ops360-api:3000
BETTER_AUTH_COOKIE=better-auth.session_token
```

| Variable | Obligatoria | Qué es |
|---|---|---|
| `API_KEY` | Sí (el compose no arranca sin ella) | Secreto 3. Llave propia de Template-engine. |
| `AUTH_API_URL` | Sí | Dónde está la API de Operations360 para validar sesiones. En este montaje **siempre** `http://ops360-api:3000`. (`compose.ops360.yml` igual la fuerza a ese valor.) |
| `BETTER_AUTH_COOKIE` | No (por defecto `better-auth.session_token`) | Nombre de la cookie de sesión de Operations360. **Funciona igual en HTTP y HTTPS**: aunque en HTTPS better-auth le agrega el prefijo `__Secure-`, Template-engine reconoce la cookie con y sin ese prefijo. Déjala en el valor por defecto. |

**Lo que NO va en este `.env`** porque ya está fijo dentro de `compose.yml` (bloque `x-entorno-api`): `DATABASE_URL`, `REDIS_HOST`, `REDIS_PORT`, `GOTENBERG_URL`, `ACTIVOS_RUTA`, `DOCUMENTOS_RUTA`, `AUTH_SESSION_TTL_HOURS`, `DOCUMENTOS_GENERAR`, `DOCUMENTOS_CONCURRENCIA`. Ponerlas en `.env` no tiene efecto.

> **`Template-engine/api/.env` no se usa en Docker.** Ese archivo es solo para correr la API en desarrollo local (`pnpm start:dev`). No lo copies al servidor. Si lo ves, las variables `BIOGER_ORGANIZACION_OPS360_ID` y `BIOGER_REVISOR_CLAVE` que trae ya no las usa el código.

> **Recomendado para producción:** `compose.yml` trae la contraseña de Postgres fija (`postgres`). Cámbiala en **dos lugares** del archivo, con el mismo valor:
> 1. `POSTGRES_PASSWORD` del servicio `postgres`.
> 2. La `DATABASE_URL` del bloque `x-entorno-api` (`postgresql://postgres:<CLAVE>@postgres:5432/template_engine?schema=public`).
>
> Hazlo **antes del primer arranque**: Postgres solo toma la contraseña cuando crea el volumen por primera vez.

### 5.2 Construir y arrancar

Siempre con **los dos archivos** de compose. El segundo (`compose.ops360.yml`) conecta la API a la red `ops360-net` con el alias `plantillas-api` y apunta `AUTH_API_URL` a `ops360-api`. Si lo olvidas, Template-engine arranca pero Operations360 no lo encuentra.

```bash
docker compose -f compose.yml -f compose.ops360.yml up -d --build
```

> **La web de Template-engine (puerto 8081) es opcional.** En este montaje el editor de plantillas se usa desde Operations360 (menú *Plantillas*, vía `/plantillas-api`), así que no hace falta. Si no la quieres levantar:
>
> ```bash
> docker compose -f compose.yml -f compose.ops360.yml up -d --build --scale web=0
> ```
>
> Si la dejas, no expongas el 8081 a internet.

### 5.3 Verificar

```bash
docker compose -f compose.yml -f compose.ops360.yml ps
```

Todos los servicios deben estar `running` y los que tienen chequeo de salud, `healthy` (postgres, redis, gotenberg-1, gotenberg-2, gotenberg-lb, api), además de 2 `worker` (y `web` si no la omitiste).

```bash
curl -fs http://localhost:3100/health && echo " → API de Template-engine OK"
docker compose -f compose.yml -f compose.ops360.yml logs api | grep -i "migration\|successfully started"
```

---

## 6. Sembrar las plantillas de Bioger (Template-engine)

Crea la entidad Bioger, las categorías y plantillas de sistema (cotización y contratos), el membrete, las series de consecutivos, la aplicación externa "Operations360" con su llave y vincula a los superadmins. **Publica la primera versión** de cada plantilla.

Se puede correr las veces que quieras: no duplica nada y no toca plantillas que ya estén publicadas.

```bash
cd /opt/operations360/Template-engine

export OPS360_TEMPLATES_API_KEY='<secreto 2 del paso 4 (llave entre sistemas)>'
export BIOGER_SUPERADMIN_EMAILS='superadmin@bioger.com'
export BIOGER_ORGANIZACION_OPS360_SLUG='bioger'

docker compose -f compose.yml -f compose.ops360.yml exec \
  -e OPS360_TEMPLATES_API_KEY \
  -e BIOGER_SUPERADMIN_EMAILS \
  -e BIOGER_ORGANIZACION_OPS360_SLUG \
  api npx ts-node prisma/seed-plantillas-sistema.ts
```

Debe terminar con algo así:

```
Plantilla lista: COTIZACION_PAB
Plantilla lista: CONTRATO_DISPOSICION_FINAL
Plantilla lista: CONTRATO_CICLO_COMPLETO
Aplicación externa lista: Operations360
Superadmin vinculado: superadmin@bioger.com
COTIZACION_PAB
  publicada v1
...
```

| Variable | Obligatoria | Qué es |
|---|---|---|
| `OPS360_TEMPLATES_API_KEY` | **Sí** | Secreto 2. La misma llave que tendrá Operations360 en `TEMPLATE_ENGINE_API_KEY`. |
| `BIOGER_SUPERADMIN_EMAILS` | Recomendada | Correos (separados por coma) de los superadmins de Operations360 que podrán versionar las plantillas de sistema. Deben ser **exactamente** los correos con que esos usuarios entran a Operations360. |
| `BIOGER_ORGANIZACION_OPS360_SLUG` | No (por defecto `bioger`) | Slug de la organización Bioger en Operations360. Template-engine **no copia IDs** entre sistemas: la primera vez que un usuario de esa organización entra al módulo *Plantillas*, Template-engine le pide a Operations360 los datos de la organización y la vincula por este slug. |

Estas variables **no van en `Template-engine/.env`**: se pasan solo al comando del seeder (por eso el `export` + `-e`). Se pueden correr antes de que exista Operations360: el vínculo con la organización y los superadmins se completa cuando entran por primera vez.

> Corre el seeder **dentro del contenedor `api`** (con `exec`, como arriba) para que las imágenes del membrete queden en el volumen compartido con los workers. No uses `docker run --rm`.

> **Enero de cada año:** vuelve a correr este comando para crear las series de consecutivos del año nuevo.

> **Si cambias la llave entre sistemas:** pon la nueva en `TEMPLATE_ENGINE_API_KEY` (Operations360), vuelve a correr este seeder con la nueva en `OPS360_TEMPLATES_API_KEY` y reinicia la API de Operations360.

---

## 7. Levantar Operations360

### 7.1 Variables de entorno

El archivo es **`AuthModule/.env`** (en la raíz del repo, al lado de `compose.prod.yml`). `apps/api/.env` y `apps/web/.env` son solo para desarrollo local y no se usan en Docker.

```bash
cd /opt/operations360/AuthModule
cp .env.example .env
nano .env
```

Contenido (las de SIESA y OpenAI se explican abajo):

```dotenv
# Base de datos y Redis (ya existentes)
DATABASE_URL=postgresql://USUARIO:CLAVE@HOST:5432/BASE?schema=public
REDIS_URL=redis://HOST:6379

# better-auth
BETTER_AUTH_SECRET=<secreto 1 del paso 4>
BETTER_AUTH_URL=https://operations.tudominio.com
WEB_URL=https://operations.tudominio.com
TRUSTED_ORIGINS=https://operations.tudominio.com

# Correo
SMTP_HOST=smtp.tudominio.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
MAIL_FROM=no-reply@tudominio.com
SMTP_SECURE=

# Portal de clientes
CLIENT_PORTAL_ORG_SLUG=bioger

# Template-engine
TEMPLATE_ENGINE_URL=http://plantillas-api:3000
TEMPLATE_ENGINE_API_KEY=<secreto 2 del paso 4 (llave entre sistemas)>
TEMPLATE_ENGINE_TIMEOUT_MS=15000

# SIESA
SIESA_BASE_URL=http://<ip-siesa>/Real/v3/EjecutarConsulta
SIESA_TIMEOUT_MS=60000
SIESA_ID_COMPANIA=...
SIESA_CONNI_KEY=...
SIESA_CONNI_TOKEN=...
SIESA_CLIENTS_QUERY_DESCRIPTION=TerceroCliente
SIESA_ACCOUNT_STATEMENT_QUERY_DESCRIPTION=EstadoDeCuentas
SIESA_CLIENT_FIELD_NIT=

# Asistente IA (opcional)
OPENAI_API_KEY=
OPENAI_BASE_URL=
AI_MODEL=
AI_MAX_TOOL_ROUNDS=5

# Web (se "hornea" en la imagen al construirla)
VITE_API_URL=https://operations.tudominio.com
VITE_CARTO_API_KEY=...
```

#### Base, sesiones y correo

| Variable | Obligatoria | Qué es |
|---|---|---|
| `DATABASE_URL` | Sí | Postgres de Operations360 (externo). |
| `REDIS_URL` | Sí | Redis de Operations360 (externo). Lo usa la cola de correos. |
| `BETTER_AUTH_SECRET` | Sí | Secreto 1. |
| `BETTER_AUTH_URL` | Sí | URL pública por la que se llega a la API. Como la web reenvía `/api`, es **el mismo dominio de la web**. |
| `WEB_URL` | Sí | URL pública de la web. Se usa para armar los enlaces de los correos (verificación, restablecer contraseña, portal). |
| `TRUSTED_ORIGINS` | Sí | Origen público de la web, **exacto y sin `/` al final** (`https://operations.tudominio.com`). Si no coincide, el login responde 403 *Invalid origin*. Varios orígenes se separan con coma. |
| `AUTH_COOKIE_DOMAIN` | No | Dominio raíz para compartir la cookie de sesión entre subdominios (ej. `biogersaesp.com`, para que la web de plantillas en `scribe.biogersaesp.com` reciba la sesión). Vacío: la cookie queda solo para el host de la web. Al activarlo o cambiarlo, todos deben volver a iniciar sesión. |
| `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM` | Sí | Servidor de correo y remitente. |
| `SMTP_USER`, `SMTP_PASS` | Según el servidor SMTP | Credenciales SMTP. |
| `SMTP_SECURE` | No | `true` fuerza TLS directo, `false` fuerza STARTTLS. Vacío: se deduce del puerto (465 → TLS). |
| `CLIENT_PORTAL_ORG_SLUG` | No (por defecto `bioger`) | Organización donde quedan los clientes que se registran solos en el portal. |

#### Template-engine

| Variable | Obligatoria | Qué es |
|---|---|---|
| `TEMPLATE_ENGINE_URL` | No (por defecto `http://plantillas-api:3000`) | Dirección interna de la API de Template-engine. En este montaje **no se cambia**: usa el alias de la red `ops360-net`, no `localhost` ni el puerto 3100. |
| `TEMPLATE_ENGINE_API_KEY` | **Sí** (el compose no arranca sin ella) | Secreto 2. Igual a `OPS360_TEMPLATES_API_KEY` del paso 6. |
| `TEMPLATE_ENGINE_TIMEOUT_MS` | No (por defecto 15000) | Tiempo máximo de cada llamada HTTP a Template-engine. La espera total del PDF es aparte (45 s). |

#### SIESA

| Variable | Obligatoria | Qué es |
|---|---|---|
| `SIESA_BASE_URL` | Sí, para sincronizar clientes y consultar cartera | URL del servicio `EjecutarConsulta` de SIESA. Debe ser alcanzable **desde el servidor**. |
| `SIESA_ID_COMPANIA`, `SIESA_CONNI_KEY`, `SIESA_CONNI_TOKEN` | Sí | Credenciales de SIESA. |
| `SIESA_TIMEOUT_MS` | No (por defecto 60000) | Tiempo máximo de cada consulta. |
| `SIESA_CLIENTS_QUERY_DESCRIPTION` | No (por defecto `TerceroCliente`) | Nombre de la consulta de clientes en SIESA. |
| `SIESA_ACCOUNT_STATEMENT_QUERY_DESCRIPTION` | No (por defecto `EstadoDeCuentas`) | Nombre de la consulta de estado de cuenta (cartera). |
| `SIESA_CLIENT_FIELD_NIT` | No | Nombre del campo de la respuesta de SIESA que trae el NIT del cliente. Vacío: el documento del cliente se toma del campo `id` de SIESA. |

#### Asistente IA (opcional)

`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `AI_MODEL`, `AI_MAX_TOOL_ROUNDS`. Si se dejan vacías, el resto del sistema funciona; solo el chat del asistente no responde.

#### Web (se fijan al construir la imagen)

| Variable | Qué es |
|---|---|
| `VITE_API_URL` | URL pública de la API vista desde el navegador. Igual que `WEB_URL` (mismo dominio). |
| `VITE_CARTO_API_KEY` | Llave de los mapas. |

> `VITE_API_URL` y `VITE_CARTO_API_KEY` quedan dentro de la imagen web **al construirla**. Si los cambias, tienes que reconstruir (`up -d --build`), no basta con reiniciar.

**Lo que NO hace falta en este `.env`:** `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` que trae `.env.example` solo los usa `compose.prod.qa.yml` (que levanta su propio Postgres). `compose.prod.yml` usa la base externa de `DATABASE_URL`. `PORT`, `TZ` y `UPLOADS_DIR` ya están fijos en el compose.

### 7.2 Construir y arrancar

```bash
docker compose -f compose.prod.yml up -d --build
```

`compose.prod.yml` ya conecta la API a `ops360-net` con el alias `ops360-api`, y la web a la misma red para poder reenviar `/plantillas-api`.

### 7.3 Verificar

```bash
docker compose -f compose.prod.yml ps                 # api "healthy", web "running"
curl -fs http://localhost:3000/api/health && echo " → API de Operations360 OK"
curl -fsI http://localhost:8080 | head -1             # HTTP/1.1 200 OK
```

Si la API no arranca, revisa `docker compose -f compose.prod.yml logs api`: si falta una variable obligatoria sale *Invalid environment configuration* con la lista de las que faltan.

### 7.4 Datos iniciales (solo la primera vez, con base vacía)

Crea la organización **BIOGER** (slug `bioger`), el usuario superadmin y los catálogos base:

```bash
SEED_ORG_NIT='806.006.669-8' docker compose -f compose.prod.yml exec -e SEED_ORG_NIT api node dist/prisma/seed.js
```

> ⚠️ El seed crea `superadmin@bioger.com` con una **contraseña conocida** (la del seed de desarrollo). **Cámbiala apenas entres por primera vez** (Seguridad → contraseña) y activa el doble factor.

El slug `bioger` y el correo `superadmin@bioger.com` que crea este seed son los mismos que se usaron en el paso 6. Si cambias alguno, cámbialo en los dos lados (ver la tabla del paso 8).

---

## 8. Lo que debe coincidir entre los dos sistemas

Esta es la lista completa de valores que se configuran por separado en cada lado y **tienen que ser iguales**. Casi todos los problemas de integración vienen de aquí.

| Operations360 | Template-engine | Valor | Si no coinciden |
|---|---|---|---|
| `TEMPLATE_ENGINE_API_KEY` (`AuthModule/.env`) | `OPS360_TEMPLATES_API_KEY` (seeder, paso 6) | Secreto 2 | Template-engine responde **401** y la cotización falla con 503. |
| Slug de la organización Bioger (seed 7.4, y `CLIENT_PORTAL_ORG_SLUG`) | `BIOGER_ORGANIZACION_OPS360_SLUG` (seeder, paso 6) | `bioger` | La organización de Operations360 no se vincula con la entidad Bioger que creó el seeder en Template-engine. |
| Correo del superadmin (usuario con rol global `superadmin`) | `BIOGER_SUPERADMIN_EMAILS` (seeder, paso 6) | `superadmin@bioger.com` | Ese superadmin no ve ni puede versionar las plantillas de sistema. (Las plantillas de sistema solo las ve el superadmin; los demás usuarios, incluso los admin de la organización, no las ven.) |
| Alias de red `ops360-api` (`compose.prod.yml`) | `AUTH_API_URL=http://ops360-api:3000` (`Template-engine/.env`) | `ops360-api` | El módulo *Plantillas* dentro de Operations360 responde 401 (no puede validar la sesión). |
| `TEMPLATE_ENGINE_URL=http://plantillas-api:3000` (`AuthModule/.env`) | Alias de red `plantillas-api` (`compose.ops360.yml`) | `plantillas-api` | Operations360 no encuentra Template-engine (*Sin conexión* en la prueba 9.1). |
| Red `ops360-net` (`compose.prod.yml`) | Red `ops360-net` (`compose.ops360.yml`) | `ops360-net` | Ninguno de los dos se ve. |
| Cookie de better-auth | `BETTER_AUTH_COOKIE` | `better-auth.session_token` (por defecto) | Solo importa si alguien cambia el nombre de la cookie en Operations360. |

---

## 9. Comprobar que los dos sistemas se hablan

### 9.1 Operations360 → Template-engine (llave)

```bash
cd /opt/operations360/AuthModule

docker compose -f compose.prod.yml exec api node -e "
fetch(process.env.TEMPLATE_ENGINE_URL + '/external/plantillas/por-codigo/COTIZACION_PAB', {
  headers: { 'x-api-key': process.env.TEMPLATE_ENGINE_API_KEY }
}).then(r => console.log('Template-engine respondió', r.status))
  .catch(e => console.error('Sin conexión:', e.message))"
```

| Resultado | Significa |
|---|---|
| `200` | ✅ Todo bien |
| `401` | La llave no coincide con la del seeder (paso 6) |
| `404` | El seeder no corrió o la plantilla no tiene versión publicada |
| `Sin conexión` | Template-engine no está en la red `ops360-net` (¿olvidaste `-f compose.ops360.yml`?) |

### 9.2 Template-engine → Operations360 (sesiones)

```bash
cd /opt/operations360/Template-engine

docker compose -f compose.yml -f compose.ops360.yml exec api \
  wget -qO- http://ops360-api:3000/api/health && echo " → Template-engine ve a Operations360"
```

### 9.3 Prueba completa

1. Entra a `https://operations.tudominio.com` con el superadmin.
2. Abre el menú **Plantillas** (con el superadmin, que es el único que ve las de sistema): deben aparecer `COTIZACION_PAB`, `CONTRATO_DISPOSICION_FINAL` y `CONTRATO_CICLO_COMPLETO`. Esto confirma el sentido Template-engine → Operations360, el vínculo por slug y el correo del superadmin.
3. Crea una solicitud para un cliente que tenga acceso al portal y llévala a **Pendiente de cotizar**.
4. **Acciones → Generar cotización**, llena "Datos del contrato" y confirma.
5. La solicitud debe quedar **Cotizada** y en la pestaña **Documentos** deben aparecer el PDF de la cotización (`COT-…`) y el del contrato (`BIO-…`).

---

## 10. Actualizar a una nueva versión

```bash
# Template-engine
cd /opt/operations360/Template-engine
git pull
docker compose -f compose.yml -f compose.ops360.yml up -d --build

# Operations360
cd /opt/operations360/AuthModule
git pull
docker compose -f compose.prod.yml up -d --build
```

Las migraciones nuevas se aplican solas al arrancar cada `api`. Revisa los logs:

```bash
docker compose -f compose.prod.yml logs -f api                                   # en AuthModule
docker compose -f compose.yml -f compose.ops360.yml logs -f api worker           # en Template-engine
```

> Si un `git pull` trae variables nuevas en `.env.example` o en los compose, agrégalas a tu `.env` antes del `up`.

### Cambió el Word de una plantilla

El seeder **no reemplaza** plantillas publicadas. Para cargar el Word nuevo como **borrador** (sin publicar):

```bash
cd /opt/operations360/Template-engine
docker compose -f compose.yml -f compose.ops360.yml exec \
  -e OPS360_TEMPLATES_API_KEY -e BIOGER_SUPERADMIN_EMAILS \
  api npx ts-node prisma/seed-plantillas-sistema.ts --nueva-version
```

Después, el superadmin revisa, aprueba y publica esa versión.

---

## 11. Copias de seguridad

| Qué | Dónde está |
|---|---|
| Base de Operations360 | Tu servidor Postgres externo (`DATABASE_URL`) |
| Archivos de Operations360 | `/mnt/nas/uploads` |
| Base de Template-engine | Volumen Docker `template-engine_pgdata` |
| Imágenes del membrete | Volumen `template-engine_activos` |
| PDFs generados | Volumen `template-engine_documentos` |
| Secretos | Los dos `.env` (`AuthModule/.env`, `Template-engine/.env`) y tu gestor de contraseñas |

Respaldo de la base de Template-engine:

```bash
cd /opt/operations360/Template-engine
docker compose -f compose.yml -f compose.ops360.yml exec -T postgres \
  pg_dump -U postgres template_engine | gzip > te-$(date +%F).sql.gz
```

Respaldo de los volúmenes de archivos:

```bash
for v in activos documentos; do
  docker run --rm -v template-engine_$v:/datos -v "$PWD":/respaldo alpine \
    tar czf /respaldo/te-$v-$(date +%F).tar.gz -C /datos .
done
```

> El nombre de los volúmenes lleva el prefijo del proyecto (normalmente el nombre de la carpeta). Confírmalo con `docker volume ls | grep template-engine`.

---

## 12. Problemas comunes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| `network ops360-net declared as external, but could not be found` | No se creó la red | Paso 3 |
| Al cotizar: *No se pudo generar la cotización y el contrato…* (503) | Cualquier falla en Template-engine: caído, fuera de la red, llave distinta, plantillas sin sembrar o PDF que no termina | Corre la prueba del paso 9.1: su resultado dice cuál de estas es. Si da `200`, revisa los workers (fila siguiente) |
| La prueba 9.1 da `401` | La llave de Operations360 ≠ la del seeder | Igualar `TEMPLATE_ENGINE_API_KEY` con `OPS360_TEMPLATES_API_KEY` y volver a correr el paso 6 |
| La prueba 9.1 da `404` | No se sembraron las plantillas | Paso 6 |
| La prueba 9.1 da `200` pero cotizar falla tras ~45 s | Los workers o Gotenberg no están procesando | `docker compose -f compose.yml -f compose.ops360.yml logs worker gotenberg-lb` |
| El menú *Plantillas* da 401 o no carga | Template-engine no llega a `ops360-api` | Prueba 9.2; revisar `AUTH_API_URL` y que se usó `-f compose.ops360.yml` |
| El superadmin abre *Plantillas* pero no ve las plantillas de sistema, o no puede versionarlas | Su correo no estaba en `BIOGER_SUPERADMIN_EMAILS`, o el slug no coincide | Revisar la tabla del paso 8 y volver a correr el paso 6 con los valores correctos |
| Un admin u otro usuario no ve las plantillas de sistema | Es lo esperado: solo el superadmin las ve | — |
| Al cotizar: *Faltan datos para generar el contrato…* (422) | El cliente no tiene dirección, teléfono o correo | Completarlos en la ficha del cliente |
| La API no arranca: *Invalid environment configuration* | Falta una variable obligatoria | El log dice cuál; agregarla a `AuthModule/.env` |
| Login devuelve 403 / *Invalid origin* | `TRUSTED_ORIGINS` no coincide con la URL pública | Corregir el `.env` y reiniciar la API |
| La web llama a una URL equivocada | `VITE_API_URL` mal al construir | Corregir y `up -d --build` |
| La cartera de SIESA no trae datos | Nombre de consulta incorrecto | Revisar `SIESA_ACCOUNT_STATEMENT_QUERY_DESCRIPTION` (por defecto `EstadoDeCuentas`) |
| Las series no tienen consecutivo del año | No se corrió el seeder en enero | Paso 6 |
