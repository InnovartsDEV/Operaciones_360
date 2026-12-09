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

q() { docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc "$1" | head -1; }

tbl() { [ "$(q "select to_regclass('$1') is not null")" = "t" ] && echo "$1" || echo "$2"; }

# Precalentamiento (D5): la vista semanal crea los servicios de las rutas fijas de sus 7 días en paralelo,
# así que el orden de creación y los números de servicio cambian en cada corrida. Se crean antes, un día
# a la vez y en orden, desde la semana del primer servicio hasta dos semanas después de hoy.
while read -r d; do
  [ -n "$d" ] && curl -s -b "$JAR" "$API/schedule?date=$d" > /dev/null
done < <(docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc \
  "select to_char(d, 'YYYY-MM-DD') from generate_series(
     (select date_trunc('week', least(min(service_date), current_date)) from $(tbl trip_stops scheduled_services)),
     date_trunc('week', current_date) + interval '13 days', interval '1 day') d")

WRT=$(tbl orders waste_requests)
WR=$(q "select id from $WRT where status = 'PROGRAMADA' and deleted_at is null order by folio limit 1")
WR_EXEC=$(q "select id from $WRT where status in ('EN_EJECUCION','CERRADA') and deleted_at is null order by folio limit 1")
TRIP=$(q "select id from $(tbl weighings disposal_trips) order by ticket_number limit 1")
SVC=$(q "select id from $(tbl trip_stops scheduled_services) where status = 'EJECUTADO' order by service_number limit 1")
ROUTE=$(q "select id from $(tbl route_templates fixed_routes) limit 1")
CLIENT=$(q "select c.id from clients c join $WRT w on w.client_id = c.id where w.deleted_at is null and c.deleted_at is null order by c.code limit 1")
VEH=$(q "select id from vehicles where client_id is null and deleted_at is null order by plate limit 1")
WEEK=$(q "select to_char(min(service_date), 'YYYY-MM-DD') from $(tbl trip_stops scheduled_services)")
# Casos creados por scripts/modelo-estandar/casos (día fijo en que se crearon, no "hoy").
VEH_CASOS=$(q "select id from vehicles where plate = 'PRB101' and deleted_at is null")
ROUTE_CASOS=$(q "select id from $(tbl route_templates fixed_routes) where name = 'Ruta prueba estándar'")
CASOS_DAY=$(q "select to_char(min(service_date), 'YYYY-MM-DD') from $(tbl trip_stops scheduled_services) where label like '%(prueba estándar)'")
VEH_CLIENT=$(q "select id from vehicles where client_id is not null and deleted_at is null order by plate limit 1")
DRV=$(q "select id from drivers where client_id is null and deleted_at is null order by number_document limit 1")
CARRIER=$(q "select id from $(tbl carriers transportation_companies) where deleted_at is null order by number_document limit 1")
ASSIGN=$(q "select id from $(tbl vehicle_assignments vehicle_assigned) where deleted_at is null order by created_at limit 1")
CREW=$(q "select id from $(tbl crew_members driver_crew_members) order by document_number limit 1")

ENDPOINTS=(
  "admin/system-settings"
  "orders"
  "orders/$WR"
  "orders/$WR_EXEC"
  "orders/reports/summary"
  "clients"
  "clients?search=a"
  "clients/$CLIENT"
  "items"
  "items?search=ace"
  "items?active=true&sort=name"
  "disposal-sites"
  "route-templates/client-waste-types?clientId=$CLIENT&date=$WEEK"
  "route-templates/client-waste-types?clientId=$CLIENT&date=$WEEK&search=a"
  "clients/$CLIENT/tariffs/items"
  "clients/$CLIENT/tariffs/vehicles"
  "clients/$CLIENT/generators"
  "clients/$CLIENT/fleet"
  "tariffs/items"
  "tariffs/vehicles"
  "treatments"
  "vehicles"
  "vehicles/$VEH"
  "drivers"
  "route-templates"
  "route-templates/$ROUTE"
  "schedule/week?start=$WEEK"
  "schedule/services/$SVC/detail"
  "delivery-proposals"
  "delivery-proposals?tab=history"
  "delivery-proposals/pending-count"
  "carriers"
  "zones"
  "crew-members"
  "vehicles/$VEH_CASOS/technical-sheet"
  "route-templates/$ROUTE_CASOS"
  "schedule/week?start=$CASOS_DAY"
  "weighings/trips?date=$CASOS_DAY"
  "weighings/trips"
  "weighings/trips/$TRIP/detail"
  "weighings/trips/$TRIP/evidence"
  "vehicles?owner=bioger"
  "vehicles?owner=clients"
  "vehicles/$VEH_CLIENT"
  "drivers/$DRV"
  "carriers/$CARRIER"
  "vehicle-assignments"
  "vehicle-assignments/$ASSIGN"
  "crew-members/$CREW"
  "scales"
  "axle-configurations"
  "orders/catalogs"
)

