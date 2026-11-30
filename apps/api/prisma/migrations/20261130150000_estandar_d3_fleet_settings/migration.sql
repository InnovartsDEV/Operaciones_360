-- Modelo estandar, D3 (F3.7): que exige cada empresa al registrar un vehiculo o equipo.
-- Las empresas que ya existen quedan como hoy (placa, configuracion de ejes y tara
-- obligatorias). Una empresa sin fila no exige ninguna: es el caso de las empresas nuevas.

CREATE TABLE "organization_fleet_settings" (
    "organization_id" UUID NOT NULL,
    "requires_plate" BOOLEAN NOT NULL DEFAULT false,
    "requires_axle_configuration" BOOLEAN NOT NULL DEFAULT false,
    "requires_tare_weight" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organization_fleet_settings_pkey" PRIMARY KEY ("organization_id")
);

ALTER TABLE "organization_fleet_settings" ADD CONSTRAINT "organization_fleet_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "organization_fleet_settings" ("organization_id", "requires_plate", "requires_axle_configuration", "requires_tare_weight", "updated_at")
SELECT "id", true, true, true, CURRENT_TIMESTAMP FROM "organization";
