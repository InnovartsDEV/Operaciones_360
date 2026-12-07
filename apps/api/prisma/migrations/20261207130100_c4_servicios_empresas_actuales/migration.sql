INSERT INTO "organization_modules" ("organization_id", "module", "updated_at")
SELECT m."organization_id", s."module"::"OrganizationModuleCode", now()
FROM "organization_modules" m
CROSS JOIN (VALUES ('ORDERS'), ('QUOTES'), ('CREDIT_CHECK'), ('CUSTOMER_PORTAL')) AS s("module")
WHERE m."module" = 'TMS_CORE' AND m."enabled"
ON CONFLICT ("organization_id", "module") DO NOTHING;

INSERT INTO "organization_modules" ("organization_id", "module", "updated_at")
SELECT m."organization_id", 'RECEIVING'::"OrganizationModuleCode", now()
FROM "organization_modules" m
WHERE m."module" = 'WASTE' AND m."enabled"
ON CONFLICT ("organization_id", "module") DO NOTHING;
