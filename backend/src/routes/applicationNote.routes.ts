import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";

import {
  createApplicationNoteController,
  getApplicationNotesController,
} from "../controllers/applicationNote.controller";

const router = Router();

// Add note - Admin and Recruiter only
router.post(
  "/",
  authMiddleware,
  authorizePermission("applications.edit"),
  createApplicationNoteController
);

// Get application notes - Admin and Recruiter only
router.get(
  "/:applicationId",
  authMiddleware,
  authorizePermission("applications.view"),
  getApplicationNotesController
);

export default router;