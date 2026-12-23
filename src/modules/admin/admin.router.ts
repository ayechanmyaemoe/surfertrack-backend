import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { requireRole } from "../../middleware/require-role";
import { noStore } from "../../middleware/no-store";
import * as controller from "./admin.controller";

export const adminRouter = Router();
adminRouter.use(noStore, requireAuth, requireRole("ADMIN"));
adminRouter.post("/management", controller.manage);
