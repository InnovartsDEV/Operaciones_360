#!/usr/bin/env bash
# Foto de respuestas de la API (GET) sobre la base de pruebas.
# Se corre antes y después de migrar cada dominio y se comparan las carpetas con diff.
#
# Uso: scripts/modelo-estandar/api-snapshot.sh <carpeta-salida> [cookie-jar]
#   API_URL  (por defecto http://localhost:3001/api)
#   La cookie se obtiene iniciando sesión con el usuario de prueba y activando la organización.
set -euo pipefail
export MSYS_NO_PATHCONV=1

OUT="${1:?carpeta de salida}"
JAR="${2:-scripts/modelo-estandar/out/cookies.txt}"
API="${API_URL:-http://localhost:3001/api}"
mkdir -p "$OUT"

q() { docker compose exec -T postgres-estandar psql -U estandar -d estandar -tAc "$1" | head -1; }

WR=$(q "select id from waste_requests where status = 'PROGRAMADA' and deleted_at is null order by folio limit 1")
WR_EXEC=$(q "select id from waste_requests where status in ('EN_EJECUCION','CERRADA') and deleted_at is null order by folio limit 1")
TRIP=$(q "select id from disposal_trips order by ticket_number limit 1")
SVC=$(q "select id from scheduled_services where status = 'EJECUTADO' order by service_number limit 1")
ROUTE=$(q "select id from fixed_routes limit 1")
CLIENT=$(q "select c.id from clients c join waste_requests w on w.client_id = c.id where w.deleted_at is null and c.deleted_at is null order by c.code limit 1")
VEH=$(q "select id from vehicles where client_id is null and deleted_at is null order by plate limit 1")
WEEK=$(q "select to_char(min(service_date), 'YYYY-MM-DD') from scheduled_services")
# Casos creados por scripts/modelo-estandar/casos (día fijo en que se crearon, no "hoy").
VEH_CASOS=$(q "select id from vehicles where plate = 'PRB101' and deleted_at is null")
ROUTE_CASOS=$(q "select id from fixed_routes where name = 'Ruta prueba estándar'")
CASOS_DAY=$(q "select to_char(min(service_date), 'YYYY-MM-DD') from scheduled_services where label like '%(prueba estándar)'")

ENDPOINTS=(
  "waste-requests"
  "waste-requests/$WR"
  "waste-requests/$WR_EXEC"
  "waste-requests/reports/summary"
  "clients"
  "clients?search=a"
  "clients/$CLIENT"
  "waste-types"
  "waste-types?search=ace"
  "waste-types?active=true&sort=name"
  "disposal-sites"
  "fixed-routes/client-waste-types?clientId=$CLIENT&date=$WEEK"
  "fixed-routes/client-waste-types?clientId=$CLIENT&date=$WEEK&search=a"
  "clients/$CLIENT/tarifas-residuo"
  "clients/$CLIENT/tarifas-vehiculo"
  "clients/$CLIENT/generators"
  "clients/$CLIENT/fleet"
  "tarifas-residuo"
  "tarifas-vehiculo"
  "treatments"
  "vehicles"
  "vehicles/$VEH"
  "drivers"
  "fixed-routes"
  "fixed-routes/$ROUTE"
  "route-schedule/week?start=$WEEK"
  "route-schedule/services/$SVC/detail"
  "delivery-proposals"
  "delivery-proposals?tab=history"
  "delivery-proposals/pending-count"
  "transportation-companies"
  "zones"
  "driver-crew-members"
  "vehicles/$VEH_CASOS/technical-sheet"
  "fixed-routes/$ROUTE_CASOS"
  "route-schedule/week?start=$CASOS_DAY"
  "weighing/trips?date=$CASOS_DAY"
  "weighing/trips"
  "weighing/trips/$TRIP/detail"
  "weighing/trips/$TRIP/evidence"
)

# Viajes de báscula: el listado filtra por un solo día (hoy por defecto), así que se pide cada fecha con viajes.
while read -r d; do
  [ -n "$d" ] && ENDPOINTS+=("weighing/trips?date=$d")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d estandar -tAc \
  "select distinct to_char(service_date, 'YYYY-MM-DD') from disposal_trips order by 1")

# Solicitudes y propuestas sintéticas (casos/04-sinteticos.sql).
while read -r id; do
  [ -n "$id" ] && ENDPOINTS+=("waste-requests/$id")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d estandar -tAc \
  "select id from waste_requests where folio like 'SIN-%' order by folio")
while read -r id; do
  [ -n "$id" ] && ENDPOINTS+=("delivery-proposals/$id")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d estandar -tAc \
  "select id from waste_request_delivery_proposals order by folio")

# Detalle de cada viaje de báscula: es lo que más cambia con la migración (trip_stop, weighing, trip_stop_line).
while read -r t; do
  [ -n "$t" ] && ENDPOINTS+=("weighing/trips/$t/detail")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d estandar -tAc \
  "select id from disposal_trips order by ticket_number")

for ep in "${ENDPOINTS[@]}"; do
  name=$(echo "$ep" | sed -E 's#[/?=&]#_#g')
  code=$(curl -s -b "$JAR" -o "$OUT/$name.json" -w '%{http_code}' "$API/$ep")
  echo "$code $ep"
done | tee "$OUT/_status.txt"

# Ordena las claves de cada objeto (el orden de los arreglos se conserva: es información).
# Algunas respuestas arman objetos en distinto orden según cómo terminan las promesas.
node -e '
const fs = require("fs"), path = require("path"), dir = process.argv[1];
const sort = (v) => Array.isArray(v) ? v.map(sort)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const p = path.join(dir, f), raw = fs.readFileSync(p, "utf8");
  try { fs.writeFileSync(p, JSON.stringify(sort(JSON.parse(raw)), null, 1) + "\n"); } catch {}
}' "$OUT"
