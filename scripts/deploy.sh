#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Uso: bash scripts/deploy.sh <qa|prod> [--skip-pull] [--only-verify] [--yes]

  qa    compose.prod.qa.yml + Template Engine con su Postgres/Redis propios
  prod  compose.prod.yml   + Template Engine contra la BD y el Redis externos

Opciones:
  --skip-pull    no hace git pull
  --only-verify  solo corre las verificaciones de conexión
  --yes          no pide confirmación en prod

Variables opcionales: OPS_DIR, TE_DIR, NETWORK, OPS_BRANCH, TE_BRANCH
EOF
}

MODE="${1:-}"
[[ "$MODE" == "qa" || "$MODE" == "prod" ]] || { usage; exit 2; }
shift

SKIP_PULL=false
ONLY_VERIFY=false
ASSUME_YES=false
for arg in "$@"; do
  case "$arg" in
    --skip-pull) SKIP_PULL=true ;;
    --only-verify) ONLY_VERIFY=true ;;
    --yes) ASSUME_YES=true ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Opción desconocida: $arg" >&2; usage; exit 2 ;;
  esac
done

OPS_DIR="${OPS_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
NETWORK="${NETWORK:-ops360-net}"
TE_API_CONTAINER="${TE_API_CONTAINER:-template-engine-api}"
EXPECTED_COOKIE="better-auth.session_token"
EXPECTED_AUTH_API_URL="http://ops360-api:3000"
EXPECTED_TE_URL="http://plantillas-api:3000"
TEMPLATE_CODES=(COTIZACION_PAB CONTRATO_CICLO_COMPLETO CONTRATO_DISPOSICION_FINAL)
LOCAL_HOSTS=" localhost 127.0.0.1 ::1 postgres redis host.docker.internal "

if [[ "$MODE" == "qa" ]]; then
  TE_DIR="${TE_DIR:-/var/html/Template-engine}"
  OPS_COMPOSE_FILE="compose.prod.qa.yml"
  TE_COMPOSE_FILES=(compose.yml compose.ops360.yml)
  OPS_BRANCH="${OPS_BRANCH:-}"
  TE_BRANCH="${TE_BRANCH:-}"
else
  TE_DIR="${TE_DIR:-/var/www/html/Template-engine}"
  OPS_COMPOSE_FILE="compose.prod.yml"
  TE_COMPOSE_FILES=(compose.yml compose.ops360.yml compose.prod.yml)
  OPS_BRANCH="${OPS_BRANCH:-bioger_360}"
  TE_BRANCH="${TE_BRANCH:-BIOGER}"
fi

OPS_COMPOSE=(docker compose -f "$OPS_COMPOSE_FILE")
TE_COMPOSE=(docker compose)
for file in "${TE_COMPOSE_FILES[@]}"; do TE_COMPOSE+=(-f "$file"); done
OPS_ENV="$OPS_DIR/.env"
TE_ENV="$TE_DIR/.env"

if [[ -t 1 ]]; then
  BOLD=$'\e[1m'; RED=$'\e[31m'; GREEN=$'\e[32m'; YELLOW=$'\e[33m'; RESET=$'\e[0m'
else
  BOLD=""; RED=""; GREEN=""; YELLOW=""; RESET=""
fi

ERRORS=0
WARNINGS=0
step() { echo; echo "${BOLD}==> $*${RESET}"; }
ok() { echo "  ${GREEN}OK${RESET}    $*"; }
warn() { echo "  ${YELLOW}AVISO${RESET} $*"; WARNINGS=$((WARNINGS + 1)); }
err() { echo "  ${RED}ERROR${RESET} $*"; ERRORS=$((ERRORS + 1)); }
die() { echo; echo "${RED}${BOLD}Despliegue detenido:${RESET} $*" >&2; exit 1; }

env_get() {
  local file="$1" key="$2"
  [[ -f "$file" ]] || return 0
  { grep -E "^[[:space:]]*(export[[:space:]]+)?${key}=" "$file" || true; } | tail -n 1 | cut -d= -f2- \
    | sed -E 's/[[:space:]]+#.*$//; s/^[[:space:]]+|[[:space:]]+$//g; s/^"(.*)"$/\1/; s/^'"'"'(.*)'"'"'$/\1/'
}

