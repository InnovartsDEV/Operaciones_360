-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN     "contract_type" TEXT,
ADD COLUMN     "is_waste_generator" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "waste_generator_name" TEXT;
