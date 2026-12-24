import { adminManagementSchema } from "./admin.validation";
import { bearerSecurity, errorResponses, inputSchema, ref, requestBody, response, successSchema } from "../../lib/openapi";

export const adminSchemas = {
  AdminManagementInput: inputSchema(adminManagementSchema),
};

export const adminPaths = {
  "/api/admin/management": {
    post: {
      operationId: "manageAdminWorkspace",
      tags: ["Admin"],
      summary: "Manage accounts and delivery providers",
      description: "Admin only. Supports searchable, paginated account overview; creating non-Admin accounts with verification and password-setup emails; updating account email, name, phone and non-Admin role; deleting unreferenced accounts or suspending accounts that have historical references; creating, updating, activating, deactivating and deleting providers. Referenced providers are deactivated instead of removed. Operators can be assigned/unassigned, and non-Admin account access can be suspended/reactivated. Overview defaults to 50 accounts per page and accepts pageSize values from 10 to 100. Identity or role changes revoke active sessions; changing an email requires verification.",
      security: bearerSecurity,
      requestBody: requestBody(ref("AdminManagementInput"), { action: "overview", page: 1, pageSize: 50 }),
      responses: {
        200: response("Admin management action completed", successSchema({ type: "object", additionalProperties: true }), { success: true, data: { message: "Action completed." } }),
        201: response("Provider or account created", successSchema({ type: "object", additionalProperties: true }), { success: true, data: { provider: { id: "550e8400-e29b-41d4-a716-446655440000", name: "Example Provider", isActive: true } } }),
        ...errorResponses([400, 401, 403, 404, 409, 500, 503], {
          403: ["FORBIDDEN", "Only Admin accounts may manage this workspace."],
          404: ["RESOURCE_NOT_FOUND", "The requested account or Provider was not found."],
          409: ["ADMIN_CONFLICT", "The operation conflicts with current account or Provider state."],
          503: ["ACCOUNT_CREATED_EMAIL_FAILED", "The account was created, but its setup emails could not be delivered."],
        }),
      },
    },
  },
};
