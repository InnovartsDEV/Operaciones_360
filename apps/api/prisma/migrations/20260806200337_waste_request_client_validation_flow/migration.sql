-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "WasteRequestStatus" ADD VALUE 'PENDIENTE_VALIDACION_CLIENTE';
ALTER TYPE "WasteRequestStatus" ADD VALUE 'PENDIENTE_COTIZACION';
ALTER TYPE "WasteRequestStatus" ADD VALUE 'COTIZADA';
ALTER TYPE "WasteRequestStatus" ADD VALUE 'ACEPTADA_CLIENTE';
ALTER TYPE "WasteRequestStatus" ADD VALUE 'RECHAZADA_CLIENTE';

-- CreateTable
CREATE TABLE "waste_request_notification_settings" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "commercial_emails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accounting_emails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waste_request_notification_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_portal_accounts" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "invited_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activated_at" TIMESTAMP(3),

    CONSTRAINT "client_portal_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "waste_request_notification_settings_organization_id_key" ON "waste_request_notification_settings"("organization_id");

-- CreateIndex
CREATE INDEX "client_portal_accounts_organization_id_idx" ON "client_portal_accounts"("organization_id");

-- CreateIndex
CREATE INDEX "client_portal_accounts_user_id_idx" ON "client_portal_accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "client_portal_accounts_client_id_user_id_key" ON "client_portal_accounts"("client_id", "user_id");

-- AddForeignKey
ALTER TABLE "client_portal_accounts" ADD CONSTRAINT "client_portal_accounts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_portal_accounts" ADD CONSTRAINT "client_portal_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
