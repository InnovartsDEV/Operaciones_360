ALTER TABLE "scheduled_services" ADD COLUMN "collection_notified_at" TIMESTAMP(3);

CREATE TABLE "client_portal_notifications" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" TEXT NOT NULL,
    "client_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "scheduled_service_id" UUID,
    "waste_request_id" UUID,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_portal_notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "client_portal_notifications_user_id_created_at_idx" ON "client_portal_notifications"("user_id", "created_at");

CREATE INDEX "client_portal_notifications_user_id_read_at_idx" ON "client_portal_notifications"("user_id", "read_at");
