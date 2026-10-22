# Despliegue: Operations360 + Template-engine

Guía paso a paso para desplegar los dos sistemas en un servidor Linux con Docker. Al final, Operations360 genera la cotización y el contrato en PDF usando Template-engine.

> Los comandos están escritos para **bash en Linux**. Donde dice `tudominio.com`, pon tu dominio real.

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

- Los dos sistemas se hablan **por la red interna de Docker** `ops360-net`, usando los nombres `ops360-api` y `plantillas-api`. No hace falta exponer Template-engine a internet.
- Operations360 usa una base Postgres y un Redis **que ya existen** (van en `DATABASE_URL` y `REDIS_URL`). Template-engine trae los suyos dentro de su compose.
- Las migraciones de base de datos de los dos sistemas **corren solas** cada vez que arranca su contenedor `api`.

### Puertos que quedan abiertos en el servidor

| Puerto | Servicio | ¿Exponer a internet? |
|---|---|---|
| 8080 | Operations360 web | Sí, detrás del proxy con TLS |
| 3000 | Operations360 API | No (la web ya la expone en `/api`) |
| 3100 | Template-engine API | No |
| 8081 | Template-engine web | No (uso interno) |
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

Se crea **una sola vez**:

```bash
docker network create ops360-net
```

Comprueba que exista:

```bash
docker network ls | grep ops360-net
```

---

## 4. Generar los secretos

```bash
openssl rand -hex 32   # → BETTER_AUTH_SECRET (Operations360)
openssl rand -hex 32   # → llave entre sistemas (TEMPLATE_ENGINE_API_KEY = OPS360_TEMPLATES_API_KEY)
openssl rand -hex 32   # → API_KEY (Template-engine)
```

Guárdalos en un gestor de contraseñas.

> **La llave entre sistemas debe ser la misma en los dos lados.** Operations360 la envía como `TEMPLATE_ENGINE_API_KEY` y Template-engine la registra al sembrar las plantillas como `OPS360_TEMPLATES_API_KEY` (paso 6). Si no coinciden, Template-engine responde 401 y la cotización no se genera.

---

## 5. Levantar Template-engine

### 5.1 Variables de entorno

```bash
cd /opt/operations360/Template-engine
nano .env
```

Contenido:

```dotenv
API_KEY=<tercer secreto del paso 4>
AUTH_API_URL=http://ops360-api:3000
BETTER_AUTH_COOKIE=better-auth.session_token
```

> En HTTPS, better-auth le pone el prefijo `__Secure-` a la cookie. Si tu sitio va por HTTPS usa `BETTER_AUTH_COOKIE=__Secure-better-auth.session_token`.

> **Recomendado:** `compose.yml` trae la contraseña de Postgres fija (`postgres`). Para producción cámbiala en **dos lugares** del archivo: `POSTGRES_PASSWORD` del servicio `postgres` y la `DATABASE_URL` del bloque `x-entorno-api`.

### 5.2 Construir y arrancar

Siempre con **los dos archivos** de compose (el segundo conecta Template-engine a la red `ops360-net`):

```bash
docker compose -f compose.yml -f compose.ops360.yml up -d --build
```

### 5.3 Verificar

```bash
docker compose -f compose.yml -f compose.ops360.yml ps
```

Todos los servicios deben estar `running` y los que tienen chequeo de salud, `healthy` (postgres, redis, gotenberg-1, gotenberg-2, gotenberg-lb, api), además de 2 `worker` y `web`.

```bash
curl -fs http://localhost:3100/health && echo " → API de Template-engine OK"
docker compose -f compose.yml -f compose.ops360.yml logs api | grep -i "migration\|successfully started"
```

---

## 6. Sembrar las plantillas de Bioger (Template-engine)

Crea la entidad Bioger, las categorías y plantillas de sistema (cotización y contratos), el membrete, las series de consecutivos, la aplicación "Operations360" con su llave y vincula a los superadmins. **Publica la primera versión** de cada plantilla.

Se puede correr las veces que quieras: no duplica nada y no toca plantillas que ya estén publicadas.

```bash
cd /opt/operations360/Template-engine

export OPS360_TEMPLATES_API_KEY='<la llave entre sistemas del paso 4>'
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

| Variable | Qué es |
|---|---|
| `OPS360_TEMPLATES_API_KEY` | **Obligatoria.** La misma llave que tendrá Operations360 en `TEMPLATE_ENGINE_API_KEY`. |
| `BIOGER_SUPERADMIN_EMAILS` | Correos (separados por coma) de los superadmins de Operations360 que podrán versionar las plantillas. |
| `BIOGER_ORGANIZACION_OPS360_SLUG` | Slug de la organización Bioger en Operations360. Por defecto `bioger`. |

> Corre el seeder **dentro del contenedor `api`** (con `exec`, como arriba) para que las imágenes del membrete queden en el volumen compartido con los workers. No uses `docker run --rm`.

> **Enero de cada año:** vuelve a correr este comando para crear las series de consecutivos del año nuevo.

---

## 7. Levantar Operations360

### 7.1 Variables de entorno

```bash
cd /opt/operations360/AuthModule
cp .env.example .env
nano .env
```

Mínimo a llenar:

```dotenv
# Base de datos y Redis (ya existentes)
DATABASE_URL=postgresql://USUARIO:CLAVE@HOST:5432/BASE?schema=public
REDIS_URL=redis://HOST:6379

