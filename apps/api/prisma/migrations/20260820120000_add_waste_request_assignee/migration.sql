-- AlterTable
ALTER TABLE "waste_requests" ADD COLUMN "assigned_member_id" TEXT;

-- CreateIndex
CREATE INDEX "waste_requests_assigned_member_id_idx" ON "waste_requests"("assigned_member_id");

-- AddForeignKey
ALTER TABLE "waste_requests" ADD CONSTRAINT "waste_requests_assigned_member_id_fkey" FOREIGN KEY ("assigned_member_id") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;