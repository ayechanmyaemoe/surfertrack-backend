import * as repository from "./user.repository";
import { AppError } from "../../lib/errors/app-error";
import type { Role } from "../../generated/prisma/enums";
import type { ProfileUpdateInput } from "./user.validation";

export async function getProfile(id: string) {
  const profile = await repository.findProfile(id);
  if (!profile) throw new AppError(404, "PROFILE_NOT_FOUND", "Profile not found.");
  return serialize(profile);
}

function serialize(profile: NonNullable<Awaited<ReturnType<typeof repository.findProfile>>>) {
  const { account, ...rest } = profile;
  return { ...rest, email: account?.email ?? null, providerId: profile.providerId ?? null, provider: profile.provider ?? null };
}
export async function updateProfile(actor: { id: string; role: Role }, input: ProfileUpdateInput) {
  const smeFields = ["businessName", "pickupAddress", "operationTownshipId", "businessType"] as const;
  if (actor.role !== "SME" && smeFields.some(field => input[field] !== undefined)) {
    throw new AppError(403, "PROFILE_FIELDS_NOT_ALLOWED", "Business profile fields are only available to SME accounts.");
  }
  if (input.operationTownshipId && !await repository.findOperationTownship(input.operationTownshipId)) {
    throw new AppError(400, "OPERATION_TOWNSHIP_NOT_FOUND", "Select an available operation township.");
  }
  const data = {
    ...(input.fullName === undefined ? {} : { fullName: input.fullName }),
    ...(input.phone === undefined ? {} : { phone: input.phone }),
    ...(input.businessName === undefined ? {} : { businessName: input.businessName }),
    ...(input.pickupAddress === undefined ? {} : { pickupAddress: input.pickupAddress }),
    ...(input.operationTownshipId === undefined ? {} : { operationTownshipId: input.operationTownshipId }),
    ...(input.businessType === undefined ? {} : { businessType: input.businessType }),
  };
  return serialize(await repository.updateProfile(actor.id, data));
}
