-- Enforce one Member row per (organization, user) pair. Needed so the new
-- superadmin "support access" flow (apps/api/src/modules/organizations) can
-- safely upsert a Member row instead of racing a findFirst-then-create.
CREATE UNIQUE INDEX "member_organizationId_userId_key" ON "member"("organizationId", "userId");
