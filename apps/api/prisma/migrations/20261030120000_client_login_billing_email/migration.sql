ALTER TABLE "clients" RENAME COLUMN "email" TO "billing_email";

ALTER TABLE "clients" ADD COLUMN "email" TEXT;

UPDATE "clients" AS c
SET "email" = lower(trim(src."email"))
FROM (
    SELECT DISTINCT ON (cpa."client_id") cpa."client_id", u."email"
    FROM "client_portal_accounts" AS cpa
    JOIN "users" AS u ON u."id" = cpa."user_id"
    ORDER BY cpa."client_id", cpa."invited_at" ASC
) AS src
WHERE src."client_id" = c."id";

DO $$
DECLARE
    duplicates TEXT;
BEGIN
    SELECT string_agg(
        format('organizacion=%s correo=%s clientes=%s', d."organization_id", d."email", d.total),
        E'\n'
    )
    INTO duplicates
    FROM (
        SELECT "organization_id", "email", count(*) AS total
        FROM "clients"
        WHERE "deleted_at" IS NULL AND "email" IS NOT NULL
        GROUP BY "organization_id", "email"
        HAVING count(*) > 1
    ) AS d;

    IF duplicates IS NOT NULL THEN
        RAISE EXCEPTION E'Correos de inicio de sesion duplicados en clients:\n%', duplicates;
    END IF;
END $$;

CREATE UNIQUE INDEX "clients_organization_id_email_key" ON "clients"("organization_id", "email") WHERE ("deleted_at" IS NULL);
