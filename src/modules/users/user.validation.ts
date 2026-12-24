import { z } from "zod";

export const BUSINESS_TYPES = [
  "All-in-one ecommerce",
  "Health and wellness",
  "Cosmetics and body care",
  "Food and beverage",
  "Fashion and accessories",
  "Furniture and decor",
  "Electronics and tech",
  "Farming and agriculture",
  "Pet supplies",
  "Media (books and games)",
  "Handmade items",
  "Other",
] as const;

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(1).max(120).nullable().optional(),
  phone: z.string().trim().min(1).max(32).nullable().optional(),
  businessName: z.string().trim().min(1).max(120).nullable().optional(),
  pickupAddress: z.string().trim().min(1).max(500).nullable().optional(),
  operationTownshipId: z.string().uuid().nullable().optional(),
  businessType: z.enum(BUSINESS_TYPES).nullable().optional(),
}).strict().refine(data => Object.keys(data).length > 0);

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
