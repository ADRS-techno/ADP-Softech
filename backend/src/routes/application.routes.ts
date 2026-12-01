import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  applicationIdParamsSchema,
  applicationQuerySchema,
  applicationTagsSchema,
} from "../validators/application.validator";
import { resumeUpload } from "../middleware/resumeUpload.middleware";
import {
  applicationSubmissionRateLimit,
  applicationVerificationRateLimit,
} from "../middleware/rateLimit.middleware";

import {
  createApplicationController,
  getAllApplicationsController,
  getApplicationByIdController,
  requestApplicationVerificationController,
  updateApplicationStatusController,
  updateApplicationTagsController,
} from "../controllers/application.controller";
import {
  createClientSubmissionController,
  getClientSubmissionsController,
  updateClientSubmissionController,
} from "../controllers/clientSubmission.controller";
import {
  clientSubmissionApplicationParamsSchema,
  clientSubmissionHistoryQuerySchema,
  clientSubmissionParamsSchema,
  clientSubmissionUpdateBodySchema,
} from "../validators/clientSubmission.validator";

const router = Router();

// Public route - Candidate can submit application
router.post(
  "/verification",
  applicationVerificationRateLimit,
  requestApplicationVerificationController
);
router.post(
  "/",
  applicationSubmissionRateLimit,
  resumeUpload,
  createApplicationController
);

// Protected route - Admin and Recruiter
router.get(
  "/",
  authMiddleware,
  authorizePermission("applications.view"),
  validateRequest({ query: applicationQuerySchema }),
  getAllApplicationsController
);

// Protected route - Admin and Recruiter
router.get(
  "/:id",
  authMiddleware,
  authorizePermission("applications.view"),
  getApplicationByIdController
);

// Protected route - Admin and Recruiter
router.patch(
  "/:id/status",
  authMiddleware,
  authorizePermission("applications.change_status"),
  updateApplicationStatusController
);

router.patch(
  "/:id/tags",
  authMiddleware,
  authorizePermission("applications.edit"),
  validateRequest({
    params: applicationIdParamsSchema,
    body: applicationTagsSchema,
  }),
  updateApplicationTagsController
);

router.post(
  "/:id/client-submissions",
  authMiddleware,
  authorizePermission("applications.edit"),
  validateRequest({ params: clientSubmissionApplicationParamsSchema }),
  createClientSubmissionController
);

router.get(
  "/:id/client-submissions",
  authMiddleware,
  authorizePermission("applications.view"),
  validateRequest({
    params: clientSubmissionApplicationParamsSchema,
    query: clientSubmissionHistoryQuerySchema,
  }),
  getClientSubmissionsController
);

router.patch(
  "/client-submissions/:submissionId",
  authMiddleware,
  authorizePermission("applications.edit"),
  validateRequest({
    params: clientSubmissionParamsSchema,
    body: clientSubmissionUpdateBodySchema,
  }),
  updateClientSubmissionController
);

export default router;