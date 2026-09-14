-- CreateEnum
CREATE TYPE "ClientCreditStudyStatus" AS ENUM ('APROBADO', 'RECHAZADO');

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "credit_limit" DECIMAL,
ADD COLUMN     "credit_study_at" TIMESTAMP(3),
ADD COLUMN     "credit_study_by" TEXT,
ADD COLUMN     "credit_study_reason" TEXT,
ADD COLUMN     "credit_study_status" "ClientCreditStudyStatus";

-- AlterTable
ALTER TABLE "system_settings" ALTER COLUMN "auth_gradient_from" SET DEFAULT '#f97316',
ALTER COLUMN "auth_gradient_to" SET DEFAULT '#fb923c',
ALTER COLUMN "particle_color" SET DEFAULT '#f97316';
