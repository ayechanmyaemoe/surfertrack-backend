export type DeliveryServiceOffering = {
  id: string;
  name: string;
  city: string;
  fee: string;
  currency: string;
};

export type DeliveryServiceCatalog = {
  city: string;
  services: DeliveryServiceOffering[];
};

export type DeliveryCityList = {
  cities: {
    id: string;
    name: string;
    townships: { id: string; name: string }[];
  }[];
};
