import { AppError } from "../../lib/errors/app-error";
import * as repository from "./admin.repository";
import type { AdminManagementInput } from "./admin.validation";

export async function manage(input: AdminManagementInput) {
  if (input.action === "overview") return repository.overview(input);

  if (input.action === "create-provider") {
    try {
      return { provider: await repository.createProvider(input.name) };
    } catch (error) {
      if (repository.isUniqueConflict(error)) {
        throw new AppError(409, "PROVIDER_NAME_CONFLICT", "A provider with this name already exists.");
      }
      throw error;
    }
  }

  if (input.action === "update-provider") {
    try {
      const provider = await repository.updateProvider(
        input.providerId,
        { ...(input.name === undefined ? {} : { name: input.name }), ...(input.isActive === undefined ? {} : { isActive: input.isActive }) },
      );
      if (!provider) throw new AppError(404, "PROVIDER_NOT_FOUND", "Provider not found.");
      return { provider };
    } catch (error) {
      if (repository.isUniqueConflict(error)) {
        throw new AppError(409, "PROVIDER_NAME_CONFLICT", "A provider with this name already exists.");
      }
      throw error;
    }
  }

  if (input.action === "assign-operator") {
    const result = await repository.assignOperator(input.operatorId, input.providerId);
    if (result === "OPERATOR_NOT_FOUND") throw new AppError(404, result, "Operator not found.");
    if (result === "PROVIDER_NOT_FOUND") throw new AppError(404, result, "Provider not found.");
    if (result === "PROVIDER_INACTIVE") throw new AppError(409, result, "Reactivate this provider before assigning an Operator.");
    if (result === "ACCOUNT_SUSPENDED") throw new AppError(409, result, "Reactivate this account before assigning a provider.");
    if (result === "OPERATOR_NOT_ACTIVE") throw new AppError(409, result, "Verify and activate this Operator account before assigning a provider.");
    return { message: input.providerId ? "Operator assigned to provider." : "Operator unassigned from provider." };
  }

  const result = await repository.setAccountSuspended(input.accountId, input.suspended);
  if (result === "ACCOUNT_NOT_FOUND") throw new AppError(404, result, "Account not found.");
  if (result === "ADMIN_SUSPENSION_FORBIDDEN") throw new AppError(403, result, "Admin accounts cannot be suspended here.");
  return { message: input.suspended ? "Account suspended." : "Account reactivated." };
}
