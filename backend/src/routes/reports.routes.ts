
import { Router } from "express";
import {
  getReportsController,
  exportReportsController,
} from "../controllers/reports.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { reportsQuerySchema } from "../validators/reports.validator";

const router = Router();

// Get reports
router.get(
  "/",
  authMiddleware,
  authorizePermission("reports.view"),
  validateRequest({ query: reportsQuerySchema }),
  getReportsController
);

// Export reports as CSV
router.get(
  "/export",
  authMiddleware,
  authorizePermission("reports.export"),
  validateRequest({ query: reportsQuerySchema }),
  exportReportsController
);

export default router;
