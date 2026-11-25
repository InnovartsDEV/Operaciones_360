ALTER TYPE "DisposalUnloadSource" ADD VALUE 'SISTEMA';

ALTER TABLE "locations" ADD COLUMN "requires_unload_confirmation" BOOLEAN NOT NULL DEFAULT true;
