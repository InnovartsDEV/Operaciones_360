-- DropForeignKey
ALTER TABLE "clients" DROP CONSTRAINT "clients_id_assigned_user_fkey";

-- DropIndex
DROP INDEX "clients_id_assigned_user_idx";

-- AlterTable
ALTER TABLE "clients" DROP COLUMN "id_assigned_user",
ADD COLUMN     "id_assigned_member" TEXT;

-- CreateIndex
CREATE INDEX "clients_id_assigned_member_idx" ON "clients"("id_assigned_member");

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_id_assigned_member_fkey" FOREIGN KEY ("id_assigned_member") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
