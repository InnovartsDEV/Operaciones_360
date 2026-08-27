-- CreateTable
CREATE TABLE "transportation_company_phones" (
    "id" TEXT NOT NULL,
    "transportation_company_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "country_code" TEXT NOT NULL,
    "phone" TEXT NOT NULL,

    CONSTRAINT "transportation_company_phones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transportation_company_emails" (
    "id" TEXT NOT NULL,
    "transportation_company_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "email" TEXT NOT NULL,

    CONSTRAINT "transportation_company_emails_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "transportation_company_phones_transportation_company_id_idx" ON "transportation_company_phones"("transportation_company_id");

-- CreateIndex
CREATE INDEX "transportation_company_emails_transportation_company_id_idx" ON "transportation_company_emails"("transportation_company_id");

-- AddForeignKey
ALTER TABLE "transportation_company_phones" ADD CONSTRAINT "transportation_company_phones_transportation_company_id_fkey" FOREIGN KEY ("transportation_company_id") REFERENCES "transportation_companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transportation_company_emails" ADD CONSTRAINT "transportation_company_emails_transportation_company_id_fkey" FOREIGN KEY ("transportation_company_id") REFERENCES "transportation_companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing single phone/email into the new contact tables before dropping the old columns
INSERT INTO "transportation_company_phones" ("id", "transportation_company_id", "type", "country_code", "phone")
SELECT gen_random_uuid()::text, "id", 'CELULAR', '+57', "phone"
FROM "transportation_companies"
WHERE "phone" IS NOT NULL AND "phone" <> '';

INSERT INTO "transportation_company_emails" ("id", "transportation_company_id", "type", "email")
SELECT gen_random_uuid()::text, "id", 'PRINCIPAL', "email"
FROM "transportation_companies"
WHERE "email" IS NOT NULL AND "email" <> '';

-- AlterTable
ALTER TABLE "transportation_companies" DROP COLUMN "email",
DROP COLUMN "phone";
