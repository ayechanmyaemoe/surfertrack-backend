import { z } from "zod";

const uuid = z.string().uuid();
const email = z.string().trim().email().max(254).transform(value => value.toLowerCase());
const managedRole = z.enum(["SME", "OPERATOR", "RIDER"]);

export const adminManagementSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("overview"),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(10).max(100).default(50),
    search: z.string().trim().max(120).optional(),
  }).strict(),
  z.object({
    action: z.literal("create-provider"),
    name: z.string().trim().min(1).max(120),
  }).strict(),
  z.object({
    action: z.literal("update-provider"),
    providerId: uuid,
    name: z.string().trim().min(1).max(120).optional(),
    isActive: z.boolean().optional(),
  }).strict().refine(input => input.name !== undefined || input.isActive !== undefined),
  z.object({
    action: z.literal("delete-provider"),
    providerId: uuid,
  }).strict(),
  z.object({
    action: z.literal("create-account"),
    email,
    role: managedRole,
    fullName: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().min(1).max(32).optional(),
  }).strict(),
  z.object({
    action: z.literal("update-account"),
    accountId: uuid,
    email: email.optional(),
    role: managedRole.optional(),
    fullName: z.string().trim().min(1).max(120).nullable().optional(),
    phone: z.string().trim().min(1).max(32).nullable().optional(),
  }).strict().refine(input =>
    input.email !== undefined || input.role !== undefined || input.fullName !== undefined || input.phone !== undefined,
  ),
  z.object({
    action: z.literal("delete-account"),
    accountId: uuid,
  }).strict(),
  z.object({
    action: z.literal("assign-operator"),
    operatorId: uuid,
    providerId: uuid.nullable(),
  }).strict(),
  z.object({
    action: z.literal("set-account-suspended"),
    accountId: uuid,
    suspended: z.boolean(),
  }).strict(),
]);

export type AdminManagementInput = z.infer<typeof adminManagementSchema>;