url_host() { echo "$1" | sed -E 's#^[a-zA-Z0-9+.-]+://##; s#[/?].*$##; s#^.*@##; s#:[0-9]*$##'; }
url_origin() { echo "$1" | sed -E 's#^([a-zA-Z]+://[^/]+).*$#\1#'; }
url_db() { echo "$1" | sed -E 's#^[^/]*//[^/]*/##; s#[?].*$##'; }
is_local_host() { [[ "$LOCAL_HOSTS" == *" $1 "* ]]; }

require_env() {
  local file="$1" key
  shift
  for key in "$@"; do
    if [[ -z "$(env_get "$file" "$key")" ]]; then
      err "$key vacío o ausente en $file"
    else
      ok "$key definido"
    fi
  done
}

require_external() {
  local label="$1" value="$2" host
  host="$(url_host "$value")"
  if [[ -z "$host" ]]; then
    err "$label sin host"
  elif is_local_host "$host"; then
    err "$label apunta a '$host'; en prod debe ser el servidor externo de BD/Redis"
  else
    ok "$label apunta a $host"
  fi
}

check_branch() {
  local dir="$1" expected="$2" current
  [[ -n "$expected" ]] || return 0
  current="$(git -C "$dir" rev-parse --abbrev-ref HEAD)"
  [[ "$current" == "$expected" ]] || die "$dir está en la rama '$current'; prod despliega '$expected' (git -C $dir switch $expected)"
}

wait_healthy() {
  local container="$1" timeout="${2:-300}" status="missing" elapsed=0
  while (( elapsed < timeout )); do
    status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container" 2>/dev/null || echo missing)"
    case "$status" in
      healthy) ok "$container healthy"; return 0 ;;
      unhealthy|exited|dead) break ;;
    esac
    sleep 5
    elapsed=$((elapsed + 5))
  done
  echo "  Últimas líneas de $container:"
  docker logs --tail 40 "$container" 2>&1 | sed 's/^/    /' || true
  die "$container no quedó healthy (estado: $status)"
}

compose_supports_override() {
  local version major minor patch
  version="$(docker compose version --short 2>/dev/null | sed -E 's/^v//')"
  IFS=. read -r major minor patch <<<"${version:-0.0.0}"
  patch="${patch%%[!0-9]*}"
  (( major > 2 )) || { (( major == 2 )) && { (( minor > 24 )) || { (( minor == 24 )) && (( ${patch:-0} >= 4 )); }; }; }
}

ops_container() { (cd "$OPS_DIR" && "${OPS_COMPOSE[@]}" ps -q "$1"); }

[[ -f "$OPS_DIR/$OPS_COMPOSE_FILE" ]] || die "No encuentro $OPS_DIR/$OPS_COMPOSE_FILE"
for file in "${TE_COMPOSE_FILES[@]}"; do
  [[ -f "$TE_DIR/$file" ]] || die "No encuentro $TE_DIR/$file (usa TE_DIR=...)"
done
command -v docker >/dev/null || die "docker no está instalado"
if [[ "$MODE" == "prod" ]] && ! compose_supports_override; then
  die "docker compose $(docker compose version --short) no soporta '!override'; actualiza a 2.24.4 o superior"
fi

echo "${BOLD}Despliegue ${MODE^^}${RESET}"
echo "  Operations:      $OPS_DIR ($OPS_COMPOSE_FILE)${OPS_BRANCH:+ rama $OPS_BRANCH}"
echo "  Template Engine: $TE_DIR (${TE_COMPOSE_FILES[*]})${TE_BRANCH:+ rama $TE_BRANCH}"

if [[ "$MODE" == "prod" && "$ONLY_VERIFY" == false && "$ASSUME_YES" == false ]]; then
  echo
  read -r -p "Vas a desplegar PRODUCCIÓN. Escribe 'produccion' para continuar: " answer
  [[ "$answer" == "produccion" ]] || die "cancelado"
fi