# Vehículos con documentos: el semáforo pasa del JSON a resource_documents en D3.
if [ "$(q "select to_regclass('resource_documents') is not null")" = "t" ]; then
  VEH_DOCS_SQL="select id from vehicles where id in (select vehicle_id from resource_documents) order by plate"
else
  VEH_DOCS_SQL="select id from vehicles where documents::text not in ('{}', 'null') order by plate"
fi
while read -r id; do
  [ -n "$id" ] && ENDPOINTS+=("vehicles/$id")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc "$VEH_DOCS_SQL")

# Viajes de báscula: el listado filtra por un solo día (hoy por defecto), así que se pide cada fecha con viajes.
while read -r d; do
  [ -n "$d" ] && ENDPOINTS+=("weighings/trips?date=$d")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc \
  "select distinct to_char(service_date, 'YYYY-MM-DD') from $(tbl weighings disposal_trips) order by 1")

# Solicitudes y propuestas sintéticas (casos/04-sinteticos.sql).
while read -r id; do
  [ -n "$id" ] && ENDPOINTS+=("orders/$id")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc \
  "select id from $WRT where folio like 'SIN-%' order by folio")
while read -r id; do
  [ -n "$id" ] && ENDPOINTS+=("delivery-proposals/$id")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc \
  "select id from $(tbl schedule_proposals waste_request_delivery_proposals) order by folio")

# Detalle de cada viaje de báscula: es lo que más cambia con la migración (trip_stop, weighing, trip_stop_line).
while read -r t; do
  [ -n "$t" ] && ENDPOINTS+=("weighings/trips/$t/detail")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc \
  "select id from $(tbl weighings disposal_trips) order by ticket_number")

# D4: cada solicitud viva con sus documentos, filtros de la lista y configuración.
ENDPOINTS+=(
  "orders?status=PROGRAMADA"
  "orders?clientId=$CLIENT"
  "orders?search=a"
  "orders/notification-settings"
  "orders/export"
)
while read -r id; do
  [ -n "$id" ] && ENDPOINTS+=("orders/$id" "orders/$id/documents")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc \
  "select id from $WRT where deleted_at is null order by folio")

ids() { docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc "$1"; }
SVT=$(tbl trip_stops scheduled_services)
RTT=$(tbl route_templates fixed_routes)
PRT=$(tbl schedule_proposals waste_request_delivery_proposals)
DTT=$(tbl weighings disposal_trips)
ENTRY_WEIGHING=$([ "$DTT" = weighings ] && echo weighing_id || echo trip_id)
ENT=$(tbl weighing_entries disposal_trip_entries)
ENT_STOP=$([ "$ENT" = weighing_entries ] && echo trip_stop_id || echo scheduled_service_id)

# D5: planeación y ejecución. Cada ruta, cada servicio, cada semana con servicios, cada tiquete y sus fotos.
ENDPOINTS+=(
  "schedule?date=$WEEK"
  "schedule/services?from=$WEEK&limit=200"
  "schedule/services?from=$WEEK&overdue=true&limit=200"
  "schedule/services?from=$WEEK&source=FIXED_ROUTE&limit=200"
  "route-templates/client-final-destinations?clientId=$CLIENT"
  "route-templates/client-reference/$CLIENT"
  "organization/weighing-settings"
)
while read -r id; do [ -n "$id" ] && ENDPOINTS+=("route-templates/$id"); done < <(ids "select id from $RTT order by id")
while read -r d; do
  [ -n "$d" ] && ENDPOINTS+=("schedule/week?start=$d" "schedule/week-summary?start=$d")
done < <(ids "select distinct to_char(date_trunc('week', service_date), 'YYYY-MM-DD') from $SVT where service_date is not null order by 1")
while read -r d v; do
  [ -n "$d" ] && ENDPOINTS+=("schedule/planned-stops?date=$d&vehicleId=$v")
done < <(ids "select distinct to_char(service_date, 'YYYY-MM-DD') || ' ' || vehicle_id from $SVT where service_date is not null and vehicle_id is not null order by 1" | tr '|' ' ')
while read -r id; do
  [ -n "$id" ] && ENDPOINTS+=("schedule/services/$id/detail" "weighings/services/$id/weighing-info")
done < <(ids "select id from $SVT order by id")
while read -r id; do [ -n "$id" ] && ENDPOINTS+=("weighings/trips/$id/evidence"); done < <(ids "select id from $DTT order by id")
if [ "$(tbl stop_evidences x)" = "stop_evidences" ]; then
  PHOTOS_SQL="select distinct e.$ENTRY_WEIGHING || ' ' || r.trip_stop_id || ' ' || ph.id from stop_evidences ph join trip_stop_results r on r.id = ph.trip_stop_result_id join $ENT e on e.$ENT_STOP = r.trip_stop_id order by 1"
else
  PHOTOS_SQL="select distinct e.trip_id || ' ' || r.scheduled_service_id || ' ' || ph.id from scheduled_service_result_photos ph join scheduled_service_results r on r.id = ph.scheduled_service_result_id join disposal_trip_entries e on e.scheduled_service_id = r.scheduled_service_id order by 1"
