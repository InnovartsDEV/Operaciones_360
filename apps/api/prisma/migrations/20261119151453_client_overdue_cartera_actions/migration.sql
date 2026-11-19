-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "allow_overdue_cartera_actions" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "overdue_cartera_actions_at" TIMESTAMP(3),
ADD COLUMN     "overdue_cartera_actions_by" TEXT,
ADD COLUMN     "overdue_cartera_actions_reason" TEXT;