if [[ "$ONLY_VERIFY" == false ]]; then
  step "Código"
  for pair in "$OPS_DIR|$OPS_BRANCH" "$TE_DIR|$TE_BRANCH"; do
    dir="${pair%%|*}"
    branch="${pair#*|}"
    check_branch "$dir" "$branch"
    if [[ "$SKIP_PULL" == false ]]; then
      if [[ -n "$(git -C "$dir" status --porcelain --untracked-files=no)" ]]; then
        die "$dir tiene cambios sin commit; resuélvelos o usa --skip-pull"
      fi
      git -C "$dir" pull --ff-only
    fi
    ok "$(basename "$dir") en $(git -C "$dir" rev-parse --abbrev-ref HEAD)@$(git -C "$dir" rev-parse --short HEAD)"
  done

  step "Validando $OPS_ENV"
  [[ -f "$OPS_ENV" ]] || die "Falta $OPS_ENV"
  require_env "$OPS_ENV" DATABASE_URL BETTER_AUTH_SECRET BETTER_AUTH_URL WEB_URL TRUSTED_ORIGINS VITE_API_URL REDIS_URL TEMPLATE_ENGINE_API_KEY
  if [[ "$MODE" == "prod" ]]; then
    require_env "$OPS_ENV" SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS MAIL_FROM
    require_external "DATABASE_URL de Operations" "$(env_get "$OPS_ENV" DATABASE_URL)"
    require_external "REDIS_URL de Operations" "$(env_get "$OPS_ENV" REDIS_URL)"
    if [[ -d /mnt/nas/uploads ]]; then ok "/mnt/nas/uploads existe"; else err "/mnt/nas/uploads no existe (volumen de adjuntos de prod)"; fi
  fi
  web_url="$(env_get "$OPS_ENV" WEB_URL)"
  vite_api_url="$(env_get "$OPS_ENV" VITE_API_URL)"
  trusted="$(env_get "$OPS_ENV" TRUSTED_ORIGINS)"
  te_url="$(env_get "$OPS_ENV" TEMPLATE_ENGINE_URL)"
  if [[ -n "$web_url" && -n "$vite_api_url" ]]; then
    if [[ "$(url_host "$web_url")" != "$(url_host "$vite_api_url")" ]]; then
      err "VITE_API_URL ($vite_api_url) y WEB_URL ($web_url) tienen host distinto: la cookie de sesión no llegará a /plantillas-api/"
    else
      ok "VITE_API_URL y WEB_URL comparten host ($(url_host "$web_url"))"
    fi
  fi
  if [[ -n "$web_url" && -n "$trusted" ]]; then
    if [[ ",${trusted// /}," == *",$(url_origin "$web_url"),"* ]]; then
      ok "TRUSTED_ORIGINS incluye $(url_origin "$web_url")"
    else
      err "TRUSTED_ORIGINS no incluye $(url_origin "$web_url")"
    fi
  fi
  if [[ "$MODE" == "prod" && "$web_url" == http://* ]]; then
    warn "WEB_URL usa http en prod ($web_url)"
  fi
  if [[ -n "$te_url" && "$te_url" != "$EXPECTED_TE_URL" ]]; then
    warn "TEMPLATE_ENGINE_URL=$te_url (lo esperado es $EXPECTED_TE_URL)"
  fi

  step "Validando $TE_ENV"
  [[ -f "$TE_ENV" ]] || die "Falta $TE_ENV"
  require_env "$TE_ENV" API_KEY
  cookie="$(env_get "$TE_ENV" BETTER_AUTH_COOKIE)"
  if [[ -n "$cookie" && "$cookie" != "$EXPECTED_COOKIE" && "$cookie" != "__Secure-$EXPECTED_COOKIE" ]]; then
    err "BETTER_AUTH_COOKIE=$cookie: debe ser $EXPECTED_COOKIE o quitarse"
  else
    ok "BETTER_AUTH_COOKIE correcto"
  fi
  auth_api_url="$(env_get "$TE_ENV" AUTH_API_URL)"
  if [[ -n "$auth_api_url" && "$auth_api_url" != "$EXPECTED_AUTH_API_URL" ]]; then
    warn "AUTH_API_URL=$auth_api_url en $TE_ENV; compose.ops360.yml lo fuerza a $EXPECTED_AUTH_API_URL"
  fi
  if [[ "$MODE" == "prod" ]]; then
    require_env "$TE_ENV" DATABASE_URL REDIS_HOST
    te_db_url="$(env_get "$TE_ENV" DATABASE_URL)"
    require_external "DATABASE_URL del Template Engine" "$te_db_url"
    redis_host="$(env_get "$TE_ENV" REDIS_HOST)"
    if is_local_host "$redis_host"; then err "REDIS_HOST del Template Engine es '$redis_host'; debe ser el Redis externo"; else ok "REDIS_HOST del Template Engine es $redis_host"; fi
    ops_db_url="$(env_get "$OPS_ENV" DATABASE_URL)"
    if [[ -n "$te_db_url" && -n "$ops_db_url" && "$(url_host "$te_db_url")/$(url_db "$te_db_url")" == "$(url_host "$ops_db_url")/$(url_db "$ops_db_url")" ]]; then
      err "El Template Engine y Operations apuntan a la misma base ($(url_db "$te_db_url")); el TE necesita su propia base (template_engine)"
    fi
    if [[ -n "$redis_host" && "$(url_host "$(env_get "$OPS_ENV" REDIS_URL)")" == "$redis_host" && -z "$(env_get "$TE_ENV" REDIS_PASSWORD)" && "$(env_get "$OPS_ENV" REDIS_URL)" == *@* ]]; then
      warn "Operations usa Redis con contraseña y REDIS_PASSWORD del Template Engine está vacío"
    fi
    te_storage="$(env_get "$TE_ENV" TE_STORAGE_DIR)"
    te_storage="${te_storage:-/mnt/nas/plantillas}"
    for sub in activos documentos; do
      if [[ -d "$te_storage/$sub" ]]; then
        ok "$te_storage/$sub existe"
      else
        err "$te_storage/$sub no existe (mkdir -p $te_storage/{activos,documentos} y dale escritura al usuario del contenedor)"
      fi
    done
  fi

  (( ERRORS == 0 )) || die "$ERRORS error(es) en la configuración; corrígelos y vuelve a correr el script"

  step "Red $NETWORK"
  if docker network inspect "$NETWORK" >/dev/null 2>&1; then
    ok "existe"
  else
    docker network create "$NETWORK" >/dev/null
    ok "creada"
  fi

  step "Template Engine"
  (cd "$TE_DIR" && "${TE_COMPOSE[@]}" up -d --build --remove-orphans)
  wait_healthy "$TE_API_CONTAINER"

  step "Operations"
  (cd "$OPS_DIR" && "${OPS_COMPOSE[@]}" up -d --build --remove-orphans)
  OPS_API="$(ops_container api)"
  [[ -n "$OPS_API" ]] || die "No encuentro el contenedor api de Operations"
  wait_healthy "$OPS_API"
fi

step "Verificando conexiones"
OPS_API="$(ops_container api)"
OPS_WEB="$(ops_container web)"
[[ -n "$OPS_API" ]] || die "El contenedor api de Operations no está corriendo"
docker inspect "$TE_API_CONTAINER" >/dev/null 2>&1 || die "El contenedor $TE_API_CONTAINER no está corriendo"

members="$(docker network inspect "$NETWORK" --format '{{range .Containers}}{{.Name}} {{end}}')"
for name in "$TE_API_CONTAINER" "$(docker inspect -f '{{.Name}}' "$OPS_API" | sed 's#^/##')"; do
  if [[ " $members " == *" $name "* ]]; then ok "$name está en $NETWORK"; else err "$name no está en $NETWORK"; fi
done

te_cookie="$(docker exec "$TE_API_CONTAINER" printenv BETTER_AUTH_COOKIE || true)"
te_auth_url="$(docker exec "$TE_API_CONTAINER" printenv AUTH_API_URL || true)"
if [[ "$te_cookie" == "$EXPECTED_COOKIE" ]]; then ok "TE BETTER_AUTH_COOKIE=$te_cookie"; else err "TE BETTER_AUTH_COOKIE=[$te_cookie], esperado $EXPECTED_COOKIE"; fi
if [[ "$te_auth_url" == "$EXPECTED_AUTH_API_URL" ]]; then ok "TE AUTH_API_URL=$te_auth_url"; else err "TE AUTH_API_URL=[$te_auth_url], esperado $EXPECTED_AUTH_API_URL"; fi

if [[ "$MODE" == "prod" ]]; then
  if docker exec "$TE_API_CONTAINER" node -e '
const net = require("net");
const db = new URL(process.env.DATABASE_URL);
const targets = [
  ["BD", db.hostname, Number(db.port || 5432)],
  ["Redis", process.env.REDIS_HOST, Number(process.env.REDIS_PORT || 6379)],
];
Promise.all(targets.map(([label, host, port]) => new Promise((resolve) => {
  const socket = net.connect({ host, port, timeout: 5000 });
  const done = (good, detail) => { socket.destroy(); console.log(`  ${good ? "OK   " : "ERROR"} TE -> ${label} ${host}:${port}${detail ? " " + detail : ""}`); resolve(good); };
  socket.on("connect", () => done(true));
  socket.on("timeout", () => done(false, "timeout"));
  socket.on("error", (e) => done(false, e.code || e.message));
}))).then((r) => process.exit(r.every(Boolean) ? 0 : 1));'; then
    :
  else
    ERRORS=$((ERRORS + 1))
  fi

  te_worker="$(cd "$TE_DIR" && "${TE_COMPOSE[@]}" ps -q worker | head -n 1)"
  for target in "$TE_API_CONTAINER" "$te_worker"; do
    [[ -n "$target" ]] || { err "No encuentro el contenedor worker del Template Engine"; continue; }
    label="$(docker inspect -f '{{.Name}}' "$target" | sed 's#^/##')"
    for sub in activos documentos; do
      if docker exec "$target" sh -c "f=/app/storage/$sub/.deploy-write-test; echo ok > \$f && rm -f \$f" >/dev/null 2>&1; then
        ok "$label escribe en /app/storage/$sub"
      else
        err "$label no puede escribir en /app/storage/$sub (permisos de la carpeta en la NAS para uid $(docker exec "$target" id -u 2>/dev/null || echo '?'))"
      fi
    done
  done
fi

if docker exec "$TE_API_CONTAINER" wget -qO- "$EXPECTED_AUTH_API_URL/api/auth/get-session" >/dev/null 2>&1; then
  ok "TE -> Operations (get-session) responde"
else
  err "TE no alcanza $EXPECTED_AUTH_API_URL/api/auth/get-session (alias ops360-api)"
fi

if docker exec -e CODES="${TEMPLATE_CODES[*]}" "$OPS_API" node -e '
const u = process.env.TEMPLATE_ENGINE_URL, k = process.env.TEMPLATE_ENGINE_API_KEY;
(async () => {
  let ok = true;
  for (const code of process.env.CODES.split(" ")) {
    try {
      const r = await fetch(`${u}/external/plantillas/por-codigo/${code}`, { headers: { "x-api-key": k }, signal: AbortSignal.timeout(10000) });
      const b = await r.json().catch(() => ({}));
      const v = b.data && b.data.versionNumero;
      const good = r.ok && !!v;
      console.log(`  ${good ? "OK   " : "ERROR"} Operations -> TE ${code}: ${r.status}${v ? " v" + v : " " + (b.message || "sin versión publicada")}`);
      ok = ok && good;
    } catch (e) {
      console.log(`  ERROR Operations -> TE ${code}: ${(e.cause && e.cause.code) || e.message} (${u})`);
      ok = false;
    }
  }
  process.exit(ok ? 0 : 1);
})();'; then
  :
else
  ERRORS=$((ERRORS + 1))
fi

if [[ -n "$OPS_WEB" ]]; then
  if docker exec "$OPS_WEB" sh -c 'wget -qO- http://plantillas-api:3000/health >/dev/null 2>&1 || getent hosts plantillas-api >/dev/null 2>&1'; then
    ok "web (nginx) resuelve plantillas-api"
  else
    err "web (nginx) no resuelve plantillas-api: /plantillas-api/ fallará en el navegador"
  fi
else
  warn "No encuentro el contenedor web de Operations"
fi

echo
if (( ERRORS > 0 )); then
  echo "${RED}${BOLD}${MODE^^} terminado con $ERRORS error(es) y $WARNINGS aviso(s).${RESET}"
  exit 1
fi
echo "${GREEN}${BOLD}${MODE^^} desplegado y verificado${RESET} ($WARNINGS aviso(s))."
echo "Pendiente manual: cada usuario que previsualiza debe existir en plantillas con el mismo correo y pertenecer a la Entidad enlazada a la organización."
