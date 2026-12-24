import { asyncHandler } from "../../middleware/async-handler";
import * as service from "./admin.service";
import { adminManagementSchema } from "./admin.validation";

export const manage = asyncHandler(async (req, res) => {
  const input = adminManagementSchema.parse(req.body);
  const data = await service.manage(input);
  res.status(input.action === "create-provider" || input.action === "create-account" ? 201 : 200).json({ success: true, data });
});
