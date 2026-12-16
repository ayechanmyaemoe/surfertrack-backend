import * as repository from "./delivery.repository";
import type { DeliveryCityList, DeliveryServiceCatalog } from "./delivery.types";

export const DELIVERY_CURRENCY = "MMK";

export async function listDeliveryServices(city: string, townshipId: string): Promise<DeliveryServiceCatalog> {
  const providers = await repository.findServicesForCity(city, townshipId);
  return {
    city,
    services: providers.map(provider => ({
      id: provider.id,
      name: provider.name,
      city,
      fee: (provider.townshipCoverage[0]?.fee ?? provider.cityPrices[0].fee).toString(),
      currency: DELIVERY_CURRENCY,
    })),
  };
}

export async function listDeliveryCities(): Promise<DeliveryCityList> {
  const rows = await repository.findCities();
  return {
    cities: rows.map(city => ({
      id: city.id,
      name: city.name,
      townships: city.townships,
    })),
  };
}
