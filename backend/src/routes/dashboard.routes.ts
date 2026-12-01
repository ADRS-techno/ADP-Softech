import { Router } from "express";
import { getDashboardController } from "../controllers/dashboard.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { dashboardQuerySchema } from "../validators/dashboard.validator";

const router = Router();

router.get(
  "/",
  authMiddleware,
  authorizePermission("reports.view"),
  validateRequest({ query: dashboardQuerySchema }),
  getDashboardController
);

export default router;
