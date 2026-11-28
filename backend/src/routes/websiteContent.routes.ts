
import { Router } from "express";
import {
  createWebsiteContentController,
  getAllWebsiteContentsController,
  getWebsiteContentByIdController,
  updateWebsiteContentController,
  updateWebsiteContentStatusController,
  deleteWebsiteContentController,
} from "../controllers/websiteContent.controller";

import { authMiddleware } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  createWebsiteContentSchema,
  updateWebsiteContentSchema,
} from "../validators/websiteContent.validator";
import { z } from "zod";

const router = Router();

// All Website Content routes are protected for Super Admin
router.use(authMiddleware);
router.use(authorizeRoles("super_admin"));

// Create Website Page
router.post(
  "/",
  validateRequest({ body: createWebsiteContentSchema }),
  createWebsiteContentController
);

// Get All Website Pages
router.get("/", getAllWebsiteContentsController);

// Get Website Page By ID
router.get("/:id", getWebsiteContentByIdController);

// Update Website Page
router.patch(
  "/:id",
  validateRequest({ body: updateWebsiteContentSchema }),
  updateWebsiteContentController
);

// Update Website Page Status
router.patch(
  "/:id/status",
  validateRequest({
    body: z.object({
      status: z.enum(["draft", "published", "archived"]),
    }),
  }),
  updateWebsiteContentStatusController
);

// Delete Website Page
router.delete("/:id", deleteWebsiteContentController);

export default router;
