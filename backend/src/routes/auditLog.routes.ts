import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";
import { getAuditLogsController } from "../controllers/auditLog.controller";

const router = Router();

// Authentication required
router.use(authMiddleware);

// Only Super Admin can access audit logs
router.use(authorizeRoles("super_admin"));

// Get audit logs
router.get("/", getAuditLogsController);

export default router;