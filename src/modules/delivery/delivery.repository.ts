import { prisma } from "../../config/prisma";

// Active providers must have both an active city price and coverage for the requested township.
export function findServicesForCity(city: string, townshipId: string) {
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
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      cityPrices: { where: { city: { is: { name: city } }, isActive: true }, select: { fee: true } },
      townshipCoverage: { where: { townshipId }, select: { fee: true } },
    },
  });
}

export function findCities() {
  return prisma.deliveryCity.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      townships: { orderBy: { name: "asc" }, select: { id: true, name: true } },
    },
  });
}
