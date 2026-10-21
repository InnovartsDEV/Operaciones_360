
-- AlterTable
ALTER TABLE "waste_request_items" ADD COLUMN     "line_value" DECIMAL(14,2),
ADD COLUMN     "tarifa_residuo_id" UUID;

-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "tarifa_vehiculo_id" UUID,
ADD COLUMN     "transport_value" DECIMAL(14,2),
ADD COLUMN     "vehicle_tariff_value" DECIMAL(14,2);

-- CreateTable
CREATE TABLE "tarifa_residuo" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "waste_type_id" UUID NOT NULL,
    "tratamiento_id" UUID NOT NULL,
    "measurement_unit_id" UUID NOT NULL,
    "value" DECIMAL(14,2) NOT NULL,
    "annual_increase_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "status" "TariffStatus" NOT NULL DEFAULT 'ACTIVA',
    "expires_at" DATE,
    "value_updated_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tarifa_residuo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarifa_vehiculo" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vehicle_type_id" UUID NOT NULL,
    "value" DECIMAL(14,2) NOT NULL,
    "annual_increase_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "status" "TariffStatus" NOT NULL DEFAULT 'ACTIVA',
    "expires_at" DATE,
    "value_updated_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tarifa_vehiculo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cliente_tarifa_residuo" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "client_id" UUID NOT NULL,
    "tarifa_residuo_id" UUID NOT NULL,
    "negotiated_value" DECIMAL(14,2),
    "valid_from" DATE,
    "valid_until" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cliente_tarifa_residuo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cliente_tarifa_vehiculo" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "client_id" UUID NOT NULL,
    "tarifa_vehiculo_id" UUID NOT NULL,
    "negotiated_value" DECIMAL(14,2),
    "valid_from" DATE,
    "valid_until" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cliente_tarifa_vehiculo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarifa_migracion_pendiente" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "original_tariff_id" UUID NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tarifa_migracion_pendiente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tarifa_residuo_organization_id_idx" ON "tarifa_residuo"("organization_id");

-- CreateIndex
CREATE INDEX "tarifa_residuo_waste_type_id_idx" ON "tarifa_residuo"("waste_type_id");

-- CreateIndex
CREATE INDEX "tarifa_residuo_tratamiento_id_idx" ON "tarifa_residuo"("tratamiento_id");

-- CreateIndex
CREATE UNIQUE INDEX "tarifa_residuo_organization_id_name_key" ON "tarifa_residuo"("organization_id", "name") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "tarifa_residuo_organization_id_waste_type_id_tratamiento_id_key" ON "tarifa_residuo"("organization_id", "waste_type_id", "tratamiento_id", "measurement_unit_id") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "tarifa_vehiculo_organization_id_idx" ON "tarifa_vehiculo"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "tarifa_vehiculo_organization_id_name_key" ON "tarifa_vehiculo"("organization_id", "name") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "tarifa_vehiculo_organization_id_vehicle_type_id_key" ON "tarifa_vehiculo"("organization_id", "vehicle_type_id") WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "cliente_tarifa_residuo_tarifa_residuo_id_idx" ON "cliente_tarifa_residuo"("tarifa_residuo_id");

-- CreateIndex
CREATE UNIQUE INDEX "cliente_tarifa_residuo_client_id_tarifa_residuo_id_key" ON "cliente_tarifa_residuo"("client_id", "tarifa_residuo_id");

-- CreateIndex
CREATE INDEX "cliente_tarifa_vehiculo_tarifa_vehiculo_id_idx" ON "cliente_tarifa_vehiculo"("tarifa_vehiculo_id");

-- CreateIndex
CREATE UNIQUE INDEX "cliente_tarifa_vehiculo_client_id_tarifa_vehiculo_id_key" ON "cliente_tarifa_vehiculo"("client_id", "tarifa_vehiculo_id");

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_tarifa_vehiculo_id_fkey" FOREIGN KEY ("tarifa_vehiculo_id") REFERENCES "tarifa_vehiculo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_request_items" ADD CONSTRAINT "waste_request_items_tarifa_residuo_id_fkey" FOREIGN KEY ("tarifa_residuo_id") REFERENCES "tarifa_residuo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifa_residuo" ADD CONSTRAINT "tarifa_residuo_waste_type_id_fkey" FOREIGN KEY ("waste_type_id") REFERENCES "tipo_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifa_residuo" ADD CONSTRAINT "tarifa_residuo_tratamiento_id_fkey" FOREIGN KEY ("tratamiento_id") REFERENCES "tratamientos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifa_residuo" ADD CONSTRAINT "tarifa_residuo_measurement_unit_id_fkey" FOREIGN KEY ("measurement_unit_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarifa_vehiculo" ADD CONSTRAINT "tarifa_vehiculo_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "parameters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_residuo" ADD CONSTRAINT "cliente_tarifa_residuo_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_residuo" ADD CONSTRAINT "cliente_tarifa_residuo_tarifa_residuo_id_fkey" FOREIGN KEY ("tarifa_residuo_id") REFERENCES "tarifa_residuo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_vehiculo" ADD CONSTRAINT "cliente_tarifa_vehiculo_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cliente_tarifa_vehiculo" ADD CONSTRAINT "cliente_tarifa_vehiculo_tarifa_vehiculo_id_fkey" FOREIGN KEY ("tarifa_vehiculo_id") REFERENCES "tarifa_vehiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


