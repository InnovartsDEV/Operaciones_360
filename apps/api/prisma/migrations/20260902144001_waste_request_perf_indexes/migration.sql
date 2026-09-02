-- CreateIndex
CREATE INDEX "parameter_types_organization_id_deleted_at_idx" ON "parameter_types"("organization_id", "deleted_at");

-- CreateIndex
CREATE INDEX "parameters_organization_id_parameter_type_id_deleted_at_idx" ON "parameters"("organization_id", "parameter_type_id", "deleted_at");

-- CreateIndex
CREATE INDEX "waste_requests_organization_id_deleted_at_submitted_at_idx" ON "waste_requests"("organization_id", "deleted_at", "submitted_at");
