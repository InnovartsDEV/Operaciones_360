-- Modelo estandar, D5.5b: direcciones de recoleccion a locations (kind CLIENT_SITE).
-- Decision del dueno (2026-12-01): el codigo sigue leyendo y escribiendo el texto de la direccion;
-- la base crea o reutiliza la sede del cliente y la amarra al pedido (orders.pickup_location_id) y a
-- la parada de ruta fija (route_template_stops.location_id). El cambio de codigo va despues, con los
-- flujos de Gan Dynamic.
-- Una sede es unica por cliente + direccion + ciudad + departamento (sin mayusculas ni espacios de mas).
-- Si un pedido cambia de direccion, la sede vieja se queda: es historia del cliente.
-- Las pantallas de celdas filtran kind = FACILITY, asi que las sedes no aparecen ahi.

ALTER TABLE "locations" ADD COLUMN "city" TEXT, ADD COLUMN "department" TEXT;

ALTER TABLE "orders" ADD COLUMN "pickup_location_id" UUID;
CREATE INDEX "orders_pickup_location_id_idx" ON "orders"("pickup_location_id");
ALTER TABLE "orders" ADD CONSTRAINT "orders_pickup_location_id_fkey" FOREIGN KEY ("pickup_location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "route_template_stops" ADD COLUMN "location_id" UUID;
CREATE INDEX "route_template_stops_location_id_idx" ON "route_template_stops"("location_id");
ALTER TABLE "route_template_stops" ADD CONSTRAINT "route_template_stops_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE FUNCTION "locations_norm"(value TEXT) RETURNS TEXT AS $$
  SELECT lower(btrim(regexp_replace(coalesce(value, ''), '\s+', ' ', 'g')));
$$ LANGUAGE sql IMMUTABLE;

-- Devuelve la sede del cliente para esa direccion; la crea si no existe. Sin direccion devuelve NULL.
CREATE FUNCTION "locations_client_site"(org UUID, client UUID, addr TEXT, town TEXT, dept TEXT, p_lat DOUBLE PRECISION, p_lng DOUBLE PRECISION)
RETURNS UUID AS $$
DECLARE
  site UUID;
  norm TEXT := "locations_norm"(addr);
BEGIN
  IF client IS NULL OR norm = '' THEN
    RETURN NULL;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('locations_client_site:' || client::text));
  SELECT l."id" INTO site
  FROM "locations" l
  WHERE l."kind" = 'CLIENT_SITE' AND l."client_id" = client AND l."deleted_at" IS NULL
    AND "locations_norm"(l."address") = norm
    AND "locations_norm"(l."city") = "locations_norm"(town)
    AND "locations_norm"(l."department") = "locations_norm"(dept)
  ORDER BY l."created_at", l."id"
  LIMIT 1;
  IF site IS NOT NULL THEN
    IF p_lat IS NOT NULL AND p_lng IS NOT NULL THEN
      UPDATE "locations" SET "lat" = p_lat, "lng" = p_lng, "updated_at" = CURRENT_TIMESTAMP
      WHERE "id" = site AND "lat" IS NULL AND "lng" IS NULL;
    END IF;
    RETURN site;
  END IF;
  INSERT INTO "locations" ("organization_id", "kind", "client_id", "code", "name", "address", "city", "department", "lat", "lng", "updated_at")
  VALUES (org, 'CLIENT_SITE', client,
          'SEDE-' || upper(substr(md5(client::text || '|' || norm || '|' || "locations_norm"(town) || '|' || "locations_norm"(dept)), 1, 10)),
          left(btrim(regexp_replace(addr, '\s+', ' ', 'g')), 200), btrim(regexp_replace(addr, '\s+', ' ', 'g')),
          nullif(btrim(town), ''), nullif(btrim(dept), ''), p_lat, p_lng, CURRENT_TIMESTAMP)
  RETURNING "id" INTO site;
  RETURN site;
END;
$$ LANGUAGE plpgsql;

-- La base decide la sede; lo que mande el codigo en pickup_location_id / location_id no cuenta.
CREATE FUNCTION "orders_pickup_location"() RETURNS trigger AS $$
BEGIN
  NEW."pickup_location_id" := "locations_client_site"(
    NEW."organization_id", NEW."client_id", NEW."pickup_address", NEW."pickup_city", NEW."pickup_department",
    NEW."pickup_lat", NEW."pickup_lng");
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "orders_pickup_location"
  BEFORE INSERT OR UPDATE OF "client_id", "pickup_address", "pickup_city", "pickup_department", "pickup_lat", "pickup_lng", "pickup_location_id"
  ON "orders"
  FOR EACH ROW EXECUTE FUNCTION "orders_pickup_location"();

CREATE FUNCTION "route_template_stops_location"() RETURNS trigger AS $$
BEGIN
  NEW."location_id" := "locations_client_site"(
    (SELECT t."organization_id" FROM "route_templates" t WHERE t."id" = NEW."route_template_id"),
    NEW."client_id", NEW."address", NULL, NULL, NEW."lat", NEW."lng");
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "route_template_stops_location"
  BEFORE INSERT OR UPDATE OF "route_template_id", "client_id", "address", "lat", "lng", "location_id"
  ON "route_template_stops"
  FOR EACH ROW EXECUTE FUNCTION "route_template_stops_location"();

UPDATE "orders" SET "pickup_address" = "pickup_address" WHERE "pickup_address" IS NOT NULL;
UPDATE "route_template_stops" SET "address" = "address" WHERE "address" IS NOT NULL;