# better-auth
BETTER_AUTH_SECRET=<primer secreto del paso 4>
BETTER_AUTH_URL=https://operations.tudominio.com
WEB_URL=https://operations.tudominio.com
TRUSTED_ORIGINS=https://operations.tudominio.com

# Correo
SMTP_HOST=smtp.tudominio.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
MAIL_FROM=no-reply@tudominio.com

# Portal de clientes
CLIENT_PORTAL_ORG_SLUG=bioger

# Template-engine
TEMPLATE_ENGINE_URL=http://plantillas-api:3000
TEMPLATE_ENGINE_API_KEY=<la llave entre sistemas del paso 4>
TEMPLATE_ENGINE_TIMEOUT_MS=15000

# Web (se "hornea" en la imagen al construirla)
VITE_API_URL=https://operations.tudominio.com
```

Llena también SIESA (`SIESA_*`) y, si se usa el asistente, `OPENAI_*` / `AI_MODEL`.

> `VITE_API_URL` y `VITE_CARTO_API_KEY` quedan dentro de la imagen web **al construirla**. Si los cambias, tienes que reconstruir (`--build`), no basta con reiniciar.

> `TRUSTED_ORIGINS` debe ser **exactamente** el origen público de la web, sin `/` al final.

### 7.2 Construir y arrancar

```bash
docker compose -f compose.prod.yml up -d --build
```

### 7.3 Verificar

```bash
docker compose -f compose.prod.yml ps                 # api "healthy", web "running"
curl -fs http://localhost:3000/api/health && echo " → API de Operations360 OK"
curl -fsI http://localhost:8080 | head -1             # HTTP/1.1 200 OK
```

### 7.4 Datos iniciales (solo la primera vez, con base vacía)

Crea la organización **BIOGER** (slug `bioger`), el usuario superadmin y los catálogos base:

```bash
SEED_ORG_NIT='806.006.669-8' docker compose -f compose.prod.yml exec -e SEED_ORG_NIT api node dist/prisma/seed.js
```

> ⚠️ El seed crea `superadmin@bioger.com` con una **contraseña conocida** (la del seed de desarrollo). **Cámbiala apenas entres por primera vez** (Seguridad → contraseña) y activa el doble factor.

---

## 8. Comprobar que los dos sistemas se hablan

### 8.1 Operations360 → Template-engine (llave)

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

### 8.2 Template-engine → Operations360 (sesiones)

```bash
cd /opt/operations360/Template-engine

docker compose -f compose.yml -f compose.ops360.yml exec api \
  wget -qO- http://ops360-api:3000/api/health && echo " → Template-engine ve a Operations360"
```

### 8.3 Prueba completa

1. Entra a `https://operations.tudominio.com` con el superadmin.
2. Crea una solicitud para un cliente que tenga acceso al portal y llévala a **Pendiente de cotizar**.
3. **Acciones → Generar cotización**, llena "Datos del contrato" y confirma.
4. La solicitud debe quedar **Cotizada** y en la pestaña **Documentos** deben aparecer el PDF de la cotización (`COT-…`) y el del contrato (`BIO-…`).

---

## 9. Actualizar a una nueva versión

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

## 10. Copias de seguridad

| Qué | Dónde está |
|---|---|
| Base de Operations360 | Tu servidor Postgres externo (`DATABASE_URL`) |
| Archivos de Operations360 | `/mnt/nas/uploads` |
| Base de Template-engine | Volumen Docker `template-engine_pgdata` |
| Imágenes del membrete | Volumen `template-engine_activos` |
| PDFs generados | Volumen `template-engine_documentos` |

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

## 11. Problemas comunes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| Al cotizar: *No se pudo generar la cotización y el contrato…* (503) | Cualquier falla en Template-engine: caído, fuera de la red, llave distinta, plantillas sin sembrar o PDF que no termina | Corre la prueba del paso 8.1: su resultado dice cuál de estas es. Si da `200`, revisa los workers (fila siguiente) |
| La prueba 8.1 da `401` | La llave de Operations360 ≠ la del seeder | Igualar `TEMPLATE_ENGINE_API_KEY` con `OPS360_TEMPLATES_API_KEY` y volver a correr el paso 6 |
| La prueba 8.1 da `404` | No se sembraron las plantillas | Paso 6 |
| La prueba 8.1 da `200` pero cotizar falla tras ~45 s | Los workers o Gotenberg no están procesando | `docker compose -f compose.yml -f compose.ops360.yml logs worker gotenberg-lb` |
| Al cotizar: *Faltan datos para generar el contrato…* (422) | El cliente no tiene dirección, teléfono o correo | Completarlos en la ficha del cliente |
| Login devuelve 403 / *Invalid origin* | `TRUSTED_ORIGINS` no coincide con la URL pública | Corregir el `.env` y reiniciar la API |
| La web llama a una URL equivocada | `VITE_API_URL` mal al construir | Corregir y `up -d --build` |
| Las series no tienen consecutivo del año | No se corrió el seeder en enero | Paso 6 |
