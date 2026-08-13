-- AlterTable
ALTER TABLE "system_settings" ADD COLUMN     "auth_gradient_from" TEXT NOT NULL DEFAULT '#f97316 ',
ADD COLUMN     "auth_gradient_to" TEXT NOT NULL DEFAULT '#fb923c',
ADD COLUMN     "particle_color" TEXT NOT NULL DEFAULT '#f97316';
