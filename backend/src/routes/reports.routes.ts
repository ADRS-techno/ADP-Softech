
import { Router } from "express";
import {
  getReportsController,
  exportReportsController,
} from "../controllers/reports.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { reportsQuerySchema } from "../validators/reports.validator";

const router = Router();

// Get reports
router.get(
  "/",
  authMiddleware,
  authorizeRoles("super_admin", "recruiter"),
  validateRequest({ query: reportsQuerySchema }),
  getReportsController
);

// Export reports as CSV
router.get(
  "/export",
  authMiddleware,
  authorizeRoles("super_admin", "recruiter"),
  validateRequest({ query: reportsQuerySchema }),
  exportReportsController
);

export default router;
