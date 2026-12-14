ALTER TABLE "workflow_versions" ADD COLUMN "layout" JSONB;

CREATE OR REPLACE FUNCTION "workflow_version_status_guard"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN
      RAISE EXCEPTION 'Solo se puede borrar una versión en borrador' USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" = 'ARCHIVED' THEN
    RAISE EXCEPTION 'Una versión archivada no se modifica' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD."status" = 'PUBLISHED' AND (
       NEW."status" NOT IN ('PUBLISHED', 'ARCHIVED')
       OR NEW."workflow_id" IS DISTINCT FROM OLD."workflow_id"
       OR NEW."version" IS DISTINCT FROM OLD."version"
       OR NEW."published_at" IS DISTINCT FROM OLD."published_at"
       OR NEW."published_by_user_id" IS DISTINCT FROM OLD."published_by_user_id"
       OR NEW."layout" IS DISTINCT FROM OLD."layout") THEN
    RAISE EXCEPTION 'Una versión publicada solo puede pasar a archivada' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
