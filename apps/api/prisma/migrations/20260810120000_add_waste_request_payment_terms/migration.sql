-- CreateEnum
CREATE TYPE "WasteRequestPaymentTerms" AS ENUM ('CONTADO', 'CREDITO');

-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN "payment_terms" "WasteRequestPaymentTerms" NOT NULL DEFAULT 'CONTADO';
