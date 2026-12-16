import { bearerSecurity, errorResponses, ref, response, successSchema } from "../../lib/openapi";

const offeringSchema = {
  type: "object", required: ["id", "name", "city", "fee", "currency"], properties: {
    id: { type: "string", format: "uuid" },
    name: { type: "string", example: "Shwe Express" },
    city: { type: "string", example: "yangon" },
    fee: { type: "string", description: "Township-specific final fee in MMK, or the city base price when no township fee is set.", example: "3500" },
    currency: { type: "string", enum: ["MMK"] },
  },
};

export const deliverySchemas = {
  DeliveryServiceOffering: offeringSchema,
  DeliveryServiceOfferings: successSchema({
    type: "object", required: ["city", "services"], properties: {
      city: { type: "string", example: "yangon" },
      services: { type: "array", items: ref("DeliveryServiceOffering") },
    },
  }),
  DeliveryCities: successSchema({
    type: "object", required: ["cities"], properties: {
      cities: {
        type: "array",
        items: {
          type: "object",
          required: ["id", "name", "townships"],
          properties: {
            id: { type: "string", format: "uuid" },
            name: { type: "string", example: "yangon" },
            townships: {
              type: "array",
              items: {
                type: "object",
                required: ["id", "name"],
                properties: { id: { type: "string", format: "uuid" }, name: { type: "string" } },
              },
              example: [{ id: "990e8400-e29b-41d4-a716-446655440000", name: "Bahan" }],
            },
          },
        },
        example: [
          { id: "770e8400-e29b-41d4-a716-446655440000", name: "mandalay", townships: [{ id: "990e8400-e29b-41d4-a716-446655440000", name: "Amarapura" }] },
          { id: "880e8400-e29b-41d4-a716-446655440000", name: "yangon", townships: [{ id: "aa0e8400-e29b-41d4-a716-446655440000", name: "Bahan" }, { id: "bb0e8400-e29b-41d4-a716-446655440000", name: "Hlaing" }] },
        ],
      },
    },
  }),
};

const forbidden: Record<number, [string, string]> = {
  403: ["FORBIDDEN", "Only SMEs may read the delivery catalog."],
};

export const deliveryPaths = {
  "/api/delivery/services": { get: {
    operationId: "listDeliveryServices", tags: ["Delivery"], summary: "List delivery providers and fees for a township", security: bearerSecurity,
    description: "Returns active providers with an active city price and explicit coverage for the requested township, ordered by provider name. Coverage is read from the township-provider mapping and does not depend on Operator membership. The city is trimmed and lowercased before lookup. Fees are decimal strings in MMK and use the township-specific final fee when set, falling back to the city base price otherwise. Empty services means no active, priced provider covers that township.",
    parameters: [{
      name: "city", in: "query", required: true, schema: { type: "string", minLength: 1, maxLength: 120 },
      example: "yangon", description: "City name; the catalog stores lowercase names.",
    }, {
      name: "townshipId", in: "query", required: true, schema: { type: "string", format: "uuid" },
      description: "Township id from GET /api/delivery/cities. The city must match the township's parent city.",
    }],
    responses: {
      200: response("Providers covering the township", ref("DeliveryServiceOfferings"), {
        success: true, data: { city: "yangon", services: [{ id: "ad5baab8-aa17-4d7b-8288-ed7092494d3e", name: "POPI Delivery Service", city: "yangon", fee: "3000", currency: "MMK" }] },
      }),
      ...errorResponses([400, 401, 403, 500], forbidden),
    },
  } },
  "/api/delivery/cities": { get: {
    operationId: "listDeliveryCities", tags: ["Delivery"], summary: "List delivery cities and their townships", security: bearerSecurity,
    description: "Returns the location catalog, with each city's townships sorted alphabetically. Used to fill the create-parcel location selectors.",
    responses: {
      200: response("Cities and their townships", ref("DeliveryCities"), {
        success: true,
        data: {
          cities: [
            { id: "770e8400-e29b-41d4-a716-446655440000", name: "mandalay", townships: [{ id: "990e8400-e29b-41d4-a716-446655440000", name: "Amarapura" }] },
            { id: "880e8400-e29b-41d4-a716-446655440000", name: "yangon", townships: [{ id: "aa0e8400-e29b-41d4-a716-446655440000", name: "Bahan" }, { id: "bb0e8400-e29b-41d4-a716-446655440000", name: "Hlaing" }] },
          ],
        },
      }),
      ...errorResponses([401, 403, 500], forbidden),
    },
  } },
};
