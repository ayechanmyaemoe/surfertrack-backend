ALTER TABLE "profiles"
  ADD COLUMN "business_name" VARCHAR(120),
  ADD COLUMN "pickup_address" VARCHAR(500),
  ADD COLUMN "operation_township_id" UUID,
  ADD COLUMN "business_type" VARCHAR(300);

CREATE INDEX "profiles_operation_township_id_idx"
  ON "profiles"("operation_township_id");

ALTER TABLE "profiles"
  ADD CONSTRAINT "profiles_operation_township_id_fkey"
  FOREIGN KEY ("operation_township_id")
  REFERENCES "delivery_townships"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;
