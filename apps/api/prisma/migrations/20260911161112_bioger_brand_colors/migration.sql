-- AlterTable
ALTER TABLE "system_settings" ALTER COLUMN "auth_gradient_from" SET DEFAULT '#055114',
ALTER COLUMN "auth_gradient_to" SET DEFAULT '#0e8c2a',
ALTER COLUMN "particle_color" SET DEFAULT '#055114';

-- DataFix: carry the singleton row over to the new brand defaults, but only
-- where it still holds the old orange defaults (leave real customizations alone).
UPDATE "system_settings"
SET "auth_gradient_from" = '#055114'
WHERE "id" = 'singleton' AND "auth_gradient_from" = '#f97316';

UPDATE "system_settings"
SET "auth_gradient_to" = '#0e8c2a'
WHERE "id" = 'singleton' AND "auth_gradient_to" = '#fb923c';

UPDATE "system_settings"
SET "particle_color" = '#055114'
WHERE "id" = 'singleton' AND "particle_color" = '#f97316';
