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
      summary: "Manage providers, Operator membership, and account access",
      description: "Admin only. Supports searchable, paginated account overview, Provider create/update/activation, assigning or unassigning existing Operators, and suspension/reactivation of non-Admin accounts. Overview defaults to 50 accounts per page and accepts pageSize values from 10 to 100. Account suspension revokes active sessions. Role changes and permanent deletion are not supported.",
      security: bearerSecurity,
      requestBody: requestBody(ref("AdminManagementInput"), { action: "overview", page: 1, pageSize: 50 }),
      responses: {
        200: response("Admin management action completed", successSchema({ type: "object", additionalProperties: true }), { success: true, data: { message: "Action completed." } }),
        201: response("Provider created", successSchema({ type: "object", additionalProperties: true }), { success: true, data: { provider: { id: "770e8400-e29b-41d4-a716-446655440000", name: "Example Provider", isActive: true } } }),
        ...errorResponses([400, 401, 403, 404, 409, 500], {
          403: ["FORBIDDEN", "Only Admin accounts may manage this workspace."],
          404: ["RESOURCE_NOT_FOUND", "The requested account or Provider was not found."],
          409: ["ADMIN_CONFLICT", "The operation conflicts with current account or Provider state."],
        }),
      },
    },
  },
};
