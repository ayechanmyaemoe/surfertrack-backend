import { randomBytes } from "node:crypto";
import { AppError } from "../../lib/errors/app-error";
import { deliverToken } from "../auth/auth.email.service";
import { hashPassword } from "../auth/auth.password";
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

  if (input.action === "delete-provider") {
    const result = await repository.deleteProvider(input.providerId);
    if (result === "PROVIDER_NOT_FOUND") throw new AppError(404, result, "Provider not found.");
    return { message: result === "DELETED" ? "Provider deleted." : "Provider has references and was deactivated instead." };
  }

  if (input.action === "create-account") {
    try {
      const account = await repository.createManagedAccount({
        ...input,
        passwordHash: await hashPassword(randomBytes(32).toString("base64url")),
      });
      try {
        await Promise.all([
          deliverToken(account, "verification"),
          deliverToken(account, "password-reset"),
        ]);
      } catch {
        throw new AppError(503, "ACCOUNT_CREATED_EMAIL_FAILED", "Account created, but setup emails could not be delivered. Resend verification and password setup emails.");
      }
      return { message: "Account created; verification and password setup emails sent." };
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (repository.isUniqueConflict(error)) throw new AppError(409, "ACCOUNT_EMAIL_CONFLICT", "An account with this email already exists.");
      throw error;
    }
  }

  if (input.action === "update-account") {
    try {
      const result = await repository.updateManagedAccount(input.accountId, {
        ...(input.email === undefined ? {} : { email: input.email }),
        ...(input.role === undefined ? {} : { role: input.role }),
        ...(input.fullName === undefined ? {} : { fullName: input.fullName }),
        ...(input.phone === undefined ? {} : { phone: input.phone }),
      });
      if (result === "ACCOUNT_NOT_FOUND") throw new AppError(404, result, "Account not found.");
      if (result === "ADMIN_ROLE_CHANGE_FORBIDDEN") throw new AppError(403, result, "Admin roles cannot be changed here.");
      if (result.emailChanged) {
        try {
          await deliverToken({ id: result.account.id, email: result.account.email }, "verification");
        } catch {
          throw new AppError(503, "ACCOUNT_UPDATED_EMAIL_FAILED", "Account updated, but the new email address could not be verified. Resend the verification email.");
        }
      }
      return { message: result.emailChanged
        ? "Account updated; verification email sent and active sessions revoked."
        : "Account updated; active sessions were revoked if identity or role changed." };
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (repository.isUniqueConflict(error)) throw new AppError(409, "ACCOUNT_EMAIL_CONFLICT", "An account with this email already exists.");
      throw error;
    }
  }

  if (input.action === "delete-account") {
    const result = await repository.deleteManagedAccount(input.accountId);
    if (result === "ACCOUNT_NOT_FOUND") throw new AppError(404, result, "Account not found.");
    if (result === "ADMIN_DELETE_FORBIDDEN") throw new AppError(403, result, "Admin accounts cannot be deleted here.");
    return { message: result === "DELETED"
      ? "Account deleted."
      : "Account has historical references and was suspended instead." };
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
