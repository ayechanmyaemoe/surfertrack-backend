import { Prisma } from "../../generated/prisma/client";

export function calculateAmountDueOnDelivery(
  codAmount: Prisma.Decimal,
  paidAmount: Prisma.Decimal,
  deliveryFee: Prisma.Decimal | null,
) {
  if (deliveryFee === null) return null;
  return codAmount.sub(paidAmount).add(deliveryFee).toString();
}
