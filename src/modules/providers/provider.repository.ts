import { prisma } from "../../config/prisma";
import { Prisma } from "../../generated/prisma/client";
import type { CreateCityPriceInput, UpdateCityPriceInput } from "./provider.validation";
export type Transaction = Prisma.TransactionClient;
export function transaction<T>(work: (tx: Transaction) => Promise<T>) {
  return prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
export function membership(tx: Transaction, id: string) {
  return tx.profile.findUnique({ where: { id }, select: { role: true, providerId: true, provider: {
    select: {
      id: true,
      name: true,
      isActive: true,
      cityPrices: { orderBy: { city: { name: "asc" } }, include: { city: { select: { name: true } } } },
    },
  } } });
}
export function createPrice(tx: Transaction, providerId: string, input: CreateCityPriceInput) {
  return tx.deliveryCity.upsert({
    where: { name: input.city },
    create: { name: input.city },
    update: {},
  }).then(city => tx.deliveryCityPrice.create({
    data: { providerId, cityId: city.id, fee: new Prisma.Decimal(input.fee), isActive: input.isActive ?? true },
    include: { city: { select: { name: true } } },
  }));
}
export async function updatePrice(tx: Transaction, providerId: string, id: string, input: UpdateCityPriceInput) {
  const existing = await tx.deliveryCityPrice.findFirst({ where: { id, providerId }, select: { id: true } });
  if (!existing) return null;
  const city = input.city === undefined ? null : await tx.deliveryCity.upsert({
    where: { name: input.city },
    create: { name: input.city },
    update: {},
  });
  const data = { ...(city === null ? {} : { cityId: city.id }),
    ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
    ...(input.fee === undefined ? {} : { fee: new Prisma.Decimal(input.fee) }) };
  const changed = await tx.deliveryCityPrice.updateMany({ where: { id, providerId }, data });
  if (changed.count !== 1) return null;
  return tx.deliveryCityPrice.findFirst({ where: { id, providerId }, include: { city: { select: { name: true } } } });
}
export function available(city: string, townshipId: string) {
  return prisma.deliveryProvider.findMany({
    where: {
      isActive: true,
      operators: {
        some: {
          role: "OPERATOR",
          deactivatedAt: null,
          account: { is: { emailVerifiedAt: { not: null }, isSuspended: false } },
        },
      },
      cityPrices: { some: { city: { is: { name: city } }, isActive: true } },
      townshipCoverage: {
        some: { townshipId, township: { is: { city: { is: { name: city } } } } },
      },
    },
    select: {
      id: true,
      name: true,
      cityPrices: { where: { city: { is: { name: city } }, isActive: true }, select: { fee: true } },
      townshipCoverage: { where: { townshipId }, select: { fee: true } },
    },
    orderBy: { name: "asc" },
  });
}
