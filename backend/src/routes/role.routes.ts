
import { Router } from "express";
import {
  createRoleController,
  getAllRolesController,
  getRoleByIdController,
  updateRoleController,
  updateRolePermissionsController,
  deleteRoleController,
} from "../controllers/role.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  createRoleSchema,
  updateRoleSchema,
  updateRolePermissionsSchema,
} from "../validators/role.validator";

const router = Router();

// All Role routes require authentication and Super Admin access
router.use(authMiddleware, authorizeRoles("super_admin"));

// Create Role
router.post(
  "/",
  validateRequest({ body: createRoleSchema }),
  createRoleController
);

// Get All Roles
router.get("/", getAllRolesController);

// Get Role By ID
router.get("/:id", getRoleByIdController);

// Update Role
router.patch(
  "/:id",
  validateRequest({ body: updateRoleSchema }),
  updateRoleController
);

// Update Role Permissions
router.patch(
  "/:id/permissions",
  validateRequest({ body: updateRolePermissionsSchema }),
  updateRolePermissionsController
);

// Delete Role
router.delete("/:id", deleteRoleController);

export default router;