fi
while read -r t s p; do
  [ -n "$t" ] && ENDPOINTS+=("weighings/trips/$t/evidence/$s/photos/$p")
done < <(ids "$PHOTOS_SQL" 2>/dev/null | tr '|' ' ')
while read -r id; do [ -n "$id" ] && ENDPOINTS+=("delivery-proposals/$id"); done < <(ids "select id from $PRT order by id")

for ep in "${ENDPOINTS[@]}"; do
  name=$(echo "$ep" | sed -E 's#[/?=&]#_#g')
  code=$(curl -s -b "$JAR" -o "$OUT/$name.json" -w '%{http_code}' "$API/$ep")
  echo "$code $ep"
done | tee "$OUT/_status.txt"

# D4: portal del cliente, con el cliente de prueba (reset.ps1 le pone la clave del usuario QA).
PJAR="$(dirname "$JAR")/cookies-portal.txt"
rm -f "$PJAR"
curl -s -c "$PJAR" -b "$PJAR" -H 'content-type: application/json' -H 'origin: http://localhost:5173' \
  -d '{"email":"qa+portal-garcia@bioger.test","password":"Estandar#2026x"}' "$API/auth/sign-in/email" > /dev/null
PORTAL_CLIENT=$(q "select cpa.client_id from client_portal_accounts cpa join users u on u.id = cpa.user_id where u.email = 'qa+portal-garcia@bioger.test'")
PORTAL_ORG=$(q "select organization_id from client_portal_accounts where client_id = '$PORTAL_CLIENT'")
PORTAL=(
  "customer-portal/waste-requests"
  "customer-portal/organizations"
  "customer-portal/organizations/$PORTAL_ORG/profile"
  "customer-portal/organizations/$PORTAL_ORG/deliveries/references"
  "customer-portal/organizations/$PORTAL_ORG/deliveries/proposals"
  "customer-portal/organizations/$PORTAL_ORG/deliveries/recurring"
  "customer-portal/organizations/$PORTAL_ORG/generators"
  "customer-portal/organizations/$PORTAL_ORG/reports/weighings"
  "customer-portal/notifications"
  "customer-portal/services"
)
while read -r id; do
  [ -n "$id" ] && PORTAL+=("customer-portal/waste-requests/$id" "customer-portal/waste-requests/$id/documents" "customer-portal/waste-requests/$id/quote-documents")
done < <(docker compose exec -T postgres-estandar psql -U estandar -d "${CASOS_DB:-estandar}" -tAc \
  "select id from $WRT where client_id = '$PORTAL_CLIENT' and deleted_at is null order by folio")
while read -r id; do [ -n "$id" ] && PORTAL+=("customer-portal/services/$id"); done < <(ids "select id from $SVT where client_id = '$PORTAL_CLIENT' order by id")
while read -r id; do [ -n "$id" ] && PORTAL+=("customer-portal/weighings/$id"); done < <(ids "select distinct $ENTRY_WEIGHING from $ENT where client_id = '$PORTAL_CLIENT' order by 1" 2>/dev/null)
for ep in "${PORTAL[@]}"; do
  name="portal_$(echo "$ep" | sed -E 's#[/?=&]#_#g')"
  code=$(curl -s -b "$PJAR" -o "$OUT/$name.json" -w '%{http_code}' "$API/$ep")
  echo "$code portal $ep"
done | tee -a "$OUT/_status.txt"

# D5: portal del conductor, con conductor.a (reset.ps1 le pone la clave del usuario QA).
DJAR="$(dirname "$JAR")/cookies-driver.txt"
rm -f "$DJAR"
curl -s -c "$DJAR" -b "$DJAR" -H 'content-type: application/json' -H 'origin: http://localhost:5173' \
  -d '{"email":"conductor.a@local.test","password":"Estandar#2026x"}' "$API/auth/sign-in/email" > /dev/null
DRIVER_A=$(q "select d.id from drivers d join users u on u.id = d.user_id where u.email = 'conductor.a@local.test'")
DRIVER=(
  "driver-portal/profile"
  "driver-portal/services/today"
  "driver-portal/services/upcoming"
  "driver-portal/disposal"
  "driver-portal/routes"
  "driver-portal/vehicle"
  "driver-portal/vehicle/departures"
  "driver-portal/history"
  "driver-portal/notifications"
)
while read -r id; do [ -n "$id" ] && DRIVER+=("driver-portal/routes/$id"); done < <(ids "select id from $RTT where driver_id = '$DRIVER_A' order by id")
while read -r id; do
  [ -n "$id" ] && DRIVER+=("driver-portal/services/$id" "driver-portal/services/$id/waste-types")
done < <(ids "select id from $SVT where driver_id = '$DRIVER_A' order by id")
for ep in "${DRIVER[@]}"; do
  name="driver_$(echo "$ep" | sed -E 's#[/?=&]#_#g')"
  code=$(curl -s -b "$DJAR" -o "$OUT/$name.json" -w '%{http_code}' "$API/$ep")
  echo "$code driver $ep"
done | tee -a "$OUT/_status.txt"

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
