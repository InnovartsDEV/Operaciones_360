CREATE TABLE "order_credit_checks" (
  "order_id" UUID NOT NULL,
  "has_overdue" BOOLEAN,
  "check_failed" BOOLEAN,
  "checked_at" TIMESTAMPTZ(3),
  "overdue_approved" BOOLEAN NOT NULL DEFAULT false,
  "study_authorized" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "order_credit_checks_pkey" PRIMARY KEY ("order_id")
);

INSERT INTO "order_credit_checks" ("order_id", "has_overdue", "check_failed", "checked_at", "overdue_approved", "study_authorized", "created_at", "updated_at")
SELECT "id", "cartera_has_overdue", "cartera_check_failed", "cartera_checked_at", "cartera_overdue_approved", "credit_study_authorized", "created_at", "updated_at"
FROM "orders"
WHERE num_nonnulls("cartera_has_overdue", "cartera_check_failed", "cartera_checked_at") > 0
  OR "cartera_overdue_approved" OR "credit_study_authorized";

DO $$
DECLARE
  different INTEGER;
BEGIN
  SELECT count(*) INTO different
  FROM "orders" o LEFT JOIN "order_credit_checks" c ON c."order_id" = o."id"
  WHERE ROW(o."cartera_has_overdue", o."cartera_check_failed", o."cartera_checked_at", o."cartera_overdue_approved", o."credit_study_authorized")
    IS DISTINCT FROM ROW(c."has_overdue", c."check_failed", c."checked_at", COALESCE(c."overdue_approved", false), COALESCE(c."study_authorized", false));
  IF different > 0 THEN
    RAISE EXCEPTION 'order_credit_checks no cuadra con orders en % solicitudes. No se borra nada.', different;
  END IF;
END $$;

ALTER TABLE "order_credit_checks" ADD CONSTRAINT "order_credit_checks_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "orders"
  DROP COLUMN "cartera_has_overdue",
  DROP COLUMN "cartera_check_failed",
  DROP COLUMN "cartera_checked_at",
  DROP COLUMN "cartera_overdue_approved",
  DROP COLUMN "credit_study_authorized";