INSERT INTO "tarifa_residuo" (
    "id", "organization_id", "name", "waste_type_id", "tratamiento_id", "measurement_unit_id",
    "value", "annual_increase_percent", "status", "expires_at", "value_updated_at",
    "deleted_at", "created_at", "updated_at"
)
SELECT
    t."id", t."organization_id", t."name", t."waste_type_id", t."tratamiento_id", r."default_measurement_unit_id",
    t."value", t."annual_increase_percent", t."status", t."expires_at", t."value_updated_at",
    t."deleted_at", t."created_at", t."updated_at"
FROM "tariffs" t
JOIN "tipo_residuo" r ON r."id" = t."waste_type_id"
WHERE t."tratamiento_id" IS NOT NULL
  AND r."default_measurement_unit_id" IS NOT NULL
ORDER BY t."deleted_at" NULLS FIRST, t."updated_at" DESC
ON CONFLICT DO NOTHING;

INSERT INTO "tarifa_vehiculo" (
    "id", "organization_id", "name", "vehicle_type_id",
    "value", "annual_increase_percent", "status", "expires_at", "value_updated_at",
    "deleted_at", "created_at", "updated_at"
)
SELECT
    t."id", t."organization_id", t."name", p."id",
    t."value", t."annual_increase_percent", t."status", t."expires_at", t."value_updated_at",
    t."deleted_at", t."created_at", t."updated_at"
FROM "tariffs" t
JOIN "parameters" p
    ON t."vehicle_type_id" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   AND p."id" = t."vehicle_type_id"::uuid
WHERE t."waste_type_id" IS NULL
  AND t."tratamiento_id" IS NULL
ORDER BY t."deleted_at" NULLS FIRST, t."updated_at" DESC
ON CONFLICT DO NOTHING;

INSERT INTO "tarifa_migracion_pendiente" ("original_tariff_id", "organization_id", "name", "reason")
SELECT t."id", t."organization_id", t."name", 'Tarifa con residuo y tratamiento: se migró solo como tarifa de residuo, el tipo de vehículo se descartó'
FROM "tariffs" t
WHERE t."vehicle_type_id" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "tarifa_residuo" tr WHERE tr."id" = t."id");

INSERT INTO "tarifa_migracion_pendiente" ("original_tariff_id", "organization_id", "name", "reason")
SELECT t."id", t."organization_id", t."name",
    CASE
        WHEN t."waste_type_id" IS NOT NULL AND t."tratamiento_id" IS NOT NULL
             AND EXISTS (SELECT 1 FROM "tipo_residuo" r WHERE r."id" = t."waste_type_id" AND r."default_measurement_unit_id" IS NOT NULL)
            THEN 'Duplicada: ya existe una tarifa de residuo con el mismo residuo, tratamiento y unidad'
        WHEN t."waste_type_id" IS NOT NULL AND t."tratamiento_id" IS NOT NULL
            THEN 'El residuo no tiene unidad de medida por defecto'
        WHEN t."waste_type_id" IS NOT NULL OR t."tratamiento_id" IS NOT NULL
            THEN 'Tarifa sin residuo o sin tratamiento'
        WHEN t."vehicle_type_id" IS NOT NULL
             AND EXISTS (SELECT 1 FROM "parameters" p WHERE p."id"::text = t."vehicle_type_id")
            THEN 'Duplicada: ya existe una tarifa de vehículo para ese tipo de vehículo'
        WHEN t."vehicle_type_id" IS NOT NULL
            THEN 'El tipo de vehículo no existe'
        ELSE 'Tarifa sin residuo, tratamiento ni tipo de vehículo'
    END
FROM "tariffs" t
WHERE NOT EXISTS (SELECT 1 FROM "tarifa_residuo" tr WHERE tr."id" = t."id")
  AND NOT EXISTS (SELECT 1 FROM "tarifa_vehiculo" tv WHERE tv."id" = t."id");

INSERT INTO "cliente_tarifa_residuo" (
    "id", "client_id", "tarifa_residuo_id", "negotiated_value", "valid_from", "valid_until", "created_at", "updated_at"
)
SELECT ct."id", ct."client_id", ct."tariff_id", ct."negotiated_value", ct."valid_from", ct."valid_until", ct."created_at", ct."updated_at"
FROM "client_tariffs" ct
WHERE EXISTS (SELECT 1 FROM "tarifa_residuo" tr WHERE tr."id" = ct."tariff_id");

INSERT INTO "cliente_tarifa_vehiculo" (
    "id", "client_id", "tarifa_vehiculo_id", "negotiated_value", "valid_from", "valid_until", "created_at", "updated_at"
)
SELECT ct."id", ct."client_id", ct."tariff_id", ct."negotiated_value", ct."valid_from", ct."valid_until", ct."created_at", ct."updated_at"
FROM "client_tariffs" ct
WHERE EXISTS (SELECT 1 FROM "tarifa_vehiculo" tv WHERE tv."id" = ct."tariff_id");

UPDATE "waste_request_items" i
SET "tarifa_residuo_id" = i."tariff_id"
WHERE i."tariff_id" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "tarifa_residuo" tr WHERE tr."id" = i."tariff_id");
