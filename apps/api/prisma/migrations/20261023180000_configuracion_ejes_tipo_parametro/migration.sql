INSERT INTO "parameter_types" ("code", "name", "is_system", "organization_id", "updated_at")
SELECT 'TIPO_VEHICULO', 'Tipo de Vehículo', true, NULL, CURRENT_TIMESTAMP
WHERE NOT EXISTS (
    SELECT 1 FROM "parameter_types" WHERE "code" = 'TIPO_VEHICULO' AND "deleted_at" IS NULL
);

INSERT INTO "parameters" (
    "id", "parameter_type_id", "organization_id", "code", "name", "description",
    "active", "deleted_at", "attributes", "created_at", "updated_at"
)
SELECT
    tv."id",
    (SELECT pt."id" FROM "parameter_types" pt WHERE pt."code" = 'TIPO_VEHICULO' AND pt."deleted_at" IS NULL ORDER BY pt."created_at" LIMIT 1),
    tv."organization_id",
    tv."code",
    tv."name",
    tv."description",
    tv."active",
    tv."deleted_at",
    '{}'::jsonb,
    tv."created_at",
    tv."updated_at"
FROM "tipo_vehiculo" tv;

ALTER TABLE "vehicles" ADD COLUMN "codigo_runt" TEXT;

UPDATE "vehicles" v
SET "codigo_runt" = tv."codigo_runt"
FROM "tipo_vehiculo" tv
WHERE v."vehicle_type_id" = tv."id"
  AND tv."codigo_runt" IS NOT NULL;

ALTER TABLE "configuracion_ejes"
ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "organization_id" TEXT;

UPDATE "configuracion_ejes" c
SET "organization_id" = tv."organization_id"
FROM "tipo_vehiculo" tv
WHERE c."vehicle_type_id" = tv."id";

ALTER TABLE "configuracion_ejes" ALTER COLUMN "organization_id" SET NOT NULL;

ALTER TABLE "waste_requests" ADD COLUMN "axle_configuration_id" UUID;

UPDATE "waste_requests" w
SET "axle_configuration_id" = c."id"
FROM "configuracion_ejes" c
WHERE w."vehicle_type_id" IS NOT NULL
  AND c."vehicle_type_id" = w."vehicle_type_id"
  AND c."deleted_at" IS NULL
  AND (
      SELECT count(*) FROM "configuracion_ejes" c2
      WHERE c2."vehicle_type_id" = w."vehicle_type_id" AND c2."deleted_at" IS NULL
  ) = 1;

ALTER TABLE "configuracion_ejes" DROP CONSTRAINT "configuracion_ejes_vehicle_type_id_fkey";
ALTER TABLE "tarifa_vehiculo" DROP CONSTRAINT "tarifa_vehiculo_vehicle_type_id_fkey";
ALTER TABLE "tariffs" DROP CONSTRAINT "tariffs_vehicle_type_id_fkey";
ALTER TABLE "vehicles" DROP CONSTRAINT "vehicles_vehicle_type_id_fkey";
ALTER TABLE "waste_requests" DROP CONSTRAINT "waste_requests_vehicle_type_id_fkey";
ALTER TABLE "tipo_vehiculo" DROP CONSTRAINT "tipo_vehiculo_capacidad_unidad_id_fkey";

DROP TABLE "tipo_vehiculo";

CREATE INDEX "configuracion_ejes_organization_id_idx" ON "configuracion_ejes"("organization_id");
CREATE INDEX "waste_requests_axle_configuration_id_idx" ON "waste_requests"("axle_configuration_id");

ALTER TABLE "configuracion_ejes" ADD CONSTRAINT "configuracion_ejes_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_axle_configuration_id_fkey" FOREIGN KEY ("axle_configuration_id") REFERENCES "configuracion_ejes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tarifa_vehiculo" ADD CONSTRAINT "tarifa_vehiculo_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
