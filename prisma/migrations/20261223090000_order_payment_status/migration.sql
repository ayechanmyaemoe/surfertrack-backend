CREATE TYPE "PaymentStatus" AS ENUM ('COD', 'PRE_PAID', 'FULL_PAID');

ALTER TABLE "orders"
  ADD COLUMN "payment_status" "PaymentStatus" NOT NULL DEFAULT 'COD',
  ADD COLUMN "paid_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_payment_status_amount_check"
  CHECK (
    ("payment_status" = 'COD' AND "paid_amount" = 0)
    OR ("payment_status" = 'PRE_PAID' AND "paid_amount" > 0 AND "paid_amount" < "cod_amount")
    OR ("payment_status" = 'FULL_PAID' AND "paid_amount" = "cod_amount")
  );
