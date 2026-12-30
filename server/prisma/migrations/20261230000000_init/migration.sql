-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ServiceCode" AS ENUM ('POLICE_CERT', 'APOSTILLE', 'FINGERPRINT');

-- CreateEnum
CREATE TYPE "OrderStage" AS ENUM ('RECEIVED', 'DOCS_CHECKED', 'SUBMITTED', 'ISSUED', 'DELIVERED', 'ON_HOLD');

-- CreateEnum
CREATE TYPE "OrderEventType" AS ENUM ('ORDER_CREATED', 'STAGE_ADVANCED', 'ORDER_PUT_ON_HOLD', 'ORDER_RESUMED');

-- CreateTable
CREATE TABLE "service_targets" (
    "id" TEXT NOT NULL,
    "service_code" "ServiceCode" NOT NULL,
    "target_working_days" INTEGER NOT NULL,

    CONSTRAINT "service_targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "service" "ServiceCode" NOT NULL,
    "received_on" DATE NOT NULL,
    "stage" "OrderStage" NOT NULL,
    "stage_since" DATE NOT NULL,
    "needed_by" DATE,
    "held_from" "OrderStage",
    "hold_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_events" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "event_type" "OrderEventType" NOT NULL,
    "from_stage" "OrderStage",
    "to_stage" "OrderStage",
    "reason" TEXT,
    "actor_name" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_targets_service_code_key" ON "service_targets"("service_code");

-- CreateIndex
CREATE UNIQUE INDEX "orders_reference_key" ON "orders"("reference");

-- CreateIndex
CREATE INDEX "orders_stage_idx" ON "orders"("stage");

-- CreateIndex
CREATE INDEX "orders_service_idx" ON "orders"("service");

-- CreateIndex
CREATE INDEX "orders_email_idx" ON "orders"("email");

-- CreateIndex
CREATE INDEX "orders_needed_by_idx" ON "orders"("needed_by");

-- CreateIndex
CREATE INDEX "orders_received_on_idx" ON "orders"("received_on");

-- CreateIndex
CREATE INDEX "orders_stage_stage_since_idx" ON "orders"("stage", "stage_since");

-- CreateIndex
CREATE INDEX "order_events_order_id_created_at_idx" ON "order_events"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "order_events_event_type_idx" ON "order_events"("event_type");

-- CreateIndex
CREATE INDEX "order_events_created_at_idx" ON "order_events"("created_at");

-- AddForeignKey
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Domain integrity constraints (not expressible directly in Prisma schema DSL)
ALTER TABLE "service_targets"
    ADD CONSTRAINT "service_targets_target_working_days_positive"
    CHECK ("target_working_days" > 0);

ALTER TABLE "orders"
    ADD CONSTRAINT "orders_email_normalized"
    CHECK ("email" = lower(btrim("email")));

ALTER TABLE "orders"
    ADD CONSTRAINT "orders_stage_since_not_before_received_on"
    CHECK ("stage_since" >= "received_on");

ALTER TABLE "orders"
    ADD CONSTRAINT "orders_needed_by_not_before_received_on"
    CHECK ("needed_by" IS NULL OR "needed_by" >= "received_on");

-- Note: hold_reason is intentionally nullable even when ON_HOLD to preserve legacy order PT-1009.
ALTER TABLE "orders"
    ADD CONSTRAINT "orders_held_from_consistency"
    CHECK (
        ("stage" = 'ON_HOLD' AND "held_from" IS NOT NULL AND "held_from" <> 'ON_HOLD')
        OR ("stage" <> 'ON_HOLD' AND "held_from" IS NULL)
    );
